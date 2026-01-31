import { EPISODES } from './data/episodes.js';

const qEl = document.getElementById('q');
const seasonEl = document.getElementById('season');
const clearEl = document.getElementById('clear');
const listEl = document.getElementById('list');
const countEl = document.getElementById('count');
const activeFiltersEl = document.getElementById('activeFilters');

function normalize(text) {
  return String(text ?? '').trim().toLowerCase();
}

function autoDescription(ep) {
  const tag = formatSxEy(ep.season, ep.episode);
  const title = String(ep.title ?? '').trim();
  const hint = title ? ` ("${title}")` : '';
  return `${tag}${hint}: Short fan-made summary not added yet.`;
}

function formatSxEy(season, episode) {
  const s = String(season).padStart(2, '0');
  const e = String(episode).padStart(2, '0');
  return `S${s}E${e}`;
}

function hashString(input) {
  // Simple deterministic 32-bit hash
  const str = String(input ?? '');
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function colorFromHash(hash, offset) {
  const hue = (hash + offset) % 360;
  return `hsl(${hue} 78% 55%)`;
}

function episodeThumbDataUrl(ep) {
  // Allow overriding with a real URL later.
  if (ep.imageUrl) return ep.imageUrl;
  if (ep.image) return ep.image;

  const tag = formatSxEy(ep.season, ep.episode);
  const base = hashString(`${ep.id ?? ''}|${ep.season}|${ep.episode}|${ep.title ?? ''}`);
  const c1 = colorFromHash(base, 0);
  const c2 = colorFromHash(base, 130);
  const title = String(ep.title ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 60);

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96" role="img" aria-label="${tag} fan-made thumbnail">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c1}"/>
      <stop offset="1" stop-color="${c2}"/>
    </linearGradient>
    <filter id="s" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="rgba(0,0,0,0.35)"/>
    </filter>
  </defs>
  <rect x="8" y="8" width="80" height="80" rx="18" fill="url(#g)" filter="url(#s)"/>
  <rect x="14" y="14" width="68" height="68" rx="14" fill="rgba(0,0,0,0.18)" stroke="rgba(255,255,255,0.22)"/>
  <text x="48" y="44" text-anchor="middle" font-family="Inter, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif" font-size="18" font-weight="800" fill="rgba(255,255,255,0.96)">${tag}</text>
  <text x="48" y="62" text-anchor="middle" font-family="Inter, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif" font-size="11" font-weight="700" fill="rgba(255,255,255,0.92)">FAN MADE</text>
  <title>${title}</title>
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function buildSeasonOptions(episodes) {
  const seasons = Array.from(new Set(episodes.map(e => e.season))).sort((a, b) => a - b);
  for (const s of seasons) {
    const opt = document.createElement('option');
    opt.value = String(s);
    opt.textContent = `Season ${s}`;
    seasonEl.appendChild(opt);
  }
}

function matchesQuery(ep, query) {
  if (!query) return true;
  const haystack = [
    ep.title,
    ep.description,
    `season ${ep.season}`,
    `episode ${ep.episode}`,
    formatSxEy(ep.season, ep.episode),
  ].map(normalize).join(' | ');

  return haystack.includes(query);
}

function matchesSeason(ep, seasonValue) {
  if (seasonValue === 'all') return true;
  return String(ep.season) === String(seasonValue);
}

function render(episodes) {
  const query = normalize(qEl.value);
  const seasonValue = seasonEl.value;

  const filtered = episodes
    .filter(ep => matchesSeason(ep, seasonValue))
    .filter(ep => matchesQuery(ep, query));

  countEl.textContent = `${filtered.length} episode${filtered.length === 1 ? '' : 's'}`;

  const filterParts = [];
  if (seasonValue !== 'all') filterParts.push(`Season ${seasonValue}`);
  if (query) filterParts.push(`Search: “${qEl.value.trim()}”`);
  activeFiltersEl.textContent = filterParts.length ? filterParts.join(' · ') : 'No filters';

  listEl.replaceChildren();

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.innerHTML = `No episodes found. Try a different season or search.`;
    listEl.appendChild(empty);
    return;
  }

  for (const ep of filtered) {
    const card = document.createElement('article');
    card.className = 'card';

    const header = document.createElement('div');
    header.className = 'cardHeader';

    const headerLeft = document.createElement('div');
    headerLeft.className = 'headerLeft';

    const thumb = document.createElement('img');
    thumb.className = 'thumb';
    thumb.loading = 'lazy';
    thumb.decoding = 'async';
    thumb.src = episodeThumbDataUrl(ep);
    thumb.alt = `${formatSxEy(ep.season, ep.episode)} thumbnail`;

    const badges = document.createElement('div');
    badges.className = 'badges';

    const badge1 = document.createElement('span');
    badge1.className = 'badge';
    badge1.textContent = `Season ${ep.season}`;

    const badge2 = document.createElement('span');
    badge2.className = 'badge alt';
    badge2.textContent = `Episode ${ep.episode}`;

    badges.appendChild(badge1);
    badges.appendChild(badge2);

    headerLeft.appendChild(thumb);
    headerLeft.appendChild(badges);

    header.appendChild(headerLeft);

    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = ep.title || '(Untitled)';

    const desc = document.createElement('p');
    desc.className = 'desc';
    desc.textContent = ep.description || autoDescription(ep);

    const meta = document.createElement('div');
    meta.className = 'meta';

    const sxey = document.createElement('span');
    sxey.textContent = formatSxEy(ep.season, ep.episode);
    meta.appendChild(sxey);

    if (ep.year) {
      const year = document.createElement('span');
      year.textContent = `Year: ${ep.year}`;
      meta.appendChild(year);
    }

    if (ep.airDate) {
      const air = document.createElement('span');
      air.textContent = `Air: ${ep.airDate}`;
      meta.appendChild(air);
    }

    if (ep.runtimeMins) {
      const runtime = document.createElement('span');
      runtime.textContent = `Runtime: ${ep.runtimeMins} min`;
      meta.appendChild(runtime);
    }

    if (ep.notes) {
      const notes = document.createElement('span');
      notes.textContent = ep.notes;
      meta.appendChild(notes);
    }

    card.appendChild(header);
    card.appendChild(title);
    card.appendChild(desc);
    card.appendChild(meta);

    listEl.appendChild(card);
  }
}

function init() {
  buildSeasonOptions(EPISODES);
  render(EPISODES);

  qEl.addEventListener('input', () => render(EPISODES));
  seasonEl.addEventListener('change', () => render(EPISODES));

  clearEl.addEventListener('click', () => {
    qEl.value = '';
    seasonEl.value = 'all';
    render(EPISODES);
    qEl.focus();
  });
}

init();
