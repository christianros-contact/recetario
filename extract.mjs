// Dado un enlace (red social o web de recetas) obtiene título, texto, imagen y receta.
import { cleanTitle, guessMinutes } from './parse.mjs';
import { readRecipe, toSpanish, mostly } from './idioma.mjs';
import { getHtml, getJson, LinkError } from './red.mjs'; // la versión web lleva su propio red.mjs

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', uuml: 'ü', deg: '°', ordm: 'º', ordf: 'ª', frac12: '½', frac14: '¼', frac34: '¾', hellip: '…', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', iexcl: '¡', iquest: '¿' };

export const decode = s => String(s ?? '').replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => {
  if (n) return NAMED[n] ?? m;
  const c = h ? parseInt(h, 16) : +d;
  return c > 0 && c <= 0x10FFFF ? String.fromCodePoint(c) : m;
});
const strip = s => decode(decode(String(s ?? '').replace(/<br\s*\/?>|<\/(?:p|li|div|h\d)>/gi, '\n').replace(/<[^>]+>/g, ''))).replace(/[ \t]+/g, ' ').trim();

function metas(html) {
  const out = {};
  for (const [tag] of html.matchAll(/<meta\s[^>]*>/gi)) {
    const k = tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const v = tag.match(/content\s*=\s*"([^"]*)"/i)?.[1] ?? tag.match(/content\s*=\s*'([^']*)'/i)?.[1];
    if (k && v && !out[k]) out[k] = decode(v);
  }
  return out;
}

function findRecipe(node) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) { for (const n of node) { const r = findRecipe(n); if (r) return r; } return null; }
  if ([node['@type']].flat().includes('Recipe')) return node;
  return findRecipe(node['@graph']) || findRecipe(node.mainEntity) || findRecipe(node.mainEntityOfPage);
}

function ldRecipe(html) {
  for (const m of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { const r = findRecipe(JSON.parse(m[1].trim().replace(/[\u0000-\u001F]+/g, ' '))); if (r) return r; } catch { /* JSON roto: se prueba el siguiente */ }
  }
  return null;
}

const isoMinutes = x => { const m = String(x || '').match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/); return m ? (+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };

function ldSteps(x) {
  if (!x) return [];
  if (typeof x === 'string') return strip(x).split(/\n+/).map(s => s.trim()).filter(Boolean);
  if (Array.isArray(x)) return x.flatMap(ldSteps);
  if (x.itemListElement) return [...(x.name ? [`${strip(x.name).replace(/:$/, '')}:`] : []), ...ldSteps(x.itemListElement)];
  return ldSteps(x.text || x.name);
}
const firstImage = x => { const i = [x].flat()[0]; return typeof i === 'string' ? i : i?.url ? firstImage(i.url) : ''; };

function jsonString(html, key) {
  const m = html.match(new RegExp(`"${key}":("(?:[^"\\\\]|\\\\.)*")`));
  try { return m ? JSON.parse(m[1]) : ''; } catch { return ''; }
}

// Facebook, X y Threads recortan la descripción; el texto entero suele venir en el JSON de la página.
function fullText(html, short) {
  const key = short.replace(/\s+/g, ' ').slice(0, 25);
  if (key.length < 10) return short;
  let best = short;
  for (const m of html.matchAll(/"text":("(?:[^"\\]|\\.)*")/g)) {
    if (m[1].length <= best.length) continue;
    try { const t = JSON.parse(m[1]); if (t.length > best.length && t.replace(/\s+/g, ' ').startsWith(key)) best = t; } catch { /* no es texto */ }
  }
  return best;
}

const SITES = [
  ['Instagram', /(^|\.)instagram\.com$/], ['TikTok', /(^|\.)tiktok\.com$/],
  ['YouTube', /(^|\.)(youtube\.com|youtu\.be)$/], ['Facebook', /(^|\.)(facebook\.com|fb\.watch|fb\.com)$/],
  ['Pinterest', /(^|\.)(pinterest\.[a-z.]+|pin\.it)$/], ['X', /(^|\.)(x\.com|twitter\.com|t\.co)$/], ['Threads', /(^|\.)threads\.(net|com)$/],
];
const siteOf = host => SITES.find(([, re]) => re.test(host))?.[0] || host.replace(/^www\./, '');

// Admite "Mira esta receta https://..." tal y como lo copian las apps al compartir.
export function normalizeLink(input) {
  const s = String(input ?? '').trim();
  const raw = s.match(/https?:\/\/\S+/i)?.[0] ?? (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s) ? `https://${s}` : null);
  if (!raw) throw new LinkError('Eso no parece un enlace. Copia el enlace de la publicación y pégalo aquí.');
  let u;
  try { u = new URL(raw.replace(/[)\].,;]+$/, '')); } catch { throw new LinkError('El enlace está incompleto.'); }
  for (const k of [...u.searchParams.keys()]) if (/^(utm_.*|igsh|igshid|img_index|fbclid|gclid|si|is_from_webapp|sender_device|web_id|_r|_t|mibextid|feature|pp)$/i.test(k)) u.searchParams.delete(k);
  u.hash = '';
  return u.href;
}

// Lo que se guarda cuando la publicación no se deja leer: el enlace y un nombre sacado de él.
export function bareLink(link) {
  const u = new URL(link), site = siteOf(u.hostname);
  let slug = u.pathname.split('/').filter(Boolean).pop() || '';
  try { slug = decodeURIComponent(slug); } catch { /* se usa tal cual */ }
  slug = slug.replace(/\.\w{2,5}$/, '');
  const words = SITES.some(([n]) => n === site) || !/^\p{L}+(?:[-_]\p{L}+)+$/u.test(slug) ? '' : slug.replace(/[-_]+/g, ' ');
  return { site, title: words ? words[0].toUpperCase() + words.slice(1) : `Enlace de ${site}`, ingredients: [], steps: [], minutes: 0, timeBy: 'aprox', foreign: false, text: '', image: '' };
}

export async function extract(link, follow = true) {
  let page;
  try { page = await getHtml(link); }
  catch (e) {
    if (e instanceof LinkError) throw e;
    throw new LinkError(e.name === 'TimeoutError' ? 'La página tarda demasiado en responder. Prueba otra vez.' : 'No he podido abrir ese enlace. Prueba otra vez.');
  }
  const { html } = page;
  const site = siteOf(new URL(link).hostname);
  const meta = metas(html);
  let text = '', title = '', image = meta['og:image'] || meta['twitter:image'] || '';

  if (site === 'TikTok') {
    try {
      const j = JSON.parse(html.match(/<script[^>]*__UNIVERSAL_DATA_FOR_REHYDRATION__[^>]*>([\s\S]*?)<\/script>/)[1]);
      const item = j.__DEFAULT_SCOPE__['webapp.video-detail'].itemInfo.itemStruct;
      const parts = (item.contents || []).map(c => c.desc).filter(Boolean).join('\n');
      text = parts.length >= (item.desc || '').length ? parts : item.desc;
      image = item.video?.originCover || item.video?.cover || item.imagePost?.images?.[0]?.imageURL?.urlList?.[0] || image;
    } catch {
      // Un enlace roto acaba en la portada de TikTok, con el vídeo de otra persona.
      if (!/\/(?:video|photo)\/\d/.test(page.url)) throw new LinkError('TikTok no encuentra ese vídeo. Copia otra vez el enlace.');
      text = jsonString(html, 'desc') || meta['og:description'] || '';
      try { const o = await getJson(`https://www.tiktok.com/oembed?url=${encodeURIComponent(page.url)}`); text ||= o.title || ''; image ||= o.thumbnail_url || ''; } catch { /* sin datos extra */ }
    }
  } else if (site === 'YouTube') {
    title = meta['og:title'] || '';
    text = jsonString(html, 'shortDescription') || jsonString(html, 'attributedDescription":{"content') || meta['og:description'] || '';
    if (!title) {
      try { const o = await getJson(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(page.url)}`); title = o.title; image ||= o.thumbnail_url; } catch { /* sin datos extra */ }
    }
  } else if (site === 'Instagram') {
    const quoted = s => (s || '').match(/:\s*["“]([\s\S]*)["”]\.?\s*$/)?.[1] || '';
    text = [quoted(meta['og:title']), quoted(meta['og:description'])].sort((a, b) => b.length - a.length)[0];
    const code = new URL(page.url).pathname.match(/\/(?:p|reels?|tv)\/([\w-]+)/)?.[1];
    if (code && (!text || !image || /(?:…|\.\.\.)$/.test(text))) {
      try {
        const e = (await getHtml(`https://www.instagram.com/p/${code}/embed/captioned/`)).html;
        const c = e.match(/class="Caption"[^>]*>([\s\S]*?)(?:<div class="CaptionComments"|<\/div>)/)?.[1];
        const t = c ? strip(c.replace(/<a class="CaptionUsername"[\s\S]*?<\/a>/, '')) : '';
        if (t.length > text.length) text = t;
        image ||= decode(e.match(/class="EmbeddedMediaImage"[^>]*?src="([^"]+)"/)?.[1] || '');
      } catch { /* sin datos extra */ }
    }
  } else if (['Facebook', 'X', 'Threads', 'Pinterest'].includes(site)) {
    const d = meta['og:description'] || meta.description || '', t = meta['og:title'] || '';
    text = fullText(html, d.length > 20 ? d : t);
    if (site === 'Pinterest') title = t;
  } else {
    title = meta['og:title'] || strip(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
    text = '';
  }

  const ld = ldRecipe(html);
  let recipe;
  if (ld) {
    const ingredients = [ld.recipeIngredient ?? ld.ingredients ?? []].flat().map(strip).filter(Boolean);
    recipe = { title: strip(ld.name), ingredients, steps: ldSteps(ld.recipeInstructions) };
    image = firstImage(ld.image) || image;
    // Los pines suelen traer solo los ingredientes: los pasos están en la web enlazada.
    if (follow && site === 'Pinterest' && !recipe.steps.length) {
      const src = jsonString(html, 'link');
      if (/^https?:/.test(src) && siteOf(new URL(src).hostname) !== 'Pinterest') {
        try { const o = await extract(src, false); if (o.steps.length && o.ingredients.length) { recipe.steps = o.steps; recipe.ingredients = o.ingredients; } } catch { /* la web original no responde */ }
      }
    }
  } else {
    recipe = await readRecipe(text.replace(/\s\S*\s*(?:…|\.{2,3})\s*$/, ''));
    if (title) {
      recipe.title = cleanTitle(title);
      if ((mostly(text.split('\n')) ?? 'xx') !== 'es') recipe.title = (await toSpanish({ title: recipe.title, ingredients: [], steps: [] })).title;
    }
  }

  if (ld && follow) recipe = await toSpanish(recipe);

  const known = SITES.some(([n]) => n === site);
  if (!ld && !text && !title && !image) {
    throw new LinkError(page.status >= 400 ? 'Esa página no existe o está bloqueada.' : `${known ? site : 'La página'} no deja ver esa publicación. Puede que sea privada o que se haya borrado.`);
  }
  if (!ld && page.status >= 400) throw new LinkError('Esa página no existe o está bloqueada.');

  if (image) { try { image = new URL(decode(image), page.url).href; } catch { image = ''; } }
  const written = ld ? isoMinutes(ld.totalTime) || isoMinutes(ld.prepTime) + isoMinutes(ld.cookTime) : 0;
  const minutes = written || guessMinutes(recipe.steps, text);
  return { foreign: !!recipe.foreign, minutes, timeBy: written ? 'web' : 'aprox', site, title: recipe.title || `Receta de ${site}`, ingredients: recipe.ingredients, steps: recipe.steps, image, text: text.slice(0, 20000) };
}
