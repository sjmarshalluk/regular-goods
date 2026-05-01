// Local-only admin server for composing editorial Lists.
// Run with `npm run admin`. Listens on localhost:4322.
// NOT for deployment — exposes the merch JSON over HTTP and writes Markdown
// files into src/content/lists/.

import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import url from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { slugify } from '../../src/lib/format.js';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const DATA_PATH = path.join(ROOT, 'src/data/merch-wa-extracted.json');
const LISTS_DIR = path.join(ROOT, 'src/content/lists');
const VOICE_PATH = path.join(__dirname, 'voice.md');
const ENV_PATH = path.join(ROOT, '.env');
const PORT = 4322;

// Load .env into process.env (no dotenv dep — tiny manual reader).
async function loadEnv(){
  try {
    const txt = await fs.readFile(ENV_PATH, 'utf-8');
    for (const line of txt.split('\n')){
      const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m) continue;
      let v = m[2];
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))){
        v = v.slice(1, -1);
      }
      if (!process.env[m[1]]) process.env[m[1]] = v;
    }
  } catch { /* .env is optional */ }
}
await loadEnv();

const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY || '';
const aiClient = ANTHROPIC_KEY ? new Anthropic({ apiKey: ANTHROPIC_KEY }) : null;
const MODEL = 'claude-sonnet-4-6';

const SYSTEM_INSTRUCTION =
  `You are an editor for Regular Goods, a directory of independent merch from
breweries, coffee shops, restaurants, and stores in the Pacific Northwest. You
write list intros and per-pick blurbs for editorial lists. Always return JSON
matching the schema you are given — no prose outside the JSON.`;

const app = express();
app.use(express.json({ limit: '512kb' }));

// Bind to localhost only — refuse anything not from the loopback interface.
app.use((req, res, next) => {
  const ip = req.socket.remoteAddress;
  if (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1'){
    return next();
  }
  res.status(403).type('text/plain').send('admin tool is local-only');
});

app.get('/admin', async (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/admin/', (req, res) => res.redirect('/admin'));

app.get('/api/data', async (req, res) => {
  const raw = await fs.readFile(DATA_PATH, 'utf-8');
  res.type('application/json').send(raw);
});

app.get('/api/lists', async (req, res) => {
  try {
    const files = await fs.readdir(LISTS_DIR);
    const out = [];
    for (const f of files){
      if (!f.endsWith('.md')) continue;
      const text = await fs.readFile(path.join(LISTS_DIR, f), 'utf-8');
      const slug = f.replace(/\.md$/, '');
      const m = text.match(/^---\n([\s\S]*?)\n---/);
      const frontmatterText = m ? m[1] : '';
      out.push({ slug, frontmatter: frontmatterText, raw: text });
    }
    res.json(out);
  } catch (e){
    res.json([]);
  }
});

function serializePick(p){
  const refKey = p.product ? 'product' : (p.brand ? 'brand' : null);
  if (!refKey) return null;
  const ref = p[refKey];
  const blurb = (p.blurb || '').trim();
  const body  = (p.body  || '').trim();
  if (!blurb && !body){
    return `  - ${refKey}: ${JSON.stringify(ref)}`;
  }
  const lines = [`  - ${refKey}: ${JSON.stringify(ref)}`];
  if (blurb) lines.push(`    blurb: ${JSON.stringify(blurb)}`);
  if (body)  lines.push(`    body: ${JSON.stringify(body)}`);
  return lines.join('\n');
}

app.post('/api/save', async (req, res) => {
  const { slug, title, intro, lede, metaDescription, outro, picks } = req.body || {};
  if (!slug || !title || !Array.isArray(picks)){
    return res.status(400).json({ error: 'slug, title, picks required' });
  }
  if (!/^[a-z0-9][a-z0-9\-]*$/.test(slug)){
    return res.status(400).json({ error: 'slug must be a-z, 0-9, dashes only' });
  }
  await fs.mkdir(LISTS_DIR, { recursive: true });
  const date = new Date().toISOString().slice(0, 10);
  const lines = [
    '---',
    `title: ${JSON.stringify(title)}`,
    intro           ? `intro: ${JSON.stringify(intro)}` : null,
    lede            ? `lede: ${JSON.stringify(lede)}` : null,
    metaDescription ? `metaDescription: ${JSON.stringify(metaDescription)}` : null,
    outro           ? `outro: ${JSON.stringify(outro)}` : null,
    `pubDate: ${date}`,
    'picks:',
    ...picks.map(serializePick).filter(Boolean),
    '---',
    ''
  ].filter(Boolean);
  const target = path.join(LISTS_DIR, `${slug}.md`);
  await fs.writeFile(target, lines.join('\n'), 'utf-8');
  res.json({ ok: true, slug, path: path.relative(ROOT, target) });
});

// --- AI helpers --------------------------------------------------------------

async function loadVoice(){
  try { return await fs.readFile(VOICE_PATH, 'utf-8'); }
  catch { return ''; }
}

let _data = null;
async function loadData(){
  if (_data) return _data;
  _data = JSON.parse(await fs.readFile(DATA_PATH, 'utf-8'));
  return _data;
}

async function hydratePicks(picks){
  const data = await loadData();
  return picks.map(p => {
    const blurb = (p.blurb || '').trim();
    const body  = (p.body  || '').trim();
    if (p.product){
      const slash = p.product.indexOf('/');
      if (slash === -1) return { kind: 'missing', ref: p.product, blurb, body };
      const brandSlug = p.product.slice(0, slash);
      const productSlug = p.product.slice(slash + 1);
      const brand = data.find(b => b.slug === brandSlug);
      if (!brand) return { kind: 'missing', ref: p.product, blurb, body };
      const prod = (brand.products || []).find(pr => slugify(pr.title) === productSlug);
      if (!prod) return { kind: 'missing', ref: p.product, blurb, body };
      return { kind: 'product', ref: p.product, blurb, body, brand, product: prod };
    }
    if (p.brand){
      const brand = data.find(b => b.slug === p.brand);
      if (!brand) return { kind: 'missing', ref: p.brand, blurb, body };
      return { kind: 'brand', ref: p.brand, blurb, body, brand };
    }
    return { kind: 'missing', ref: '', blurb, body };
  });
}

function describePick(p, i){
  const tag = `[${i}]`;
  if (p.kind === 'product'){
    const brandName = p.brand?.name || '';
    const town = p.brand?.town ? `, ${p.brand.town}` : '';
    const title = p.product?.title || '';
    const cat = p.product?.category || p.product?.csvCategory || '';
    const price = p.product?.price ? ` ${p.product.price}` : '';
    return `${tag} ${brandName}${town} — "${title}" (${cat}${price})`;
  }
  if (p.kind === 'brand'){
    const brandName = p.brand?.name || '';
    const town = p.brand?.town ? `, ${p.brand.town}` : '';
    const cat = p.brand?.category || '';
    return `${tag} ${brandName}${town} — brand spotlight (${cat})`;
  }
  return `${tag} (unresolved: ${p.ref})`;
}

function pickImageUrl(p){
  if (p.kind === 'product') return p.product?.image_url || null;
  if (p.kind === 'brand') return p.brand?.logo_url || null;
  return null;
}

// Fetch the image ourselves and return a base64 source for the Anthropic API.
// We do this instead of passing a URL because Anthropic's fetcher fails on a
// non-trivial number of merch CDNs (different IP/UA/redirect handling), which
// 400s the whole request. If we succeeded, Claude definitely gets the bytes.
const ACCEPTED_MEDIA = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB — Anthropic limit per image

async function fetchImageBase64(u){
  if (!u) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const res = await fetch(u, {
      redirect: 'follow',
      signal: ctl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RegularGoodsAdmin/1.0)' },
    });
    if (!res.ok) return null;
    let media = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    // Some CDNs return application/octet-stream — sniff from URL extension.
    if (!ACCEPTED_MEDIA.has(media)){
      const ext = (u.split('?')[0].match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
      const guess = ext === 'jpg' ? 'image/jpeg' : ext ? `image/${ext}` : '';
      if (ACCEPTED_MEDIA.has(guess)) media = guess;
      else return null;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) return null;
    return { type: 'base64', media_type: media, data: buf.toString('base64') };
  } catch { return null; }
  finally { clearTimeout(timer); }
}

const SCHEMA_INTRO = {
  type: 'object',
  properties: { intro: { type: 'string' } },
  required: ['intro'],
  additionalProperties: false,
};
const SCHEMA_LEDE = {
  type: 'object',
  properties: { lede: { type: 'string' } },
  required: ['lede'],
  additionalProperties: false,
};
const SCHEMA_BLURB = {
  type: 'object',
  properties: { blurb: { type: 'string' } },
  required: ['blurb'],
  additionalProperties: false,
};
const SCHEMA_BODY = {
  type: 'object',
  properties: { body: { type: 'string' } },
  required: ['body'],
  additionalProperties: false,
};
const SCHEMA_OUTRO = {
  type: 'object',
  properties: { outro: { type: 'string' } },
  required: ['outro'],
  additionalProperties: false,
};
const SCHEMA_META = {
  type: 'object',
  properties: { metaDescription: { type: 'string' } },
  required: ['metaDescription'],
  additionalProperties: false,
};
const SCHEMA_INDEXED_TEXT = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      index: { type: 'integer' },
      text: { type: 'string' },
    },
    required: ['index', 'text'],
    additionalProperties: false,
  },
};
const SCHEMA_ALL = {
  type: 'object',
  properties: {
    intro:           { type: ['string', 'null'] },
    lede:            { type: ['string', 'null'] },
    metaDescription: { type: ['string', 'null'] },
    outro:           { type: ['string', 'null'] },
    blurbs: SCHEMA_INDEXED_TEXT,
    bodies: SCHEMA_INDEXED_TEXT,
  },
  required: ['intro', 'lede', 'metaDescription', 'outro', 'blurbs', 'bodies'],
  additionalProperties: false,
};

// --- AI endpoints ------------------------------------------------------------

app.get('/api/config', (req, res) => {
  res.json({ aiEnabled: !!aiClient, model: aiClient ? MODEL : null });
});

app.post('/api/generate', async (req, res) => {
  if (!aiClient){
    return res.status(503).json({ error: 'ANTHROPIC_API_KEY not set — admin loaded in AI-disabled mode' });
  }
  const {
    kind,
    title = '',
    intro = '',
    lede = '',
    metaDescription = '',
    outro = '',
    picks = [],
    pickIndex,
  } = req.body || {};
  const VALID_KINDS = ['intro', 'lede', 'blurb', 'body', 'outro', 'meta', 'all'];
  if (!VALID_KINDS.includes(kind)){
    return res.status(400).json({ error: `kind must be one of ${VALID_KINDS.join(', ')}` });
  }
  if (!Array.isArray(picks) || picks.length === 0){
    return res.status(400).json({ error: 'picks must be a non-empty array' });
  }
  if ((kind === 'blurb' || kind === 'body') && (typeof pickIndex !== 'number' || pickIndex < 0 || pickIndex >= picks.length)){
    return res.status(400).json({ error: `pickIndex required and in range for kind=${kind}` });
  }

  try {
    const hydrated = await hydratePicks(picks);
    const voice = await loadVoice();
    const system = [{
      type: 'text',
      text: `${SYSTEM_INSTRUCTION}\n\n## Editorial voice\n\n${voice}`,
      cache_control: { type: 'ephemeral' },
    }];

    const lines = [];
    lines.push(`List title: ${title || '(untitled)'}`);
    if (intro)           lines.push(`Existing intro (dek): ${intro}`);
    if (lede)            lines.push(`Existing lede:\n${lede}`);
    if (metaDescription) lines.push(`Existing meta description: ${metaDescription}`);
    if (outro)           lines.push(`Existing outro: ${outro}`);
    lines.push('');
    lines.push('Picks (index ─ brand ─ product/category):');
    for (let i = 0; i < hydrated.length; i++){
      lines.push(describePick(hydrated[i], i));
      if (hydrated[i].blurb) lines.push(`     existing blurb: ${hydrated[i].blurb}`);
      if (hydrated[i].body)  lines.push(`     existing body: ${hydrated[i].body}`);
    }
    lines.push('');

    let task = '';
    let schema = null;
    let imageIndexes = [];
    let maxTokens = 1024;

    if (kind === 'intro'){
      task = `Write a list intro (the dek / standfirst): 1–3 sentences, max ~200 characters total. Sits under the H1 in larger type. Set the angle, don't explain the list. Do not echo the title. Return JSON matching the schema.`;
      schema = SCHEMA_INTRO;
      imageIndexes = hydrated.map((_, i) => i);
    } else if (kind === 'lede'){
      task = `Write the lede (longer opening): 2–3 short paragraphs, ~600–1000 characters total. Separate paragraphs with a single blank line (\\n\\n). Open with a concrete scene or observation, then narrow to what the list is doing and why these picks matter. Don't recap the dek. Don't list the picks. Ground details in the images when present. Return JSON matching the schema with the paragraphs joined into the single 'lede' string using \\n\\n between them.`;
      schema = SCHEMA_LEDE;
      imageIndexes = hydrated.map((_, i) => i);
      maxTokens = 1024;
    } else if (kind === 'blurb'){
      task = `Write the blurb for pick [${pickIndex}] only: 1–2 sentences, ~100–180 characters. The headline beat — one specific truth (color, fit, reference, local context). Ground details in the image when present. Return JSON matching the schema.`;
      schema = SCHEMA_BLURB;
      imageIndexes = [pickIndex];
    } else if (kind === 'body'){
      task = `Write the body paragraph for pick [${pickIndex}] only: 3–5 sentences, ~400–700 characters. Same voice as the blurb but more room — the brand's neighborhood and what they actually do, why this specific piece is on the list, what makes it different from generic merch, and a small editorial observation. Don't repeat the blurb verbatim. Ground details in the image when present. Return JSON matching the schema.`;
      schema = SCHEMA_BODY;
      imageIndexes = [pickIndex];
      maxTokens = 1024;
    } else if (kind === 'outro'){
      task = `Write a list outro: 2–4 sentences, ~250–400 characters. Wrap the list with an editorial observation, not a sales pitch. No CTAs ("go check them out", "support local"). Plain-statement ending. Return JSON matching the schema.`;
      schema = SCHEMA_OUTRO;
      imageIndexes = [];
    } else if (kind === 'meta'){
      task = `Write a meta description for search engines: exactly 1 sentence, 140–160 characters. Plain description naming the region (Pacific Northwest / Washington / Seattle as relevant) and what's on the list. No clickbait, no superlatives. Return JSON matching the schema.`;
      schema = SCHEMA_META;
      imageIndexes = [];
    } else { // all
      const missingIntro = !intro;
      const missingLede  = !lede;
      const missingMeta  = !metaDescription;
      const missingOutro = !outro;
      const missingBlurbIndexes = hydrated.map((p, i) => p.blurb ? -1 : i).filter(i => i >= 0);
      const missingBodyIndexes  = hydrated.map((p, i) => p.body  ? -1 : i).filter(i => i >= 0);
      const nothingToFill = !missingIntro && !missingLede && !missingMeta && !missingOutro
        && missingBlurbIndexes.length === 0 && missingBodyIndexes.length === 0;
      if (nothingToFill){
        return res.json({ ok: true, intro: null, lede: null, metaDescription: null, outro: null, blurbs: {}, bodies: {}, usage: null, note: 'nothing to fill' });
      }
      const targets = [];
      if (missingIntro) targets.push('the intro/dek (1–3 sentences, ~200 chars; set the angle, do not echo the title)');
      if (missingLede)  targets.push('the lede (2–3 paragraphs, ~600–1000 chars total, joined with \\n\\n; concrete scene or observation, then narrow to what the list does)');
      if (missingMeta)  targets.push('the meta description (1 sentence, 140–160 chars; mention region + what is on the list; for search engines)');
      if (missingBlurbIndexes.length){
        targets.push(`blurbs for picks at indexes [${missingBlurbIndexes.join(', ')}] (1–2 sentences each, ~100–180 chars; the headline beat — one specific truth)`);
      }
      if (missingBodyIndexes.length){
        targets.push(`body paragraphs for picks at indexes [${missingBodyIndexes.join(', ')}] (3–5 sentences each, ~400–700 chars; neighborhood + why this specific piece + what makes it different, do not repeat the blurb)`);
      }
      if (missingOutro) targets.push('the outro (2–4 sentences, ~250–400 chars; editorial observation, no CTA)');
      task = `Write ${targets.join(' AND ')}. Do NOT rewrite any field that already has a value. Ground each blurb and body in the visible image when present. Return JSON with: ` +
        `intro=${missingIntro ? '<written>' : 'null'}, ` +
        `lede=${missingLede ? '<written, paragraphs joined by \\n\\n>' : 'null'}, ` +
        `metaDescription=${missingMeta ? '<written>' : 'null'}, ` +
        `outro=${missingOutro ? '<written>' : 'null'}, ` +
        `blurbs=array of {index, text} for indexes [${missingBlurbIndexes.join(', ')}] (empty array if none), ` +
        `bodies=array of {index, text} for indexes [${missingBodyIndexes.join(', ')}] (empty array if none).`;
      schema = SCHEMA_ALL;
      const needsImage = new Set([...missingBlurbIndexes, ...missingBodyIndexes]);
      // Lede also benefits from images even if no per-pick text is missing.
      if (missingLede) hydrated.forEach((_, i) => needsImage.add(i));
      imageIndexes = [...needsImage].sort((a, b) => a - b);
      maxTokens = 2560;
    }

    lines.push(task);
    const userContent = [{ type: 'text', text: lines.join('\n') }];

    // Cap images at 6, then download in parallel (base64) so we know Anthropic
    // gets the bytes even when the source CDN is fussy about who fetches it.
    const candidates = imageIndexes
      .slice(0, 6)
      .map(i => ({ i, url: pickImageUrl(hydrated[i]) }))
      .filter(c => c.url);
    const sources = await Promise.all(candidates.map(c => fetchImageBase64(c.url)));
    const skipped = [];
    for (let n = 0; n < candidates.length; n++){
      const src = sources[n];
      const { i } = candidates[n];
      if (!src){ skipped.push(i); continue; }
      userContent.push({ type: 'text', text: `[image for pick ${i}]:` });
      userContent.push({ type: 'image', source: src });
    }
    if (skipped.length){
      console.warn(`[generate] skipped unreachable images for picks: ${skipped.join(', ')}`);
      userContent[0].text += `\n\n(Note: images for picks [${skipped.join(', ')}] were unavailable — write those blurbs from the text context only.)`;
    }

    const response = await aiClient.messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      system,
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema },
      },
      messages: [{ role: 'user', content: userContent }],
    });

    const textBlock = (response.content || []).find(b => b.type === 'text');
    if (!textBlock) return res.status(502).json({ error: 'no text block in model response' });
    let parsed;
    try { parsed = JSON.parse(textBlock.text); }
    catch { return res.status(502).json({ error: 'model returned non-JSON', raw: textBlock.text }); }

    const out = {
      intro: null,
      lede: null,
      metaDescription: null,
      outro: null,
      blurbs: {},
      bodies: {},
    };
    const trim = (s) => (typeof s === 'string' ? s.trim() : '');
    const collectIndexed = (arr) => {
      const acc = {};
      for (const item of (arr || [])){
        if (typeof item?.index === 'number' && typeof item?.text === 'string'){
          const t = item.text.trim();
          if (t) acc[String(item.index)] = t;
        }
      }
      return acc;
    };

    if (kind === 'intro'){
      out.intro = trim(parsed.intro) || null;
    } else if (kind === 'lede'){
      out.lede = trim(parsed.lede) || null;
    } else if (kind === 'blurb'){
      const t = trim(parsed.blurb);
      if (t) out.blurbs[String(pickIndex)] = t;
    } else if (kind === 'body'){
      const t = trim(parsed.body);
      if (t) out.bodies[String(pickIndex)] = t;
    } else if (kind === 'outro'){
      out.outro = trim(parsed.outro) || null;
    } else if (kind === 'meta'){
      out.metaDescription = trim(parsed.metaDescription) || null;
    } else { // all
      out.intro           = trim(parsed.intro) || null;
      out.lede            = trim(parsed.lede) || null;
      out.metaDescription = trim(parsed.metaDescription) || null;
      out.outro           = trim(parsed.outro) || null;
      out.blurbs = collectIndexed(parsed.blurbs);
      out.bodies = collectIndexed(parsed.bodies);
    }

    res.json({ ok: true, ...out, usage: response.usage || null });
  } catch (e){
    console.error('[generate] error:', e?.message || e);
    res.status(500).json({ error: String(e?.message || e) });
  }
});

app.delete('/api/lists/:slug', async (req, res) => {
  const slug = req.params.slug;
  if (!/^[a-z0-9][a-z0-9\-]*$/.test(slug)){
    return res.status(400).json({ error: 'invalid slug' });
  }
  await fs.unlink(path.join(LISTS_DIR, `${slug}.md`));
  res.json({ ok: true });
});

app.listen(PORT, () => {
  const aiLine = aiClient
    ? `  │ AI generation: enabled (${MODEL})`
    : `  │ AI generation: disabled (set ANTHROPIC_API_KEY in .env)`;
  console.log(`\n  ┌─────────────────────────────────────────────`);
  console.log(`  │ Regular Goods admin running locally`);
  console.log(`  │ → http://localhost:${PORT}/admin`);
  console.log(`  │`);
  console.log(aiLine);
  console.log(`  │ Writes Markdown to src/content/lists/`);
  console.log(`  │ (Run \`npm run dev\` in another terminal to preview)`);
  console.log(`  └─────────────────────────────────────────────\n`);
});
