// Leaflet-based map with pins per location, a centralized active-state model,
// optional clustering, an expandable sidebar, and a side panel for brewery details.
// Loaded by index.html (mode: "view-only") and map.html (mode: "full").

import {
  loadBreweries, qualifiedBreweries, shopHref, logoUrl, tagsForBrewery,
} from './site.js';

const WA_CENTER = [47.5, -120.5];
const WA_BOUNDS = [[45.5, -125], [49.1, -116.5]];

function escapeHtml(s){
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

// ---------------- panel ----------------

function panelHTML(brewery, activeLoc){
  const logo = logoUrl(brewery);
  const tags = tagsForBrewery(brewery);
  const locs = brewery.locations || [];
  const isMulti = locs.length > 1;
  const rating = activeLoc.rating ?? brewery.rating;
  const reviews = activeLoc.reviewCount ?? brewery.reviewCount;
  const initials = (brewery.name || '?').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('');
  return `
    <button class="map-panel-close" aria-label="Close panel">&times;</button>
    <div class="map-panel-body">
      <div class="map-panel-logo${logo ? '' : ' no-img'}">
        ${logo ? `<img src="${escapeHtml(logo)}" alt="${escapeHtml(brewery.name)} logo" />` : ''}
        <span class="placeholder">${escapeHtml(initials)}</span>
      </div>
      <span class="map-panel-city">${escapeHtml(activeLoc.city || brewery.city || '')}${isMulti ? ` · ${locs.length} locations` : ''}</span>
      <h3>${escapeHtml(brewery.name)}</h3>
      ${rating ? `<div class="map-panel-rating">★ ${rating.toFixed(1)} · ${(reviews || 0).toLocaleString()} reviews</div>` : ''}
      <div class="brew-tags">${tags.map(t => `<span>${escapeHtml(t)}</span>`).join('')}</div>
      <p class="map-panel-address">${escapeHtml(activeLoc.address || brewery.address || '')}</p>
      ${isMulti ? `
        <div class="map-panel-locations">
          <span class="map-panel-locations-label">All locations</span>
          <ul>
            ${locs.map(l => `
              <li class="${l.placeId === activeLoc.placeId ? 'active' : ''}" data-placeid="${escapeHtml(l.placeId)}">
                <strong>${escapeHtml(l.name)}</strong>
                <span>${escapeHtml(l.address || l.city || '')}</span>
              </li>
            `).join('')}
          </ul>
        </div>
      ` : ''}
      <a class="map-panel-cta" href="${escapeHtml(shopHref(brewery))}" target="_blank" rel="noopener">Shop merch →</a>
    </div>
  `;
}

function ensurePanelEl(host){
  let panel = document.getElementById('mapPanel');
  if (!panel){
    panel = document.createElement('aside');
    panel.id = 'mapPanel';
    panel.className = 'map-panel';
    panel.setAttribute('aria-hidden', 'true');
    host.appendChild(panel);

    const backdrop = document.createElement('div');
    backdrop.id = 'mapPanelBackdrop';
    backdrop.className = 'map-panel-backdrop';
    host.appendChild(backdrop);
  }
  return panel;
}

// ---------------- main ----------------

export async function initMap({ containerId, mode = 'full' } = {}){
  const el = document.getElementById(containerId);
  if (!el || typeof L === 'undefined') return;

  const all = await loadBreweries();
  const breweries = qualifiedBreweries(all);
  const sortedBreweries = [...breweries].sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  const interactive = mode === 'full';

  const map = L.map(el, {
    center: WA_CENTER,
    zoom: interactive ? 7 : 6.5,
    minZoom: 6,
    maxZoom: 17,
    scrollWheelZoom: interactive,
    zoomControl: interactive,
    attributionControl: interactive,
    dragging: interactive,
    doubleClickZoom: interactive,
    boxZoom: interactive,
    keyboard: interactive,
    touchZoom: interactive,
    maxBounds: WA_BOUNDS,
    maxBoundsViscosity: 0.6,
  });

  L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; <a href="https://openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    subdomains: 'abcd',
    maxZoom: 19,
  }).addTo(map);

  // Choose layer: cluster for the full interactive map, plain layer group for the view-only embed.
  const useClusters = interactive && typeof L.markerClusterGroup === 'function';
  const pinsLayer = useClusters
    ? L.markerClusterGroup({
        showCoverageOnHover: false,
        maxClusterRadius: 50,
        spiderfyOnMaxZoom: true,
        disableClusteringAtZoom: 13,
      })
    : L.layerGroup();
  pinsLayer.addTo(map);

  // ---- Marker creation ----
  const markersByPlaceId = new Map();
  let pinCount = 0;
  breweries.forEach(brewery => {
    (brewery.locations || []).forEach(loc => {
      if (!loc.lat || !loc.lng) return;
      const marker = L.marker([loc.lat, loc.lng], {
        icon: L.divIcon({
          className: 'map-pin-icon',
          html: `<span class="map-pin-dot"></span>`,
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        }),
        keyboard: interactive,
        title: brewery.name,
        riseOnHover: true,
        interactive: interactive, // disables hit-testing in view-only mode
      });
      if (interactive){
        marker.on('click', () => setActive(brewery, loc));
      }
      marker.addTo(pinsLayer);
      markersByPlaceId.set(loc.placeId, { marker, brewery, loc });
      pinCount++;
    });
  });

  // ---- View-only mode bails out here ----
  if (!interactive){
    return { map, brewerCount: breweries.length, pinCount };
  }

  // ===== Interactive ("full") mode =====

  // Resolve sidebar elements (looked up internally so the call site doesn't have to wire them).
  const sidebarEl = document.getElementById('mapList');
  const searchEl = document.getElementById('mapSearch');
  const metaEl = document.getElementById('mapSidebarMeta');

  // Anchor the panel inside the map's shell so it stays inside the rounded frame.
  const panelHost = el.closest('.map-shell') || document.body;
  const panel = ensurePanelEl(panelHost);
  const backdrop = document.getElementById('mapPanelBackdrop');

  // ---- Centralized state ----
  const state = { active: null, listFilter: '' };

  function setActive(brewery, loc){
    state.active = { brewery, loc };
    syncPin();
    syncSidebar();
    syncPanel();
    syncMap();
  }
  function clearActive(){
    state.active = null;
    syncPin();
    syncSidebar();
    closePanel();
  }

  // --- Sync functions: each reads state.active and updates one surface ---

  function syncPin(){
    document.querySelectorAll('.map-pin-dot.active').forEach(el => el.classList.remove('active'));
    if (!state.active) return;
    const entry = markersByPlaceId.get(state.active.loc.placeId);
    const dot = entry?.marker.getElement()?.querySelector('.map-pin-dot');
    if (dot) dot.classList.add('active');
  }

  function syncMap(){
    if (!state.active) return;
    const { lat, lng } = state.active.loc;
    if (!lat || !lng) return;
    const targetZoom = Math.max(map.getZoom(), 13);
    // Past disableClusteringAtZoom (13) so the marker is guaranteed un-clustered.
    map.flyTo([lat, lng], targetZoom, { animate: true, duration: 0.5 });
  }

  // Re-apply the active dot whenever the visible marker set changes (clusters expand/collapse).
  map.on('zoomend moveend', syncPin);
  if (useClusters){
    pinsLayer.on('animationend', syncPin);
  }

  function syncPanel(){
    if (!state.active) return;
    panel.innerHTML = panelHTML(state.active.brewery, state.active.loc);
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    backdrop?.classList.add('open');
    // Wire panel inner controls
    panel.querySelector('.map-panel-close')?.addEventListener('click', closePanel);
    panel.querySelectorAll('.map-panel-locations li').forEach(li => {
      li.addEventListener('click', () => {
        const pid = li.dataset.placeid;
        const otherLoc = state.active.brewery.locations.find(l => l.placeId === pid);
        if (otherLoc) setActive(state.active.brewery, otherLoc);
      });
    });
  }

  function closePanel(){
    panel.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
    backdrop?.classList.remove('open');
    state.active = null;
    syncPin();
    syncSidebar();
  }

  // ---- Sidebar list (one row per brand, expandable when active) ----

  function brandRowHTML(b, active){
    const locCount = (b.locations || []).length;
    const cityLabel = b.city
      ? (locCount > 1 ? `${b.city} · ${locCount} locations` : b.city)
      : (locCount > 1 ? `${locCount} locations` : '');
    const slug = b.slug || (b.locations?.[0]?.slug) || b.placeId;
    const expansion = active && locCount > 1 ? `
      <ul class="map-list-locations">
        ${b.locations.map(l => `
          <li class="${state.active?.loc.placeId === l.placeId ? 'active' : ''}" data-placeid="${escapeHtml(l.placeId)}">
            <strong>${escapeHtml(l.name)}</strong>
            <span>${escapeHtml(l.city || '')}</span>
          </li>
        `).join('')}
      </ul>
    ` : '';
    return `
      <li class="map-list-brand ${active ? 'active' : ''}" data-slug="${escapeHtml(slug)}">
        <div class="map-list-row">
          <strong>${escapeHtml(b.name)}</strong>
          <span class="map-list-city">${escapeHtml(cityLabel)}</span>
        </div>
        ${expansion}
      </li>
    `;
  }

  function getFilteredBreweries(){
    const q = state.listFilter.trim().toLowerCase();
    if (!q) return sortedBreweries;
    return sortedBreweries.filter(b => {
      if ((b.name || '').toLowerCase().includes(q)) return true;
      const cities = b.cities || (b.city ? [b.city] : []);
      if (cities.some(c => c.toLowerCase().includes(q))) return true;
      return (b.locations || []).some(l => (l.name || '').toLowerCase().includes(q));
    });
  }

  function syncSidebar(){
    if (!sidebarEl) return;
    const filtered = getFilteredBreweries();
    if (metaEl) metaEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'brewery' : 'breweries'}`;
    const activeSlug = state.active?.brewery.slug;
    sidebarEl.innerHTML = filtered.map(b => brandRowHTML(b, activeSlug && b.slug === activeSlug)).join('');
    sidebarEl.querySelectorAll('.map-list-brand').forEach(brandEl => {
      const slug = brandEl.dataset.slug;
      const brewery = filtered.find(b => (b.slug || b.locations?.[0]?.slug || b.placeId) === slug);
      if (!brewery) return;
      // Click on the brand row (but NOT on a sub-location) → activate primary location
      brandEl.querySelector('.map-list-row')?.addEventListener('click', () => {
        const primary = brewery.locations[0];
        setActive(brewery, primary);
      });
      // Click on a sub-location pill → activate that specific location
      brandEl.querySelectorAll('.map-list-locations li').forEach(li => {
        li.addEventListener('click', e => {
          e.stopPropagation();
          const pid = li.dataset.placeid;
          const loc = brewery.locations.find(l => l.placeId === pid);
          if (loc) setActive(brewery, loc);
        });
      });
    });
    // Keep the active row scrolled into view
    if (activeSlug){
      const activeEl = sidebarEl.querySelector(`.map-list-brand[data-slug="${CSS.escape(activeSlug)}"]`);
      activeEl?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  // ---- Search input ----
  if (searchEl){
    let t;
    searchEl.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => { state.listFilter = searchEl.value; syncSidebar(); }, 120);
    });
  }

  // ---- Global UX wiring ----
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePanel(); });
  backdrop?.addEventListener('click', closePanel);

  // Initial render
  syncSidebar();

  return { map, brewerCount: breweries.length, pinCount };
}
