import {
  loadEstablishments, byCategory, allProducts, pickProducts, featuredProducts,
  estabCardHTML, estabProductCardHTML,
} from './site.js';

function $(sel){ return document.querySelector(sel); }
function setText(sel, v){ const el = $(sel); if (el) el.textContent = v; }

function renderTicker(estabs){
  const track = $('#ticker');
  if (!track) return;
  const names = estabs.map(e => e.name).slice(0, 16);
  if (names.length < 16){
    names.push(...estabs.map(e => e.name).slice(0, 16 - names.length));
  }
  track.innerHTML = [...names, ...names]
    .map(n => `<span>${n.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span>`).join('');
}

function pickFeaturedBreweries(breweries, n = 8){
  // Score: prefer those with more products
  const scored = breweries.map(b => ({ b, score: (b.productCount || 0) }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, n).map(s => s.b);
}

async function init(){
  let estabs;
  try {
    estabs = await loadEstablishments();
  } catch (e){
    console.error(e);
    return;
  }
  const products = allProducts(estabs);
  const breweries = byCategory(estabs, 'Brewery', 'Distillery');

  // Header / hero stats
  setText('#all-breweries-count', breweries.length);

  // Featured brewery logos (top by product count) — 12 fills two rows of 6
  const featuredBrews = pickFeaturedBreweries(breweries, 12);
  $('#featured-breweries').innerHTML = featuredBrews.map(estabCardHTML).join('');

  // "Merch we love" — manually curated via `featured: true` flag in the JSON.
  // If nothing is flagged, fall back to a deterministic sample.
  const handPicked = featuredProducts(products);
  const merchWeLove = handPicked.length > 0
    ? handPicked.slice(0, 12)
    : pickProducts(products, 12, { perBrandMax: 2 });
  $('#productGrid').innerHTML = merchWeLove.map(p => estabProductCardHTML(p)).join('');

  // Brewery T-Shirts — apparel from breweries with "tee" or "t-shirt" in the title
  const isTee = p => /\b(tee|t[\-\s]?shirt|tshirt)\b/i.test(p.title || '');
  const isBreweryProduct = p => p.establishment.category === 'Brewery' || p.establishment.category === 'Distillery';
  $('#apparelGrid').innerHTML = pickProducts(products, 12, {
    productCategory: 'apparel',
    filter: p => isTee(p) && isBreweryProduct(p),
    perBrandMax: 1,
  }).map(p => estabProductCardHTML(p)).join('');
  $('#glasswareGrid').innerHTML = pickProducts(products, 6, { productCategory: 'glassware', perBrandMax: 1 })
    .map(p => estabProductCardHTML(p)).join('');
  $('#accessoryGrid').innerHTML = pickProducts(products, 6, { productCategory: 'accessory', perBrandMax: 1 })
    .map(p => estabProductCardHTML(p)).join('');

  // Categories color-block counts
  const counts = {};
  products.forEach(p => { counts[p.category] = (counts[p.category] || 0) + 1; });
  document.querySelectorAll('[data-cat]').forEach(el => {
    const key = el.getAttribute('data-cat');
    const aliases = {
      apparel: ['apparel'],
      hoodie: ['apparel'], // no hoodie subcategory in new data
      hat: ['accessory'],
      glassware: ['glassware'],
      sticker: ['accessory'],
      accessory: ['accessory'],
    }[key] || [key];
    const total = aliases.reduce((sum, k) => sum + (counts[k] || 0), 0);
    el.textContent = total > 0 ? `${total} pieces` : 'Coming soon';
  });

  // Ticker
  renderTicker(estabs);

  // Search box -> /breweries.html?q=
  const search = document.getElementById('nav-search-input');
  if (search){
    search.addEventListener('keydown', e => {
      if (e.key === 'Enter'){
        const q = encodeURIComponent(search.value.trim());
        window.location.href = q ? `breweries.html?q=${q}` : 'breweries.html';
      }
    });
  }
}

if (document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
