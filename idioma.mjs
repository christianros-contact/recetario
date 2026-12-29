// Deja cada receta en castellano: quita lo repetido en otro idioma y traduce lo que solo venga en otro.
import { clean, relines, parseRecipeText, PROMO } from './parse.mjs';

const set = s => new Set(s.split(/\s+/));
// Palabras que también existen en otros idiomas: cuentan poco.
const WEAK = set('de la el un una en a que se para con al y o los las del no por sal pan');
const WORDS = {
  es: set('y los las del por hasta unos unas muy más cuando luego después aceite oliva harina huevo huevos azúcar leche mantequilla cebolla cebollas ajo ajos patata patatas papas queso jamón pollo carne pimienta agua levadura nata limón naranja tomate tomates pimiento zanahoria zanahorias cucharada cucharadas cucharadita cucharaditas cdas cda cdta taza tazas vaso vasos gramos dientes diente loncha lonchas pizca gusto horno minutos arroz atún calabacín berenjena garbanzos lentejas perejil orégano canela vainilla miel yogur galletas almendras nueces mezclar mezclamos añadir añadimos batir batimos hornear horneamos cocinar dejar dejamos poner ponemos ingredientes elaboración preparación pasos receta salsa caldo vino ternera cerdo gambas huevas maicena mayonesa mostaza vinagre plátano manzana fresas fresa bicarbonato ralladura zumo jugo rallado picado picada cocido fresco'),
  en: set('the and of with for to until into your then this salt taste flour egg eggs sugar milk butter onion onions garlic potato potatoes cheese ham chicken beef pork pepper water oil olive yeast cream lemon tomato tomatoes carrot carrots tablespoon tablespoons teaspoon teaspoons tbsp tsp cup cups glass slice slices clove cloves pinch oven minutes rice tuna spinach parsley oregano cinnamon honey yogurt almonds walnuts mix add stir bake cook whisk pour preheat combine place heat let serve ingredients instructions directions method sauce broth wine shrimp mustard vinegar banana apple strawberries baking powder soda large small fresh chopped minced grated melted ground sliced diced black white brown red bread dough recipe about you is are it on'),
  fr: set('et les des du au aux avec pour dans une le farine œuf œufs oeuf oeufs sucre lait beurre oignon oignons ail sel poivre eau huile fromage jambon poulet viande levure crème citron tomates pommes terre cuillère cuillères soupe café tasse pincée four minutes riz miel mélanger ajouter cuire fouetter verser ingrédients préparation chocolat noir vanille'),
  it: set('il lo gli di con per della del dello delle nel una uova uovo farina zucchero latte burro cipolla aglio patate formaggio prosciutto pollo carne pepe acqua olio oliva lievito panna limone pomodori pomodoro cucchiaio cucchiai cucchiaino bicchiere pizzico sale forno minuti riso miele mescolare aggiungere cuocere versare ingredienti preparazione'),
  pt: set('e os as do da dos das com não você até ovo ovos farinha açúcar leite manteiga cebola alho batata batatas queijo presunto frango carne pimenta água óleo azeite fermento creme limão tomate xícara xícaras colher colheres sopa chá copo pitada forno minutos arroz mel misture adicione asse bata preparo gosto'),
  de: set('und der die das mit den dem ein eine für bis zum eier ei mehl zucker milch butter zwiebel zwiebeln knoblauch kartoffeln käse schinken hähnchen fleisch pfeffer salz wasser öl hefe sahne zitrone tomaten esslöffel teelöffel prise ofen minuten reis honig mischen backen kochen rühren zutaten zubereitung backpulver'),
  ca: set('i els les amb per ous ou farina sucre llet mantega ceba all patates formatge pernil pollastre carn pebre aigua oli llevat nata llimona tomàquet tomàquets cullerada cullerades got pessic forn minuts arròs mel barrejar afegir coure elaboració preparació'),
};
const ING = /^(?:ingredients|ingrédients|ingredienti|zutaten|what you(?:'|’)?(?:ll)? need|you(?:'|’)ll need|you will need)(?!\p{L})/iu;
const STEP = /^(?:instructions?|directions?|method|preparation|steps|how to make(?: it)?|préparation|étapes|procedimento|preparazione|preparo|modo de (?:preparo|fazer)|zubereitung|anleitung|preparació|elaboració)(?!\p{L})/iu;
const headOf = l => { const t = l.replace(/^[^\p{L}]+/u, ''); return t.length < 45 || t.slice(0, 45).includes(':') ? (ING.test(t) ? 'Ingredientes' : STEP.test(t) ? 'Elaboración' : '') : ''; };

// 'es', otro idioma ('en', 'fr'..., 'xx' si usa otro alfabeto) o null si no se puede saber.
export function langOf(line) {
  const letters = line.match(/\p{L}/gu)?.length || 0;
  if (letters > 1 && (line.match(/\p{Script=Latin}/gu)?.length || 0) < letters / 2) return 'xx';
  const words = line.toLowerCase().match(/\p{L}+/gu) || [];
  let best = null, top = 0;
  for (const [lang, list] of Object.entries(WORDS)) {
    const weak = words.filter(w => WEAK.has(w) && (lang === 'es' || list.has(w))).length;
    const n = words.filter(w => !WEAK.has(w) && list.has(w)).length + Math.min(0.9, weak * (lang === 'es' ? 0.4 : 0.3));
    if (n >= 1 && n > top) { top = n; best = lang; }
  }
  return best;
}
export const mostly = lines => {
  const n = {};
  for (const l of lines) { const k = langOf(l); if (k) n[k] = (n[k] || 0) + 1; }
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
};

// "2 patatas / 2 potatoes" o "2 patatas (2 potatoes)" en la misma línea.
export function oneLanguage(line) {
  const m = line.match(/^(.+?)\s*(?:\s[/|–—-]\s|(?<!\d)\/(?!\d))\s*(.+)$/) || line.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
  if (!m) return line;
  const a = langOf(m[1]), b = langOf(m[2]);
  if (a === 'es' && b && b !== 'es') return m[1].trim();
  if (b === 'es' && a && a !== 'es') return m[2].trim();
  return line;
}

// Reparte las líneas en castellano / otro idioma. Una palabra suelta en inglés ("200 g cream cheese") no cuenta.
export function splitLanguages(lines) {
  const tag = lines.map(l => (headOf(l) ? 'head' : langOf(l)));
  const es = tag.filter(t => t === 'es').length, other = tag.filter(t => t && t !== 'es').length;
  if (!other) return { es: lines, other: [] };
  if (!es) return { es: [], other: lines };
  const known = tag.map((t, i) => [t, i]).filter(([t]) => t);
  const foreign = new Set(known.filter(([t]) => t !== 'es').map(([, i]) => i));
  const alone = known.filter(([t, i], k) => t !== 'es' && t !== 'head' && (known[k - 1]?.[0] ?? 'es') === 'es' && (known[k + 1]?.[0] ?? 'es') === 'es').map(([, i]) => i);
  const alternating = alone.length >= 3 && alone.length >= es * 0.6; // una línea en cada idioma
  if (!alternating) for (const i of alone) foreign.delete(i);
  if (foreign.size < 2) return { es: lines, other: [] };
  const out = { es: [], other: [] };
  let now = null;
  lines.forEach((l, i) => {
    if (tag[i]) now = foreign.has(i) ? 'other' : 'es';
    else if (alternating) { if (!out.es.includes(l)) out.es.push(l); return; }
    out[now ?? (foreign.has(known[0][1]) ? 'other' : 'es')].push(l);
  });
  return out;
}

const FRACTIONS = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3' };
const digits = s => (s.match(/\d+/g) || []).sort().join();
const unescape = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

async function ask(q, from) {
  const r = await fetch(`https://api.mymemory.translated.net/get?mt=1&langpair=${from}%7Ces&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(15000) });
  const j = await r.json();
  if (!r.ok || +j.responseStatus !== 200 || j.quotaFinished) throw new Error(`Traductor: ${j.responseStatus} ${j.responseDetails || ''}`);
  // Se prefiere la traducción automática: las frases aportadas por usuarios a veces cambian las cantidades.
  return unescape([j.matches].flat().find(m => m?.['created-by'] === 'MT!')?.translation || j.responseData.translatedText);
}

const bytes = s => new TextEncoder().encode(s).length;
function pieces(line) { // el traductor admite 500 bytes por consulta
  const out = [];
  for (const w of line.split(/(?<=[.!?;,])\s+|(?<=\S{40,})\s+/)) {
    if (out.length && bytes(`${out.at(-1)} ${w}`) < 450) out[out.length - 1] += ` ${w}`; else out.push(w);
  }
  return out;
}

async function translateLines(lines, from) {
  const src = lines.map(l => l.replace(/(\d)?\s?([½¼¾⅓⅔])/g, (_, n, f) => (n ? `${n} ` : '') + FRACTIONS[f]));
  const lang = !from || from === 'xx' ? 'Autodetect' : from;
  const groups = [];
  src.forEach((l, i) => {
    const g = groups.at(-1);
    if (g && bytes(l) < 450 && g.size + bytes(l) + 1 < 450) { g.at.push(i); g.size += bytes(l) + 1; } else groups.push({ at: [i], size: bytes(l) });
  });
  const out = [];
  const single = async i => {
    const t = (await Promise.all(pieces(src[i]).map(p => ask(p, lang)))).join(' ').replace(/\s+/g, ' ').trim();
    if (digits(t) !== digits(src[i])) throw new Error('La traducción cambia las cantidades');
    out[i] = t;
  };
  const work = async g => {
    if (g.at.length > 1) {
      const t = (await ask(g.at.map(i => src[i]).join('\n'), lang)).split('\n').map(x => x.trim()).filter(Boolean);
      if (t.length === g.at.length) {
        await Promise.all(g.at.map((i, k) => (digits(t[k]) === digits(src[i]) ? (out[i] = t[k]) : single(i))));
        return;
      }
    }
    await Promise.all(g.at.map(single));
  };
  const queue = [...groups];
  await Promise.all([1, 2, 3].map(async () => { while (queue.length) await work(queue.shift()); }));
  return out;
}

// Traduce lo que haga falta de una receta ya leída. Si falla, la deja igual con foreign: true.
export async function toSpanish({ title = '', ingredients, steps }) {
  const pick = a => { const { es, other } = splitLanguages(a.map(oneLanguage)); return !other.length || (es.length >= 2 && es.length >= other.length * 0.5) ? es : a; };
  const ing = pick(ingredients), st = pick(steps);
  const from = mostly([...ing, ...st, title]);
  const need = a => a.length > 0 && !['es', null].includes(mostly(a) ?? from);
  const parts = [need([title]) ? [title] : [], need(ing) ? ing : [], need(st) ? st : []];
  const res = { title, ingredients: ing, steps: st, foreign: false };
  if (!parts.flat().length) return res;
  try {
    const t = await translateLines(parts.flat(), from === 'es' ? mostly(parts.flat()) : from);
    if (parts[0].length) res.title = t.shift().replace(/\.$/, '');
    if (parts[1].length) res.ingredients = t.splice(0, ing.length);
    if (parts[2].length) res.steps = t;
  } catch (e) { console.warn(e.message); res.foreign = true; }
  return res;
}

// Lee el texto de una publicación y devuelve la receta en castellano y sin repetir.
export async function readRecipe(raw) {
  const base = relines(clean(raw)).split('\n').filter(l => /\p{L}/u.test(l));
  const lines = base.map(oneLanguage);
  const { es, other } = splitLanguages(lines);
  if (!other.length) return { ...parseRecipeText(lines.some((l, i) => l !== base[i]) ? lines.join('\n') : raw), foreign: false };

  const mine = parseRecipeText(es.join('\n'));
  const noIng = mine.ingredients.length < 2 || es.length < other.length * 0.25;
  const noSteps = !mine.steps.length && other.some(l => headOf(l) === 'Elaboración' || l.trim().length > 60);
  if (!noIng && !noSteps) return { ...mine, foreign: false };

  // Solo se traduce la receta, no la charla de antes ni la publicidad.
  const start = other.findIndex(l => headOf(l) === 'Ingredientes');
  const useful = other.filter((l, i) => (i === 0 || i >= start) && !(PROMO.test(l) && !headOf(l)));
  const heads = [], body = [];
  for (const l of useful) {
    const h = headOf(l);
    if (!h) { body.push(l.trim()); continue; }
    heads.push([body.length, h]);
    const rest = l.includes(':') ? l.slice(l.indexOf(':') + 1).trim() : '';
    if (rest) body.push(rest);
  }
  const join = a => { const o = [...a]; for (const [i, h] of [...heads].reverse()) o.splice(i, 0, `${h}:`); return o.join('\n'); };
  let read, foreign = false;
  try { read = parseRecipeText(join(await translateLines(body, mostly(body)))); }
  catch (e) { console.warn(e.message); read = parseRecipeText(join(body)); foreign = true; }
  const useIng = noIng && read.ingredients.length > 0, useSteps = (noSteps || noIng) && read.steps.length > 0;
  return {
    title: (es.length && mine.title) || read.title,
    ingredients: useIng ? read.ingredients : mine.ingredients,
    steps: useSteps ? read.steps : mine.steps,
    foreign: foreign && (useIng || useSteps),
  };
}
