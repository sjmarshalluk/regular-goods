// Shared loader, helpers, and card builders for the directory site.
// Pages: index.html (home.js) and breweries.html (browse.js).

import { LOGO_FILES, IMAGE_FILES } from './inventory.js';

const DATA_URL = 'breweries-wa-details-merch.json';

const REGIONS = [
  { id: 'olympic',     name: 'Olympic Peninsula',  swatch: 'var(--sky)',     short: 'Olympic' },
  { id: 'bellingham',  name: 'Bellingham & North', swatch: 'var(--moss)',    short: 'Bellingham' },
  { id: 'seattle',     name: 'Seattle & Eastside', swatch: 'var(--apricot)', short: 'Seattle' },
  { id: 'south-sound', name: 'South Sound',        swatch: 'var(--butter)',  short: 'South Sound' },
  { id: 'yakima',      name: 'Yakima & Tri-Cities',swatch: 'var(--rust)',    short: 'Yakima' },
  { id: 'spokane',     name: 'Spokane & East',     swatch: 'var(--pine)',    short: 'Spokane' },
];

const CITY_TO_REGION = {
  // Olympic Peninsula
  'Port Townsend':'olympic','Port Hadlock-Irondale':'olympic','Port Angeles':'olympic',
  'Sequim':'olympic','Bremerton':'olympic','Port Orchard':'olympic',
  // Bellingham & North
  'Bellingham':'bellingham','Burlington':'bellingham','Mount Vernon':'bellingham',
  'Anacortes':'bellingham','Ferndale':'bellingham','Friday Harbor':'bellingham',
  'Langley':'bellingham','Deming':'bellingham','Goshen':'bellingham',
  'Arlington':'bellingham','Snohomish':'bellingham','Everett':'bellingham',
  // Seattle & Eastside
  'Seattle':'seattle','Redmond':'seattle','Woodinville':'seattle','Bothell':'seattle',
  'Kirkland':'seattle','Bellevue':'seattle','Issaquah':'seattle','Sammamish':'seattle',
  'Kenmore':'seattle','North Bend':'seattle','Edmonds':'seattle','Lynnwood':'seattle',
  // South Sound
  'Tacoma':'south-sound','Olympia':'south-sound','Tumwater':'south-sound','Lacey':'south-sound',
  'Puyallup':'south-sound','Gig Harbor':'south-sound','Edgewood':'south-sound',
  // Yakima & Tri-Cities
  'Yakima':'yakima','Richland':'yakima','Kennewick':'yakima','Pasco':'yakima',
  'Walla Walla':'yakima','Naches':'yakima','Tieton':'yakima','Leavenworth':'yakima',
  // Spokane & East
  'Spokane':'spokane','Spokane Valley':'spokane',
};

// Filename prefixes that look like beer/food/private bookings rather than wearable merch.
// Used to keep the "Fresh Off the Press" and "Most Loved" grids merch-focused.
const NON_MERCH_PREFIXES = new Set([
  'beer','bba','bourbon','triple','straight','easy','copy','fresh','blueberry','black',
  'pink','krampus','wheat','barrel','distillery','make','huckleberry','pilsner',
  'seasonal','alternate','private','filet','caprese','fruit','glencairn','madame',
  'old','apple','scrappys','born','bron','dry','fairy'
]);

const MERCH_PREFIXES = new Set([
  'apparel','unisex','accessory','glassware','sticker','hat','cap','beanie',
  'tee','hoodie','crewneck','meshback','long','logo','coasters'
]);

const DECOR_TINTS = ['peach','cream','butter','sky','moss','rust','pine'];
const CARD_TINTS = ['c1','c2','c3','c4','c5','c6'];

// ---------- helpers ----------

export function slugFromLogoPath(p){
  if (!p) return null;
  const base = p.replace(/^logos\//, '');
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(0, dot) : base;
}

export function cityFromAddress(addr){
  if (!addr) return '';
  const parts = addr.split(',').map(s => s.trim());
  // "<street>, <city>, <state ZIP>, <country>"
  if (parts.length >= 3) return parts[parts.length - 3];
  if (parts.length === 2) return parts[0];
  return '';
}

export function isWA(addr){
  return /,\s*WA\s+\d{5}/.test(addr || '');
}

export function regionForCity(city){
  return CITY_TO_REGION[city] || 'seattle';
}

export function logoUrl(brewery){
  if (brewery.logoPath) return brewery.logoPath;
  if (brewery.slug && LOGO_FILES[brewery.slug]) return 'logos/' + LOGO_FILES[brewery.slug];
  return null;
}

export function shopHref(brewery){
  return brewery.shopUrl || brewery.website || '#';
}

export function humanizeFilename(filename){
  const dot = filename.lastIndexOf('.');
  const base = dot > 0 ? filename.slice(0, dot) : filename;
  // strip count suffix like "-1" "-2"
  const cleaned = base.replace(/-\d+$/, '');
  // drop leading category prefix if it's a known category word
  const parts = cleaned.split('-');
  const start = MERCH_PREFIXES.has(parts[0]) ? 1 : 0;
  const words = parts.slice(start).map(w => w ? w[0].toUpperCase() + w.slice(1) : '');
  return words.join(' ').trim() || cleaned;
}

export function tagsForBrewery(b){
  // Derive simple keyword pills from b.keywords + image-folder file prefixes.
  const tags = new Set();
  (b.keywords || []).forEach(k => {
    const lc = k.toLowerCase();
    if (lc.includes('merch') || lc.includes('shop')) return;
    tags.add(k.charAt(0).toUpperCase() + k.slice(1));
  });
  const files = IMAGE_FILES[b.slug] || [];
  let hasApparel = false, hasGlass = false, hasAccessory = false;
  for (const f of files){
    const p = f.split('-')[0];
    if (p === 'apparel' || p === 'unisex' || p === 'tee' || p === 'hoodie' || p === 'crewneck') hasApparel = true;
    if (p === 'glassware') hasGlass = true;
    if (p === 'accessory' || p === 'hat' || p === 'cap' || p === 'beanie' || p === 'sticker') hasAccessory = true;
  }
  if (hasApparel) tags.add('Apparel');
  if (hasGlass) tags.add('Glassware');
  if (hasAccessory) tags.add('Accessories');
  if (tags.size === 0) tags.add('Merch');
  return [...tags].slice(0, 3);
}

function hash(s){
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function tintForCard(slug){
  return CARD_TINTS[hash(slug || '') % CARD_TINTS.length];
}

export function tintForProduct(slug, file){
  return DECOR_TINTS[hash((slug || '') + (file || '')) % DECOR_TINTS.length];
}

// ---------- data ----------

let _cache = null;

export async function loadBreweries(){
  if (_cache) return _cache;
  const res = await fetch(DATA_URL);
  if (!res.ok) throw new Error('Failed to load brewery data: ' + res.status);
  const raw = await res.json();
  const enriched = raw.map(b => {
    const slug = slugFromLogoPath(b.logoPath);
    const city = cityFromAddress(b.address);
    return {
      ...b,
      slug,
      city,
      region: regionForCity(city),
      hasImages: slug ? !!IMAGE_FILES[slug] : false,
    };
  });
  _cache = enriched;
  return enriched;
}

// Hosts that aren't unique per brewery — if a brewery uses one of these as its
// "website," fall back to placeId so we don't falsely merge unrelated breweries.
const SHARED_HOSTS = new Set([
  'facebook.com', 'm.facebook.com', 'instagram.com', 'twitter.com', 'x.com',
  'yelp.com', 'tripadvisor.com', 'untappd.com', 'linktr.ee', 'sites.google.com',
]);

function normalizeWebsite(url){
  if (!url) return null;
  const host = String(url).toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[?#].*$/, '')
    .split('/')[0];
  if (!host || SHARED_HOSTS.has(host)) return null;
  return host;
}

function consolidateLocations(list){
  // Pick a canonical entry: most-reviewed, then shortest name as tiebreak.
  const sorted = [...list].sort((a, b) =>
    (b.reviewCount || 0) - (a.reviewCount || 0)
    || (a.name || '').length - (b.name || '').length
  );
  const canonical = { ...sorted[0] };
  canonical.locations = sorted.map(b => ({
    name: b.name,
    city: b.city,
    address: b.address,
    region: b.region,
    slug: b.slug,
    placeId: b.placeId,
    lat: b.lat,
    lng: b.lng,
    rating: b.rating,
    reviewCount: b.reviewCount,
    phone: b.phone,
  }));
  canonical.cities  = [...new Set(sorted.map(b => b.city).filter(Boolean))];
  canonical.regions = [...new Set(sorted.map(b => b.region))];
  // Prefer a slug whose folder has product images, so the spotlight/grids can use it.
  const withImages = sorted.find(b => b.hasImages);
  if (withImages){
    canonical.slug = withImages.slug;
    canonical.logoPath = withImages.logoPath;
    canonical.hasImages = true;
  }
  return canonical;
}

export function qualifiedBreweries(all){
  const filtered = all.filter(b =>
    b.hasLogo === true &&
    b.merch === 'yes' &&
    isWA(b.address) &&
    b.slug && LOGO_FILES[b.slug]
  );
  // Dedupe by normalized website. Entries without a website stay separate.
  const groups = new Map();
  for (const b of filtered){
    const key = normalizeWebsite(b.website) || `__solo-${b.placeId}`;
    const list = groups.get(key) || [];
    list.push(b);
    groups.set(key, list);
  }
  return [...groups.values()].map(consolidateLocations);
}

export function breweriesWithImages(qualified){
  return qualified.filter(b => b.hasImages);
}

export function productPool(withImages){
  const items = [];
  for (const b of withImages){
    const files = IMAGE_FILES[b.slug] || [];
    for (const file of files){
      const prefix = file.split('-')[0];
      if (NON_MERCH_PREFIXES.has(prefix)) continue;
      items.push({
        brewery: b,
        file,
        path: `images/${b.slug}/${file}`,
        title: humanizeFilename(file),
        prefix,
      });
    }
  }
  return items;
}

export function pickFeaturedBreweries(qualified, n = 8){
  // Score: prefer those with more product images, then higher quality (rating × log(reviewCount))
  const scored = qualified.map(b => {
    const imgCount = (IMAGE_FILES[b.slug] || []).length;
    const quality = (b.rating || 0) * Math.log((b.reviewCount || 0) + 1);
    return { b, score: imgCount * 100 + quality };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, n).map(s => s.b);
}

export function pickProductsVariety(pool, n, perBreweryMax = 2){
  // Shuffle deterministically for stable repeat loads.
  const seenCount = new Map();
  const seenTitles = new Set();
  const shuffled = [...pool].sort((a, b) => hash(a.path) - hash(b.path));
  const picked = [];
  for (const item of shuffled){
    const key = item.brewery.slug;
    const c = seenCount.get(key) || 0;
    if (c >= perBreweryMax) continue;
    // Dedupe variants of the same product (e.g. "tee-1.jpg" and "tee-2.jpg")
    const titleKey = key + '|' + item.title.toLowerCase();
    if (seenTitles.has(titleKey)) continue;
    seenTitles.add(titleKey);
    picked.push(item);
    seenCount.set(key, c + 1);
    if (picked.length >= n) break;
  }
  return picked;
}

// ---------- HTML builders ----------

function escapeHtml(s){
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function brewCardHTML(b){
  const tint = tintForCard(b.slug);
  const logo = logoUrl(b);
  const initials = (b.name || '?').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('');
  const href = shopHref(b);
  return `
    <a href="${escapeHtml(href)}" target="_blank" rel="noopener" class="brew-card ${tint}">
      <div class="brew-logo${logo ? '' : ' no-img'}">
        ${logo ? `<img src="${escapeHtml(logo)}" alt="${escapeHtml(b.name)} logo" loading="lazy" onerror="this.parentElement.classList.add('no-img')" />` : ''}
        <span class="placeholder">${escapeHtml(initials)}</span>
      </div>
      <div class="brew-meta">
        <h4>${escapeHtml(b.name)}</h4>
      </div>
      <div class="brew-foot"><span>Shop merch</span><span class="arr">→</span></div>
    </a>
  `;
}

export function productCardHTML(item, opts = {}){
  const { rank = null, extraClass = '' } = opts;
  const tint = tintForProduct(item.brewery.slug, item.file);
  const href = shopHref(item.brewery);
  const breweryShort = item.brewery.name.replace(/\s+(Brewing|Brewery|Co\.?|Company).*$/i, '').trim() || item.brewery.name;
  return `
    <a href="${escapeHtml(href)}" target="_blank" rel="noopener" class="prod-card${extraClass ? ' ' + extraClass : ''}">
      ${rank ? `<span class="loved-rank">${escapeHtml(rank)}</span>` : ''}
      <div class="prod-img ${tint}">
        <img class="real" src="${escapeHtml(item.path)}" alt="${escapeHtml(item.title)}" loading="lazy" />
      </div>
      <div class="prod-caption">${escapeHtml(breweryShort)} — ${escapeHtml(item.title)}</div>
    </a>
  `;
}

export { REGIONS };

// =====================================================================
// NEW DATA LAYER — merch-wa-extracted.json
// 59 establishments (breweries, coffee shops, restaurants, distilleries,
// stores, etc.) with hosted product images, prices, and direct product URLs.
// =====================================================================

const ESTAB_DATA_URL = 'merch-wa-extracted.json';

// Manual category overrides for entries with empty csvCategory.
// Inferred from name keywords; reviewed to catch ambiguous cases.
const NAME_CATEGORY_OVERRIDES = {
  // Breweries & cideries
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
  // Distilleries
  'Westland Distillery': 'Distillery',
  // Coffee
  'Porchlight coffee': 'Coffee',
  'Anchorhead Coffee': 'Coffee',
  'Monorail espresso': 'Coffee',
  // Restaurants
  'Chelsea Farms Oyster Bay': 'Restaurant',
  // Stores
  'Sub Pop Records': 'Store',
  // Outdoors / other
  'Steven’s pass': 'Outdoors',
};

// Fallback inference if no manual override and csvCategory is empty.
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

// Brand-name shorten: drop " Brewing", " Brewery", " Co.", " Company", " Coffee", " Roasters" suffixes.
function shortenBrand(name){
  return name.replace(/\s+(Brewing(\s+Co)?|Brewery|Brewing\s+Company|Co\.?|Company|Coffee\s+Lab|Coffee|Roasters?|Distillery)\b.*$/i, '').trim() || name;
}

// Product-type keyword detection — most specific patterns first.
// Each entry: [regex pattern, short noun]
const PRODUCT_NOUN_PATTERNS = [
  [/\bHooded\s+Sweatshirt\b/i, 'Hoodie'],
  [/\bSweatshirt\b/i, 'Sweatshirt'],
  [/\bPullover\b/i, 'Pullover'],
  [/\bCrewneck\b/i, 'Crewneck'],
  [/\bHoodie\b/i, 'Hoodie'],
  [/\bTrucker(\s+Hat)?\b/i, 'Hat'],
  [/\b(Snapback|Dad\s+Hat|Five\s*Panel|5[\-\s]Panel)\b/i, 'Hat'],
  [/\bBeanie\b/i, 'Beanie'],
  [/\bCap\b/i, 'Cap'],
  [/\bHat\b/i, 'Hat'],
  [/\bTank(\s+Top)?\b/i, 'Tank'],
  [/\bLong\s+Sleeve\b/i, 'Long Sleeve'],
  [/\b(T[\-\s]?Shirt|Tshirt)\b/i, 'Tee'],
  [/\bTee\b/i, 'Tee'],
  [/\bShirt\b/i, 'Shirt'],
  [/\bJacket\b/i, 'Jacket'],
  [/\bJersey\b/i, 'Jersey'],
  [/\bSocks?\b/i, 'Socks'],
  // Accessories
  [/\bStickers?\b/i, 'Sticker'],
  [/\bPin\b/i, 'Pin'],
  [/\bPatch\b/i, 'Patch'],
  [/\bTote(\s+Bag)?\b/i, 'Tote'],
  [/\bBag\b/i, 'Bag'],
  [/\bCollar\b/i, 'Collar'],
  [/\bBandana\b/i, 'Bandana'],
  [/\bKeychain\b/i, 'Keychain'],
  [/\bMagnet\b/i, 'Magnet'],
  // Glassware
  [/\bPint\s+Glass\b/i, 'Pint Glass'],
  [/\bPint\b/i, 'Pint'],
  [/\bTumbler\b/i, 'Tumbler'],
  [/\bMug\b/i, 'Mug'],
  [/\bGlassware\b/i, 'Glass'],
  [/\bGlass\b/i, 'Glass'],
  [/\bBottle\b/i, 'Bottle'],
  [/\bCoasters?\b/i, 'Coaster'],
  [/\bGrowler\b/i, 'Growler'],
  [/\bCrowler\b/i, 'Crowler'],
  // Misc
  [/\bGift\s+Card\b/i, 'Gift Card'],
  [/\bMembership\b/i, 'Membership'],
];

const CATEGORY_FALLBACK = {
  apparel: 'Apparel',
  accessory: 'Goods',
  glassware: 'Glass',
  other: 'Goods',
  beer: 'Beer',
};

function shortProductNoun(title, category){
  if (title){
    for (const [pattern, noun] of PRODUCT_NOUN_PATTERNS){
      if (pattern.test(title)) return noun;
    }
  }
  return CATEGORY_FALLBACK[category] || 'Goods';
}

let _estabCache = null;

export async function loadEstablishments(){
  if (_estabCache) return _estabCache;
  const res = await fetch(ESTAB_DATA_URL);
  if (!res.ok) throw new Error('Failed to load merch-wa-extracted.json: ' + res.status);
  const raw = await res.json();
  _estabCache = raw.map(b => ({
    ...b,
    category: NAME_CATEGORY_OVERRIDES[b.name] || b.csvCategory || inferCategory(b.name),
    productCount: (b.products || []).length,
  }));
  return _estabCache;
}

export function byCategory(list, ...cats){
  const set = new Set(cats);
  return list.filter(e => set.has(e.category));
}

// Flatten products across all establishments (or a filtered subset),
// attaching the parent establishment object to each product.
export function allProducts(list){
  const out = [];
  for (const e of list){
    for (const p of (e.products || [])){
      if (!p.image_url) continue;
      out.push({ ...p, establishment: e });
    }
  }
  return out;
}

// Pick N products with optional filters and a per-brand cap.
// Deterministic ordering via stable hash.
//   productCategory: filter by product `.category` (apparel/accessory/glassware/etc)
//   filter:          custom predicate (p) => boolean — composable with productCategory
//   perBrandMax:     cap how many items per establishment (default 1)
export function pickProducts(products, n, { productCategory = null, filter = null, perBrandMax = 1 } = {}){
  let pool = products;
  if (productCategory){
    pool = pool.filter(p => p.category === productCategory);
  }
  if (filter){
    pool = pool.filter(filter);
  }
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

// Manually-curated picks: any product flagged with `"featured": true` in the JSON.
// Order in JSON is preserved. Use this to hand-pick what shows in "Merch we love".
export function featuredProducts(products){
  return products.filter(p => p.featured === true);
}

// ---------- HTML builders for the new schema ----------

export function estabCardHTML(e){
  const tint = tintForCard(e.slug || e.name);
  const logo = e.logoPath || null;
  const initials = (e.name || '?').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('');
  const href = e.merchLink || e.website || '#';
  return `
    <a href="${escapeHtml(href)}" target="_blank" rel="noopener" class="brew-card ${tint}">
      <div class="brew-logo${logo ? '' : ' no-img'}">
        ${logo ? `<img src="${escapeHtml(logo)}" alt="${escapeHtml(e.name)} logo" loading="lazy" onerror="this.parentElement.classList.add('no-img')" />` : ''}
        <span class="placeholder">${escapeHtml(initials)}</span>
      </div>
      <div class="brew-meta">
        <h4>${escapeHtml(e.name)}</h4>
      </div>
      <div class="brew-foot"><span>Shop merch</span><span class="arr">→</span></div>
    </a>
  `;
}

export function estabProductCardHTML(p, opts = {}){
  const { rank = null, extraClass = '' } = opts;
  const tint = tintForProduct(p.establishment.slug || p.establishment.name, p.image_url || '');
  const href = p.product_url || p.establishment.merchLink || p.establishment.website || '#';
  const brandShort = shortenBrand(p.establishment.name);
  const noun = shortProductNoun(p.title, p.category);
  const caption = `${brandShort} ${noun}`;
  return `
    <a href="${escapeHtml(href)}" target="_blank" rel="noopener" class="prod-card${extraClass ? ' ' + extraClass : ''}" title="${escapeHtml(p.title || '')}">
      ${rank ? `<span class="loved-rank">${escapeHtml(rank)}</span>` : ''}
      <div class="prod-img ${tint}">
        <img class="real" src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.title || '')}" loading="lazy" referrerpolicy="no-referrer" />
      </div>
      <div class="prod-caption">${escapeHtml(caption)}</div>
    </a>
  `;
}
