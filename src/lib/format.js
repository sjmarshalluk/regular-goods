// Formatting + slug helpers shared between the build and the local admin tool.

export function escapeHtml(s){
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Drop common brand suffixes ("Brewing", "Brewery", "Co.", "Coffee", etc.) so
// captions read naturally. Falls back to the original name if the result is empty.
export function shortenBrand(name){
  return (name || '').replace(
    /\s+(Brewing(\s+Co)?|Brewery|Brewing\s+Company|Co\.?|Company|Coffee\s+Lab|Coffee|Roasters?|Distillery)\b.*$/i,
    ''
  ).trim() || name;
}

// Detect product-type keyword in a title. Most specific patterns first so that
// "Hooded Sweatshirt" wins over plain "Sweatshirt" etc.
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
  [/\bStickers?\b/i, 'Sticker'],
  [/\bPin\b/i, 'Pin'],
  [/\bPatch\b/i, 'Patch'],
  [/\bTote(\s+Bag)?\b/i, 'Tote'],
  [/\bBag\b/i, 'Bag'],
  [/\bCollar\b/i, 'Collar'],
  [/\bBandana\b/i, 'Bandana'],
  [/\bKeychain\b/i, 'Keychain'],
  [/\bMagnet\b/i, 'Magnet'],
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

export function shortProductNoun(title, category){
  if (title){
    for (const [pattern, noun] of PRODUCT_NOUN_PATTERNS){
      if (pattern.test(title)) return noun;
    }
  }
  return CATEGORY_FALLBACK[category] || 'Goods';
}

// Slugify a product title or brand name for use in stable list refs.
export function slugify(s){
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')  // strip accents
    .replace(/[’'`]/g, '')                              // drop apostrophes
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Best-available locality label for a brand: town if set, else the city
// extracted from the first location's address. Returns '' if neither is known.
export function localityLabel(e){
  if (e?.town && String(e.town).trim()) return String(e.town).trim();
  const loc = (e?.locations || [])[0];
  if (!loc?.address) return '';
  const parts = String(loc.address).split(',').map(s => s.trim()).filter(Boolean);
  // typical shape: ['street', 'city', 'state zip', 'country']
  return parts.length >= 3 ? parts[parts.length - 3] : '';
}

// Stable hash for deterministic shuffles in pickProducts.
export function hash(s){
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
