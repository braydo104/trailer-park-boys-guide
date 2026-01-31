import { writeFile } from 'node:fs/promises';

const WIKI_API = 'https://en.wikipedia.org/w/api.php';
const PAGE_TITLE = 'List_of_Trailer_Park_Boys_episodes';

function normalizeTitle(raw) {
  const t = String(raw ?? '').trim();
  if (!t) return '';
  return t.replace(/^"|"$/g, '').trim();
}

function parseSeasonHeading(line) {
  // Examples:
  // ==Season 1 (2001)==
  // ===Season 1 (2001)===
  // == Series 1 (2001) ==
  const m = line.match(/^==+\s*(?:Season|Series)\s+(\d+)\b/i);
  if (!m) return null;
  return Number(m[1]);
}

function parseParam(block, paramName) {
  // Handles:
  // |Title = Foo
  // | Title = Foo
  // |Title=Foo
  // Value may include wiki markup; we keep it mostly plain.
  const re = new RegExp(`\\|\\s*${paramName}\\s*=\\s*([^\n\r]+)`, 'i');
  const m = block.match(re);
  return m ? m[1].trim() : '';
}

function stripWikiMarkup(text) {
  let t = String(text ?? '');
  // Remove refs
  t = t.replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  t = t.replace(/<ref[^\/]*\/>/gi, '');
  // Convert wikilinks [[A|B]] -> B, [[A]] -> A
  t = t.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2');
  t = t.replace(/\[\[([^\]]+)\]\]/g, '$1');
  // Remove templates {{...}} (best-effort; non-nested)
  t = t.replace(/\{\{[^{}]*\}\}/g, '');
  // Remove italics/bold markup
  t = t.replace(/''+/g, '');
  // Collapse whitespace
  t = t.replace(/\s+/g, ' ').trim();
  return t;
}

function captureTemplate(text, startIndex) {
  // Captures a template starting at `{{` using simple brace counting.
  // Returns { block, endIndex } where endIndex is exclusive.
  let depth = 0;
  let i = startIndex;

  while (i < text.length) {
    const two = text.slice(i, i + 2);
    if (two === '{{') {
      depth++;
      i += 2;
      continue;
    }
    if (two === '}}') {
      depth--;
      i += 2;
      if (depth <= 0) {
        return { block: text.slice(startIndex, i), endIndex: i };
      }
      continue;
    }
    i++;
  }

  return { block: text.slice(startIndex), endIndex: text.length };
}

function makeAutoDescription({ season, episode, title }) {
  const t = title.toLowerCase();
  const tag = `S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')}`;

  const buckets = [
    { re: /(dope|weed|hash|pot|marijuana|bud)/i, text: 'a risky dope-related idea' },
    { re: /(money|cash|dollar|steal|rob|loot|con)/i, text: 'a money-making scheme' },
    { re: /(jail|prison|parole|probation)/i, text: 'staying out of jail' },
    { re: /(election|vote|campaign|mayor)/i, text: 'park politics' },
    { re: /(christmas|xmas|holiday)/i, text: 'holiday chaos' },
    { re: /(wedding|marry|marriage)/i, text: 'relationship drama' },
    { re: /(fire|burn|explosion)/i, text: 'a situation getting dangerously out of hand' },
    { re: /(police|cop|law|court)/i, text: 'trouble with the law' },
  ];

  const hit = buckets.find(b => b.re.test(t));
  const theme = hit?.text ?? 'another plan that does not go smoothly';

  // Keep it short, original, and non-spoilery.
  return `${tag}: Ricky, Julian, and Bubbles try ${theme} in Sunnyvale, but small problems quickly turn into bigger ones.`;
}

async function fetchWikitext() {
  const url = new URL(WIKI_API);
  url.searchParams.set('action', 'query');
  url.searchParams.set('format', 'json');
  url.searchParams.set('formatversion', '2');
  url.searchParams.set('prop', 'revisions');
  url.searchParams.set('rvprop', 'content');
  url.searchParams.set('rvslots', 'main');
  url.searchParams.set('titles', PAGE_TITLE);
  url.searchParams.set('origin', '*');

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Wiki fetch failed: ${res.status} ${res.statusText}`);
  const json = await res.json();
  const page = json?.query?.pages?.[0];
  const content = page?.revisions?.[0]?.slots?.main?.content;
  if (!content) throw new Error('Could not read wikitext content from API response');
  return content;
}

function extractEpisodesFromWikitext(wikitext) {
  // Strategy:
  // - Track current season from ==Season N== headings.
  // - Find occurrences of "{{Episode list" (including /sublist) in the wikitext.
  // - Capture the full template block via brace counting, then pull EpisodeNumber2/Title/OriginalAirDate.
  const lines = wikitext.split(/\r?\n/);

  let currentSeason = null;
  const episodes = [];

  let offset = 0;
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];

    const season = parseSeasonHeading(line);
    if (season != null) currentSeason = season;

    const lower = line.toLowerCase();
    const startInLine = lower.indexOf('{{episode list');
    if (startInLine === -1) {
      offset += line.length + 1;
      continue;
    }
    if (!currentSeason) {
      offset += line.length + 1;
      continue;
    }

    const start = offset + startInLine;
    const { block } = captureTemplate(wikitext, start);

    const epNumRaw = parseParam(block, 'EpisodeNumber2') || parseParam(block, 'EpisodeNumber');
    const titleRaw = parseParam(block, 'Title');
    const airRaw = parseParam(block, 'OriginalAirDate');

    const episodeNum = Number(stripWikiMarkup(epNumRaw));
    const title = normalizeTitle(stripWikiMarkup(titleRaw));
    const airDate = stripWikiMarkup(airRaw);

    if (Number.isFinite(episodeNum) && episodeNum > 0 && title) {
      episodes.push({
        season: currentSeason,
        episode: episodeNum,
        title,
        airDate: airDate || undefined,
      });
    }

    offset += line.length + 1;
  }

  // De-dup in case of parsing duplicates
  const seen = new Set();
  const unique = [];
  for (const e of episodes) {
    const key = `${e.season}-${e.episode}-${e.title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(e);
  }

  unique.sort((a, b) => (a.season - b.season) || (a.episode - b.episode));
  return unique;
}

function toEpisodesJs(episodes) {
  const header = `// Auto-generated episode list for the guide app.
// Source for episode TITLES/NUMBERING: Wikipedia page ${PAGE_TITLE} (facts).
// Descriptions are original, fan-made one-liners generated by a script.
// Re-run: node scripts/generate-episodes.mjs
\n`;

  const body = episodes.map(e => {
    const id = `s${e.season}e${e.episode}`;
    const description = makeAutoDescription({ season: e.season, episode: e.episode, title: e.title });
    return {
      id,
      season: e.season,
      episode: e.episode,
      title: e.title,
      description,
      airDate: e.airDate,
    };
  });

  return header +
    `export const EPISODES = ${JSON.stringify(body, null, 2)};\n`;
}

async function main() {
  const wikitext = await fetchWikitext();
  const episodes = extractEpisodesFromWikitext(wikitext);
  if (episodes.length === 0) {
    throw new Error('Parsed 0 episodes. The wiki page format may have changed.');
  }

  const out = toEpisodesJs(episodes);
  await writeFile(new URL('../data/episodes.js', import.meta.url), out, 'utf8');

  // eslint-disable-next-line no-console
  console.log(`Wrote ${episodes.length} episodes to data/episodes.js`);
}

main().catch(err => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exitCode = 1;
});
