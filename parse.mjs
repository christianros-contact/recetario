// Convierte el texto libre de una publicación en { title, ingredients, steps }.
// Cada ingrediente/paso es una línea; las que acaban en ":" son subtítulos ("Para la base:").

const W = '[a-záéíóúüñ]';
const UNIT = '(?:kg|kilos?|gr?s?|gramos?|ml|mililitros?|cl|dl|l|litros?|cdas?|cditas?|cdtas?|c\\/s|c\\/p|cucharad(?:it)?as?(?: soperas?)?|cucharitas?|tazas?|vasos?|pizcas?|pu[ñn]ados?|dientes?|latas?|botes?|sobres?|hojas?|ramas?|ramitas?|rebanadas?|lonchas?|chorr(?:it)?os?|unidades|uds?|onzas?|libras?|barritas?|oz|lbs?|cups?|tbsp|tsp)';
const NUM = '(?:\\d+(?:[.,]\\d+)?(?:\\s?[-/]\\s?\\d+(?:[.,]\\d+)?)?\\s?[½¼¾⅓⅔]?|[½¼¾⅓⅔])';
const WORDNUM = '(?:una?|medi[oa]|dos|tres|cuatro|media docena de)';
const QTY = new RegExp(`^(?:${NUM}\\s?(?:${UNIT}\\b\\.?|(?=${W}|\\())|${WORDNUM}\\s+${UNIT}\\b)`, 'i');
const TEMP_OR_TIME = /^\d+(?:\s?[-/a]\s?\d+)?\s?(?:º|°|grados|min|minutos?|horas?|h\b|seg|personas|raciones|porciones|cm\b|likes?|comments?)/i;

const STEMS = 'precalent|precalient|calent|calient|mezcl|bat|añad|agreg|ech|cort|cocin|cocem|coc|cuec|horne|tritur|derret|derrit|coloc|viert|vert|incorpor|dej|pel|pic|lav|sofr[ií]|sofre|freí|fre|frí|fri|amas|engras|cubr|reserv|sirv|serv|decor|retir|met|llev|remov|remuev|escurr|hidrat|mont|muel|aplast|tamiz|ralla|rall|espolvore|unt|rellen|enroll|envuelv|envolv|estir|form|dor|salte|as|hierv|herv|integr|disolv|disuelv|repart|refriger|congel|enfr|enfrí|enfri|tap|destap|salpiment|adob|marin|machac|exprim|desmold|gir|volte|dividi|divid|separ|sac|introduc|introduzc|transfier|transfer|combin|licu|proces|us|utiliz|comenz|comienz|empez|empiez|prepar|hac|termin|baj|sub|apag|enciend|presion|alis|bañ|pint|guard|esper|dispon|pas|sell|rehog|poch|filtr|cuel|col|abr|cierr|quit|corrig|rectific|acompañ|emplat|vuelc|deposit|conserv|rem|chaf|desmig|compact|fundi|fund';
const ENDS = 'a|e|ar|er|ir|r|amos|emos|imos|en|an|as|es|ad|ed|id|o|é|í|ando|iendo|alo|ala|alos|alas|elo|ela|elos|elas|arlo|arla|arlos|arlas|erlo|erla|erlos|erlas|irlo|irla|irlos|irlas|amoslo|ue|uen|uemos|ué|que|quen|quemos|quelo|quela';
const VERB = new RegExp(`^(?:(?:primero|luego|después|despues|a continuación|por último|por otro lado|mientras(?: tanto)?|una vez|cuando|ahora|finalmente|también|y|se|lo|la|los|las),?\\s+)*(?:(?:${STEMS})(?:${ENDS})|pon(?:er|emos|lo|la|los|las|ga|gan)?|haz|haga|hacer|hacemos|sal(?:tear|tea)|tuesta|tostar|tostamos|deja(?:mos)?|dejar|cuela|mezcle|preheat|mix|add|bake|cook|stir|combine|pour|whisk|place|heat|cut|chop|serve|let|put|melt|fold|remove)(?=$|[^a-záéíóúüñ])`, 'i');
const LOOSE_STEP = /^(?:(?:al )?horno\b.*\d|horneado\b|hornear?\b|nevera\b.*\d|(?:en|para) (?:un|una|el|la|otro|otra|los|las) .{12,}|una vez|cuando|mientras|por último|si ves|con (?:un|una|la|el|ayuda) )/i;
export const PROMO = /(\blikes?\b|comenta\b|comparte|compártel|etiqueta a|s[ií]gueme|s[ií]guenos|suscr[ií]b|mi perfil|mi libro|\benlace\b|\blink\b|m[aá]ndame|escr[ií]beme|privado|si tienes alguna duda|m[aá]s recetas|gu[aá]rda(?:te|la|lo|tela)|guarda (?:para|este|esta|la receta|el v[ií]deo)|a[ñn]o?\s?receta(s)? en|canal de|whats?app|instagram|tiktok|youtube|https?:|www\.|c[oó]digo|descuento|te dejo (?:a continuación|la receta|aqu[ií])|qu[eé] te parece|follow|subscribe)/i;

const ING_WORD = '(?:lista de )?(?:los )?(?:ingredientes?|ingredients?|necesitas|necesitamos|necesitar[aá]s|vas a necesitar)(?: necesarios)?';
const STEP_WORD = '(?:modo de )?(?:elaboraci[oó]n|preparaci[oó]n|procedimiento|instrucciones|instructions|directions|method|pasos(?: a seguir)?|paso a paso|c[oó]mo (?:se hace|hacerl[oa]s?|prepararl[oa]s?)|modo de hacerlo|receta paso a paso)';
const ING_HEAD = new RegExp(`^(?:.{0,40}\\b)?${ING_WORD}\\b([^:\\d]{0,45}(?:\\d+\\s?(?:cm|personas|raciones|porciones|uds?|unidades)?[^:\\d]{0,20})?)(?::|$)\\s*`, 'i');
const STEP_HEAD = new RegExp(`^${STEP_WORD}\\b([^:.]{0,40})(?::|\\.|$)\\s*`, 'i');
const SUB_WORDS = 'base|relleno|masa|cobertura|glaseado|salsa|decoraci[oó]n|topping|crema|mousse|bizcocho|almíbar|almibar|marinada|aliño|vinagreta|sofrito|frosting|ganache|crumble|rebozado|guarnici[oó]n|opcional';
const SUB_HEAD = new RegExp(`^(?:(?:para|relleno|rellenos|opcional)\\b[^:.]{0,45}|(?:${SUB_WORDS})s?(?: [^:.]{0,30})?):$`, 'i');

const LONE_HEAD = new RegExp(`^(?:para (?:el|la|los|las) ${W}+|rellenos?|tarta|base|masa|cobertura|glaseado|salsa|decoraci[oó]n|topping|marinada|aliño)$`, 'i');

const KEYCAPS = { '❶': 1, '❷': 2, '❸': 3, '❹': 4, '❺': 5, '❻': 6, '❼': 7, '❽': 8, '❾': 9, '①': 1, '②': 2, '③': 3, '④': 4, '⑤': 5, '⑥': 6, '⑦': 7, '⑧': 8, '⑨': 9 };
const BULLET_EMOJI = /(?:[🔸🔹🔶🔷🔺🔻▪▫◾◽◼◻⬛⬜🟠🟡🟢🔵🟣🔴⚪⚫🟤✅☑✔➡👉📌📍♦♥★⭐✨•●○◦‣∙·►▶✳]|\p{Emoji_Presentation}(?=\s?\d))\uFE0F?\p{Emoji_Modifier}?/gu;

export function clean(raw) {
  return String(raw ?? '')
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B\u200E\u200F\u2060\uFEFF]/g, '')
    .replace(/[\u00A0\u2000-\u200A\u202F\u3000]/g, ' ')
    .replace(/🔟/gu, '\n10. ')
    .replace(/([0-9])\uFE0F?\u20E3/g, '\n$1. ')
    .replace(/[❶-❾①-⑨]/g, c => `\n${KEYCAPS[c]}. `)
    .replace(/#[\p{L}\p{N}_]+/gu, ' ')
    .replace(BULLET_EMOJI, '\n- ')
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\uFE0F\u200D]/gu, ' ')
    .replace(/#/g, ' ')
    .replace(/ +/g, m => (m.length > 1 ? '  ' : ' '));
}

// TikTok y otras redes devuelven a veces todo en un solo párrafo: se reconstruyen las líneas.
export function relines(text) {
  const nl = '\n';
  let t = text.replace(new RegExp(`(${NUM}\\s?${UNIT})\\.?\\s+De\\b`, 'g'), '$1 de').replace(new RegExp(`(${NUM}\\s?${UNIT})\\.\\s+de\\b`, 'gi'), '$1 de');
  const heads = new RegExp(`(^|[\\s.!)])(${ING_WORD}[^:.\\n\\d]{0,40}(?:\\d+\\s?cm)?:|(?<!\\b(?:la|esta|tu|cada|de)\\s)${STEP_WORD}[^:.\\n]{0,25}:)`, 'gi');
  t = t.replace(heads, (_, a, b) => `${a}${nl}${b}${nl}`);
  t = t.replace(/(^|\s)(?<!\b(?:LA|TU|ESTA|CADA|DE|LOS)\s)(INGREDIENTES|ELABORACIÓN|ELABORACION|PREPARACIÓN|PREPARACION|PASOS)(?=\s)(?!\s*:)/g, `$1${nl}$2:${nl}`);
  t = t.replace(/(^|\s{2,})(Ingredientes|Elaboración|Preparación)(?=\s{1,})(?!\s*:)/g, `$1${nl}$2:${nl}`);
  t = t.replace(new RegExp(`(^|[\\s.])(Para (?:el|la|los|las) (?:${W}+ ?){1,3}|(?:${SUB_WORDS})):`, 'gi'), `$1${nl}$2:${nl}`);
  return t;
}

function splitDense(line) {
  // "500 gr de queso 200 gr de requesón 4 huevos" -> una línea por cantidad
  const re = new RegExp(`(?<=[${'a-záéíóúüñA-Z'}.,;)%])\\s+(?=(?:${NUM}\\s?(?:${UNIT}\\b|${W}{3,})|${WORDNUM}\\s+${UNIT}\\b|(?:sal|aceite|pimienta)\\b(?!\\s+(?:y|gorda|fina|de))))`, 'gi');
  if (!QTY.test(tidy(line)) && line.length < 60) return [line];
  const parts = line.split(re);
  const out = [];
  for (const p of parts) {
    const prev = out[out.length - 1];
    if (prev && (/\b(?:de|del|y|o|u|con|sin|a|en|para|entre|unos|unas|x|aprox|tipo|menos|más|mas|cada)\.?$/i.test(prev) || TEMP_OR_TIME.test(p) || (prev.match(/\(/g) || []).length > (prev.match(/\)/g) || []).length)) {
      out[out.length - 1] = `${prev} ${p}`;
    } else out.push(p);
  }
  return out;
}

const tidy = s => s.replace(/\s+/g, ' ').replace(/^[\s\-–—•*·>.,;:|]+/, '').replace(/[\s\-–—*|,;]+$/, '').trim();
const unnumber = s => s.replace(/^\s*(?:paso\s*)?\d{1,2}\s?(?:[.):]|[.]?-|º)\s*(?=\D)/i, '');
const isNumbered = s => /^\s*(?:paso\s*)?\d{1,2}\s?(?:[.):]|\.?-)\s*\D/i.test(s) && !/^\s*\d+[.,]\d/.test(s);
const cap = s => s.replace(/^([¡¿"“]?)(\p{L})/u, (_, a, b) => a + b.toUpperCase());

function unshout(s) {
  const up = (s.match(/\p{Lu}/gu) || []).length, low = (s.match(/\p{Ll}/gu) || []).length;
  return up > 5 && up > low * 3 ? s.toLowerCase() : s;
}

function ingredient(s) {
  return cap(unshout(tidy(s).replace(/\.$/, '')));
}

function sentences(s) {
  return s.split(/(?<=[a-záéíóúñüA-ZÁÉÍÓÚÑ)°º!\d]{2}[.!])(?<!\b(?:aprox|min|gr|cms|cm|ml)\.)\s+(?=[¡¿A-ZÁÉÍÓÚÑ])/u)
    .flatMap(x => x.split(/(?<=\S)\s{2,}(?=[A-ZÁÉÍÓÚÑ])/u))
    .filter(Boolean);
}

export function parseRecipeText(raw) {
  let text = relines(clean(raw));
  // pasos numerados en línea: "... gelatina.  2. Para el relleno ..."
  text = text.replace(/(\S)[ \t]+(?=\d{1,2}(?:\.-?|\)|-)\s?[A-ZÁÉÍÓÚÑ])/g, '$1\n');

  const lines = [];
  for (const l of text.split('\n')) {
    if (tidy(l)) lines.push(l.trim());
  }

  const ingredients = [], steps = [], intro = [];
  const hasIngHead = lines.some(l => ING_HEAD.test(tidy(l)));
  let state = 'intro';

  const pushStep = s => {
    for (const p of sentences(unnumber(s))) {
      const x = cap(unshout(tidy(p)));
      if (x.length < 4 || (PROMO.test(x) && !VERB.test(x)) || /^¿.*\?$/.test(x)) continue;
      if (/^(?:guard|escr[ií]b)/i.test(x) && PROMO.test(x)) continue;
      if (/^(?:cr[eé]ditos?|receta de)\b/i.test(x) || /^(?:@[\w.]+\s*)+$/.test(x)) continue;
      steps.push(x);
    }
  };

  const pushIngredientLine = l => {
    for (const piece of splitDense(l)) {
      // un ingrediente seguido de una instrucción en la misma línea
      const sub = piece.split(/(?<=[a-záéíóúñ)]{2}[.!])\s+(?=[A-ZÁÉÍÓÚÑ])|\s{2,}(?=[A-ZÁÉÍÓÚÑ])/u)
        .reduce((a, b) => { if (a.length && !QTY.test(tidy(b)) && !VERB.test(tidy(b)) && !/[.!]$/.test(a[a.length - 1])) a[a.length - 1] += ' ' + b; else a.push(b); return a; }, []);
      for (const s of sub) {
        const x = tidy(s);
        if (!/\p{L}{2}/u.test(x) || /^(?:\d+\s+)?molde\b/i.test(x)) continue;
        if (state === 'steps') { pushStep(x); continue; }
        if (!QTY.test(x) && (VERB.test(x) || LOOSE_STEP.test(x))) { state = 'steps'; pushStep(x); continue; }
        if (PROMO.test(x)) continue;
        if (TEMP_OR_TIME.test(x)) { if (x.length > 18) steps.push(cap(x)); continue; }
        if (LONE_HEAD.test(x)) { ingredients.push(`${cap(unshout(x))}:`); continue; }
        if (QTY.test(x) ? x.length < 160 : x.length < 70) ingredients.push(ingredient(x));
        else if (x.length >= 70) { state = 'steps'; pushStep(x); }
      }
    }
  };

  for (const [i, line] of lines.entries()) {
    const l = tidy(line);
    const st = l.match(STEP_HEAD);
    if (st && (l.includes(':') || l.length < 45)) {
      state = 'steps';
      const rest = l.slice(st[0].length);
      if (rest) pushStep(rest);
      continue;
    }
    const ig = l.match(ING_HEAD);
    if (ig && (l.includes(':') || l.length < 60) && !(state === 'steps' && !l.includes(':'))) {
      const lead = l.slice(0, l.toLowerCase().search(new RegExp(ING_WORD, 'i')));
      if (state === 'intro' && tidy(lead).length > 8) intro.push(tidy(lead));
      state = 'ing';
      const rest = l.slice(ig[0].length);
      if (rest) pushIngredientLine(rest);
      continue;
    }
    if (SUB_HEAD.test(l) && state === 'intro' && QTY.test(tidy(lines[i + 1] ?? ''))) state = 'ing';
    if (SUB_HEAD.test(l) && state !== 'intro') {
      if (/\b(?:molde|personas|raciones|porciones)\b/i.test(l)) continue;
      (state === 'ing' ? ingredients : steps).push(cap(l.length > 6 && l === l.toUpperCase() ? l.toLowerCase() : l));
      continue;
    }
    if (state === 'intro') {
      const numberedStep = !hasIngHead && !PROMO.test(l) && isNumbered(line) && VERB.test(unnumber(l));
      if (numberedStep) { state = 'steps'; pushStep(l); }
      else if (!hasIngHead && QTY.test(l) && !TEMP_OR_TIME.test(l) && !isNumbered(line)) { state = 'ing'; pushIngredientLine(l); }
      else intro.push(line);
      continue;
    }
    if (state === 'ing') {
      if (isNumbered(line) && !QTY.test(unnumber(l)) && (VERB.test(unnumber(l)) || l.length > 60)) { state = 'steps'; pushStep(l); }
      else pushIngredientLine(isNumbered(line) ? unnumber(l) : line);
      continue;
    }
    pushStep(line);
  }

  return {
    title: guessTitle(intro, raw),
    ingredients: dropEmptyHeads(ingredients),
    // sin ingredientes ni apartado de preparación, lo que queda es charla, no pasos
    steps: ingredients.length || lines.some(l => STEP_HEAD.test(tidy(l))) ? dropEmptyHeads(steps) : [],
  };
}

function dropEmptyHeads(a) {
  return a.filter((x, i) => !(x.endsWith(':') && (i === a.length - 1 || a[i + 1].endsWith(':'))));
}

const DISH = 'tartas?|tartitas?|bizcochos?|tortillas?|tortitas?|tortas?|galletas?|cookies|brownies?|budin(?:es)?|budín|pudin|flan|natillas|arroz|pasta|macarrones|espaguetis|lasaña|canelones|pollo|ternera|cerdo|lomo|albóndigas|hamburguesas?|ensaladas?|ensaladilla|sopa|crema de|puré|gazpacho|salmorejo|croquetas?|empanad(?:a|as|illas)|pizza|pan|bollos?|magdalenas|muffins|cupcakes|helado|mousse|cheesecake|crepes?|gofres|pancakes|salmón|merluza|bacalao|atún|gambas|guiso|estofado|lentejas|garbanzos|curry|risotto|quiche|pastel|coulant|tiramis[uú]|donuts|churros|torrijas|roscón|wok|noodles|tacos|burritos|fajitas|nachos|hummus|guacamole|patatas|verduras|berenjenas|calabacín|huevos';

export function cleanTitle(s) {
  let t = clean(s).replace(/\n/g, ' ').replace(/@[\w.]+/g, ' ').replace(/\s+/g, ' ');
  t = t.replace(/\s*[-|–]\s*YouTube$/i, '');
  t = t.replace(/^\W*(?:la )?(?:receta|video ?receta)s?(?: (?:de|del|para))?:?\s+(?=\S)/i, '');
  t = t.replace(/^\W*(?:c[oó]mo (?:se )?(?:hacer?|prepar[ae]r?)|as[ií] se (?:hace|prepara))\s+(?:(?:una?|el|la|los|las)\s+)?(?=\S{3})/i, '').replace(/[,:|\-–]?\s*(?:receta\s+)?paso a paso\W*$/i, '');
  t = tidy(t).replace(/^[^¡]*!$/, x => x.slice(0, -1)).replace(/^[¡"“'(]+(?=[^!"”')]*$)/, '').replace(/[.:]+$/, '').trim();
  const letters = t.replace(/[^\p{L}]/gu, '');
  if (letters.length > 5 && letters === letters.toUpperCase()) t = t.toLowerCase();
  else t = t.replace(/(?<!\p{L})(?:\p{Lu}{4,}|Y)(?!\p{L})/gu, x => x.toLowerCase());
  return cap(t);
}

function guessTitle(intro, raw) {
  const cand = intro.flatMap(l => l.split(/(?<=[^\d][.!?:])\s+|\s{2,}|\n|\s\(/)).map(cleanTitle)
    .filter(x => x.length > 3 && /\p{L}{3}/u.test(x));
  const dish = new RegExp(`(?:^|[^a-záéíóúñ])(?:${DISH})(?![a-záéíóúñ])`, 'i');
  const good = x => x.length <= 80 && !PROMO.test(x) && !/^¿/.test(x);
  const best = cand.find(x => good(x) && dish.test(x)) || null;
  if (best && best.length <= 60 && best.search(dish) < 20) return best;
  // nombre del plato dentro de una frase larga
  const m = clean(raw).replace(/\s+/g, ' ').match(new RegExp(`(?:^|[^a-záéíóúñ])((?:${DISH})(?: (?:de|del|con|al|a la|sin|y|en) (?:(?:la|el|los|las) )?${W}+){1,3})`, 'i'));
  if (m) return cleanTitle(m[1]);
  return best || cand.find(good) || (cand[0] ? cand[0].slice(0, 70) : '');
}

// Minutos que aparecen en un texto: "1 hora y media", "25-30 minutos", "toda la noche"...
function minutesIn(t) {
  let sum = 0;
  const rest = t.replace(/(\d+(?:[.,]\d+)?)(?:\s?(?:-|–|a|o|y)\s?(\d+))?\s?(horas?|hs?|minutos?|mins?)(?![\p{L}\d])(\s+y\s+media)?/giu, (_, a, b, u, half) => {
    sum += parseFloat((b || a).replace(',', '.')) * (/^h/i.test(u) ? 60 : 1) + (half ? 30 : 0);
    return ' ';
  });
  for (const [re, m] of [[/(?<!\p{L})media hora/giu, 30], [/(?<!\p{L})una hora(?: y media)?/giu, 60], [/toda la noche|de un d[ií]a para otro/giu, 480]]) sum += (rest.match(re) || []).length * m;
  return sum;
}

// Devuelve el tiempo total escrito en el texto o, si no está, uno aproximado a partir de los pasos.
export function guessMinutes(steps, text = '') {
  const m = clean(text).match(/(?:tiempo(?: total| de (?:elaboraci[oó]n|preparaci[oó]n))?\s*:?|list[oa]s? en|en (?:solo|s[oó]lo|tan solo|menos de|apenas))\s*((?:unos |aprox\.? )?\d+[^\n.]{0,30})/i);
  const said = m ? minutesIn(m[1]) : 0;
  if (said) return Math.round(said);
  const cooking = steps.reduce((n, x) => n + minutesIn(x), 0);
  return cooking ? Math.ceil((cooking + 10) / 5) * 5 : null; // +10 por preparar los ingredientes
}
