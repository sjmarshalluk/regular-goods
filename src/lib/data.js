// Data layer for the Astro build.
// `merch-wa-extracted.json` is imported via Vite — it is bundled into server-side
// code at build time and NEVER copied to dist/. This is what keeps the source
// data out of the public bundle.

import rawData from '../data/merch-wa-extracted.json';
import { hash, slugify, shortProductNoun } from './format.js';

// Merch types surfaced in the nav + on /merch/[type] pages.
export const MERCH_TYPES = [
  { key: 'all',       label: 'All',       desc: 'Every piece in the directory' },
  { key: 'shirts',    label: 'Shirts',    desc: 'Tees, long sleeves, tanks, jerseys' },
  { key: 'hoodies',   label: 'Hoodies',   desc: 'Pullovers, crewnecks, sweatshirts' },
  { key: 'hats',      label: 'Hats',      desc: 'Caps, beanies, truckers' },
  { key: 'glassware', label: 'Glassware', desc: 'Pints, mugs, tumblers' },
  { key: 'bags',      label: 'Bags',      desc: 'Totes, packs, slings' },
  { key: 'stickers',  label: 'Stickers',  desc: 'Pins, patches, magnets' },
];

// Map the noun returned by shortProductNoun() to a coarser bucket key.
const NOUN_TO_TYPE = {
  Tee: 'shirts', Shirt: 'shirts', 'Long Sleeve': 'shirts', Tank: 'shirts', Jersey: 'shirts',
  Hoodie: 'hoodies', Sweatshirt: 'hoodies', Pullover: 'hoodies', Crewneck: 'hoodies',
  Hat: 'hats', Cap: 'hats', Beanie: 'hats',
  Glass: 'glassware', 'Pint Glass': 'glassware', Pint: 'glassware', Tumbler: 'glassware', Mug: 'glassware', Bottle: 'glassware',
  Tote: 'bags', Bag: 'bags',
  Sticker: 'stickers', Pin: 'stickers', Patch: 'stickers', Magnet: 'stickers',
};

export function productType(p){
  const noun = shortProductNoun(p.title, p.category);
  return NOUN_TO_TYPE[noun] || null;
}

// Manual category overrides for entries with empty csvCategory.
const NAME_CATEGORY_OVERRIDES = {
  'Volition': 'Brewery', 'Dru Bru': 'Brewery', 'Good Society Beer': 'Brewery',
  'Everybody’s Brewing': 'Brewery', 'Yonder Cider': 'Brewery',
  'Channel Marker Cider': 'Brewery', 'Chuckanut Brewery': 'Brewery',
  'Future Primitive': 'Brewery', 'Georgetown Brewing Co': 'Brewery',
  'Great Notion Brewing': 'Brewery', 'Holy Mountain': 'Brewery',
  'Kulshan Brewing Co': 'Brewery', 'Lucky Envelope': 'Brewery',
  'Matchless Brewing': 'Brewery', 'No-Li': 'Brewery',
  'Stoup': 'Brewery', 'Icicle Brewing': 'Brewery',
  'Wander Brewing': 'Brewery', 'Elliot Bay Brewing Company': 'Brewery',
  'Thirsty Crab Brewery': 'Brewery', 'Fair Isle': 'Brewery',
  'Fort George': 'Brewery', 'Silver City Brewery': 'Brewery',
  'Cloudburst': 'Brewery', 'Bizarre Brewing': 'Brewery',
  'Bale Breaker': 'Brewery', 'Fremont': 'Brewery',
  'Westland Distillery': 'Distillery',
  'Porchlight coffee': 'Coffee',
  'Anchorhead Coffee': 'Coffee',
  'Monorail espresso': 'Coffee',
  'Chelsea Farms Oyster Bay': 'Restaurant',
  'Sub Pop Records': 'Store',
  'Steven’s pass': 'Outdoors',
};

function inferCategory(name){
  const n = (name || '').toLowerCase();
  if (/\bdistill/.test(n)) return 'Distillery';
  if (/\b(brew|brewing|brewery|cider|mead|beer)\b/.test(n)) return 'Brewery';
  if (/\b(coffee|espresso|roast|cafe|caffe)\b/.test(n)) return 'Coffee';
  if (/\b(records|shop|store|goods|curiosity)\b/.test(n)) return 'Store';
  if (/\b(oyster|shellfish|kitchen|pizza|restaurant|burger|bbq|grill|bagel|crab|seafood)\b/.test(n)) return 'Restaurant';
  if (/\bpass\b/.test(n)) return 'Outdoors';
  return 'Other';
}

// Enrich + memoize. Called at build time only.
let _establishments = null;
export function loadEstablishments(){
  if (_establishments) return _establishments;
  _establishments = rawData.map(b => ({
    ...b,
    category: NAME_CATEGORY_OVERRIDES[b.name] || b.csvCategory || inferCategory(b.name),
    productCount: (b.products || []).length,
  }));
  return _establishments;
}

export function byCategory(list, ...cats){
  const set = new Set(cats);
  return list.filter(e => set.has(e.category));
}

// Resolve the right src for a product image. We prefer the locally-downloaded
// copy (served from /images/<brand>/<file>) over the remote image_url because
// some sites (Bale Breaker, Everybody's Brewing, etc.) sit behind WAFs that
// block the browser hotlink. The download script writes p.local_image when it
// successfully downloads — fall back to image_url for anything missing it.
export function productImageSrc(p) {
  if (!p) return null;
  if (p.local_image) return `/images/${p.local_image}`;
  return p.image_url || null;
}

// Categories that are consumables (beer, coffee beans, food). Excluded from
// the directory because we only display non-consumable merch. Beer is tagged
// 'beer' by the extractor; coffee beans / food / oysters / etc. are tagged
// 'food'. Older extractions may put consumables in 'other' — re-scrape those
// brands to get them recategorized.
const EXCLUDED_CATEGORIES = new Set(['beer', 'food']);

export function allProducts(list){
  const out = [];
  for (const e of list){
    for (const p of (e.products || [])){
      if (!p.image_url) continue;
      if (EXCLUDED_CATEGORIES.has(p.category)) continue;
      out.push({ ...p, establishment: e });
    }
  }
  return out;
}

export function pickProducts(products, n, { productCategory = null, filter = null, perBrandMax = 1 } = {}){
  let pool = products;
  if (productCategory) pool = pool.filter(p => p.category === productCategory);
  if (filter) pool = pool.filter(filter);
  const sorted = [...pool].sort((a, b) => hash(a.image_url) - hash(b.image_url));
  const seenBrand = new Map();
  const seenTitles = new Set();
  const picked = [];
  for (const p of sorted){
    const brandKey = p.establishment.slug || p.establishment.name;
    const c = seenBrand.get(brandKey) || 0;
    if (c >= perBrandMax) continue;
    const titleKey = brandKey + '|' + (p.title || '').toLowerCase();
    if (seenTitles.has(titleKey)) continue;
    seenTitles.add(titleKey);
    picked.push(p);
    seenBrand.set(brandKey, c + 1);
    if (picked.length >= n) break;
  }
  return picked;
}

export function featuredProducts(products){
  return products.filter(p => p.featured === true);
}

export function pickFeaturedBreweries(breweries, n = 8){
  const scored = breweries.map(b => ({ b, score: (b.productCount || 0) }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, n).map(s => s.b);
}

// ---------- Editorial list resolvers ----------
// Each editorial pick is either a brand ref ("brand-slug") or a product ref
// ("brand-slug/sluggified-product-title"). Resolve these against the loaded
// data at build time. Returns null for refs that don't resolve so the caller
// can render empty placeholders or skip.

export function resolveBrand(ref, establishments = loadEstablishments()){
  return establishments.find(e => e.slug === ref) || null;
}

export function resolveProduct(ref, establishments = loadEstablishments()){
  const slash = ref.indexOf('/');
  if (slash === -1) return null;
  const brandSlug = ref.slice(0, slash);
  const productSlug = ref.slice(slash + 1);
  const brand = establishments.find(e => e.slug === brandSlug);
  if (!brand) return null;
  for (const p of (brand.products || [])){
    if (slugify(p.title) === productSlug){
      return { ...p, establishment: brand };
    }
  }
  return null;
}

export function resolvePicks(picks, establishments = loadEstablishments()){
  return picks.map(pick => {
    const blurb = pick.blurb || '';
    const body  = pick.body  || '';
    if (pick.product){
      const data = resolveProduct(pick.product, establishments);
      return data
        ? { kind: 'product', data, blurb, body }
        : { kind: 'missing', ref: pick.product, blurb, body };
    }
    if (pick.brand){
      const data = resolveBrand(pick.brand, establishments);
      return data
        ? { kind: 'brand', data, blurb, body }
        : { kind: 'missing', ref: pick.brand, blurb, body };
    }
    return { kind: 'missing', ref: JSON.stringify(pick), blurb, body };
  });
}
