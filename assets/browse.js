import {
  loadEstablishments, byCategory, estabCardHTML,
} from './site.js';

// Each browse page sets window.BROWSE_CATEGORIES to a string array of
// `category` values from the data (e.g. ['Brewery', 'Distillery']).
const PAGE_CATEGORIES = (typeof window !== 'undefined' && window.BROWSE_CATEGORIES) || ['Brewery', 'Distillery', 'Outdoors'];
const PAGE_LABEL = (typeof window !== 'undefined' && window.BROWSE_LABEL) || 'establishment';

const state = {
  q: '',
  sort: 'az',
};

function readURL(){
  const params = new URLSearchParams(window.location.search);
  if (params.has('q')) state.q = params.get('q') || '';
  if (params.has('sort')) state.sort = params.get('sort') || 'az';
}
function writeURL(){
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.sort && state.sort !== 'az') params.set('sort', state.sort);
  const next = params.toString() ? `?${params}` : window.location.pathname;
  history.replaceState(null, '', next);
}

function filterAndSort(estabs){
  const q = state.q.trim().toLowerCase();
  let list = estabs;
  if (q){
    list = list.filter(e =>
      (e.name || '').toLowerCase().includes(q) ||
      (e.town || '').toLowerCase().includes(q)
    );
  }
  list = [...list];
  switch (state.sort){
    case 'merch':
      list.sort((a, b) => (b.productCount || 0) - (a.productCount || 0));
      break;
    case 'town':
      list.sort((a, b) => (a.town || '').localeCompare(b.town || ''));
      break;
    case 'az':
    default:
      list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }
  return list;
}

let allInCategory = [];

function apply(){
  const filtered = filterAndSort(allInCategory);
  const grid = document.getElementById('brewGrid');
  const empty = document.getElementById('emptyState');
  const meta = document.getElementById('resultsCount');
  if (meta){
    const word = filtered.length === 1 ? PAGE_LABEL : PAGE_LABEL + 's';
    meta.textContent = `${filtered.length} ${word}`;
  }
  if (grid) grid.innerHTML = filtered.map(estabCardHTML).join('');
  if (empty) empty.style.display = filtered.length === 0 ? 'block' : 'none';
  writeURL();
}

function debounce(fn, ms){
  let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

async function init(){
  readURL();
  let estabs;
  try {
    estabs = await loadEstablishments();
  } catch (e){
    console.error(e);
    return;
  }
  allInCategory = byCategory(estabs, ...PAGE_CATEGORIES);

  const search = document.getElementById('search');
  const sort = document.getElementById('sort');
  if (search){
    search.value = state.q;
    search.addEventListener('input', debounce(() => {
      state.q = search.value;
      apply();
    }, 120));
  }
  if (sort){
    sort.value = state.sort;
    sort.addEventListener('change', () => { state.sort = sort.value; apply(); });
  }

  apply();
}

if (document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
