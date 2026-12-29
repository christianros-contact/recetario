const $app = document.getElementById('app'), $dlg = document.getElementById('dlg'), $toast = document.getElementById('toast');
let db = { folders: [], recipes: [], lists: [] };
const ui = { folder: 'all', q: '', url: '', busy: false, msg: '', editing: false, what: 'all', max: 30 };

/* ---------- utilidades ---------- */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && !['list', 'form'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter(x => x != null && x !== false));
  return el;
}
const cloud = window.recetario; // solo existe en la versión web
async function api(method, path, body) {
  if (cloud) return cloud.api(method, path, body);
  let r;
  try { r = await fetch(`/api/${path}`, { method, headers: { 'content-type': 'application/json' }, body: method === 'GET' ? undefined : JSON.stringify(body || {}) }); }
  catch { throw new Error('La app está apagada. Ábrela otra vez con "Abrir El recetario".'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Algo ha fallado. Vuelve a intentarlo.');
  return j;
}
let toastTimer;
function toast(t) { $toast.textContent = t; $toast.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $toast.classList.remove('on'), 3200); }
const run = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message); } };
const put = (key, item) => { const i = db[key].findIndex(x => x.id === item.id); if (i < 0) db[key].unshift(item); else db[key][i] = item; };
const folderName = id => db.folders.find(f => f.id === id)?.name;
const foldersOf = r => db.folders.filter(f => r.folderIds.includes(f.id)); // una receta puede estar en varias
const folderNames = r => foldersOf(r).map(f => f.name).join(', ');
const norm = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const isHead = t => t.endsWith(':');
const count = (items, one, many) => { const n = items.filter(t => !isHead(t)).length; return n ? plural(n, one, many) : `Sin ${many}`; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const ICONS = { link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1', pencil: 'M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4', heart: 'M12 20S4 15.2 4 9.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.2C20 15.2 12 20 12 20Z', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2', arrow: 'M7 17 17 7M8 7h9v9', back: 'M19 12H5m6-6-6 6 6 6', close: 'M6 6l12 12M18 6 6 18', plus: 'M12 5v14M5 12h14', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4 4', bag: 'M6 8h12l1 12H5L6 8Zm3 0a3 3 0 0 1 6 0', list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', pot: 'M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-6ZM2 10h20M9 6V4m6 2V4', folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z', play: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-2 6 5 3-5 3V9Z' };
function icon(name) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'i'); svg.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', ICONS[name]); svg.append(p);
  return svg;
}
// Dibujo de cada ingrediente: gana la primera palabra reconocida de la línea.
const FOOD = [['huevos?|yemas?|claras?', '🥚'], ['harinas?|maicena|levadura|avena|trigo', '🌾'], ['leche|nata|yogurt?|crema', '🥛'], ['quesos?|mascarpone|requeson|parmesano|mozzarella|grana', '🧀'], ['mantequilla|margarina|manteca', '🧈'], ['galletas?', '🍪'], ['azucar|edulcorante|caramelo', '🍬'], ['miel', '🍯'], ['chocolate|cacao', '🍫'], ['sal', '🧂'], ['pimienta|pimenton|oregano|comino|canela|curry|especias?|condimentos?', '🧂'], ['aceites?|aceitunas?|olivas?', '🫒'], ['patatas?|papas?', '🥔'], ['cebollas?|cebolletas?|puerros?', '🧅'], ['ajos?', '🧄'], ['tomates?', '🍅'], ['zanahorias?', '🥕'], ['pimientos?', '🫑'], ['calabacin(?:es)?|pepinos?', '🥒'], ['berenjenas?', '🍆'], ['brocoli|coliflor', '🥦'], ['lechuga|espinacas?|ensalada|rucula|acelgas?|col', '🥬'], ['perejil|cilantro|albahaca|laurel|romero|tomillo|menta|hierbabuena', '🌿'], ['aguacates?', '🥑'], ['maiz', '🌽'], ['setas?|champinon(?:es)?', '🍄'], ['calabaza', '🎃'], ['guindillas?|chiles?|cayena|jalapenos?', '🌶️'], ['limon(?:es)?|lima', '🍋'], ['naranjas?', '🍊'], ['platanos?|bananas?', '🍌'], ['manzanas?', '🍎'], ['fresas?|frutos rojos|frambuesas?|frutas?', '🍓'], ['arandanos?', '🫐'], ['duraznos?|melocoton(?:es)?', '🍑'], ['pinas?', '🍍'], ['coco', '🥥'], ['nuez|nueces|almendras?|avellanas?|frutos secos|cacahuetes?|pistachos?', '🥜'], ['pollo|pavo', '🍗'], ['ternera|carne|cerdo|lomo|solomillo', '🥩'], ['bacon|beicon|jamon|panceta|chorizo', '🥓'], ['salmon|merluza|bacalao|atun|pescado', '🐟'], ['gambas?|langostinos?', '🦐'], ['arroz', '🍚'], ['pasta|espaguetis?|macarrones|fideos|noodles', '🍝'], ['pan|tostadas?', '🍞'], ['garbanzos?|lentejas?|alubias|judias|frijoles', '🫘'], ['agua', '💧'], ['vino|vinagre', '🍷'], ['cafe', '☕'], ['vainilla', '🌼']].map(([w, e]) => [new RegExp('(?:^|[^a-z])(?:' + w + ')(?![a-z])'), e]);
function emoji(text) {
  const t = norm(text); let best = '🥣', at = Infinity;
  for (const [re, e] of FOOD) { const i = t.search(re); if (i >= 0 && i < at) { at = i; best = e; } }
  return h('span', { className: 'emo', 'aria-hidden': 'true' }, best);
}
// Señal para las recetas de las que solo se tiene el enlace, sin ingredientes.
const onlyLink = r => !r.ingredients.some(t => !isHead(t));
const linkTag = r => onlyLink(r) && h('span', { className: 'only-link' }, icon('link'), 'Solo link');
const goShopping = run(async r => { put('lists', (await api('POST', 'lists', { recipeId: r.id })).list); location.hash = `#/compra/${r.id}`; });
const duration = m => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
const timeText = r => (r.minutes ? `${r.timeBy === 'aprox' ? 'Aprox. ' : ''}${duration(r.minutes)}` : '');
const pill = (id, label, on, onclick, n) => h('button', { type: 'button', className: 'folder', id, 'aria-pressed': String(on), onclick }, label, n != null && h('small', {}, String(n)));
const favButton = (r, className) => h('button', { className: `fav ${className}`, id: `fav-${r.id}`, 'aria-pressed': String(!!r.fav), title: r.fav ? 'Quitar de favoritas' : 'Añadir a favoritas', 'aria-label': `Favorita: ${r.title}`, onclick: run(() => patchRecipe(r, { fav: !r.fav })) }, h('span', {}, icon('heart')));
const pic = r => (r?.image ? h('img', { className: 'pic', src: cloud ? cloud.image(r) : `/img/${r.image}`, alt: '', loading: 'lazy' }) : h('div', { className: 'pic none' }));

function ask({ title, text, input, value = '', ok, danger, type = 'text' }) {
  $dlg.className = '';
  return new Promise(resolve => {
    const field = input && h('input', { type, value, maxLength: 40, min: type === 'number' ? '1' : null, required: true });
    let out = null;
    $dlg.replaceChildren(h('form', { onsubmit: e => { e.preventDefault(); out = input ? field.value.trim() : true; $dlg.close(); } },
      h('h2', {}, title), text && h('p', {}, text), input && h('label', {}, input, field),
      h('div', { className: 'actions' },
        h('button', { type: 'button', className: 'btn', onclick: () => $dlg.close() }, 'Cancelar'),
        h('button', { className: `btn ${danger ? 'danger' : 'main'}`, style: 'font-size:1rem;min-height:46px' }, ok))));
    $dlg.onclose = () => resolve(out);
    $dlg.showModal();
    field?.select();
  });
}
async function newFolder() {
  const name = await ask({ title: 'Nueva carpeta', input: 'Nombre', ok: 'Crear carpeta' });
  if (!name) return null;
  const { folder } = await api('POST', 'folders', { name });
  db.folders.push(folder);
  return folder;
}
// Ventana para escribir las carpetas propias: siempre hay una línea vacía al final para añadir otra.
function editFolders() {
  const gone = [], list = h('ul', { className: 'names' }), msg = h('p', { className: 'login-msg err', role: 'alert' });
  const inputs = () => [...list.querySelectorAll('input')];
  const row = f => {
    const input = h('input', { value: f?.name || '', maxLength: 40, placeholder: 'Nueva carpeta', 'aria-label': f ? `Nombre de la carpeta ${f.name}` : 'Nueva carpeta', enterkeyhint: 'next',
      oninput: () => { msg.textContent = ''; if (input.value.trim() && inputs().at(-1) === input) list.append(row()); },
      onkeydown: e => { if (e.key !== 'Enter' || !input.value.trim()) return; e.preventDefault(); inputs()[inputs().indexOf(input) + 1]?.focus(); } });
    const li = h('li', {}, input, h('button', { type: 'button', className: 'link danger', 'aria-label': f ? `Borrar la carpeta ${f.name}` : 'Quitar esta línea', onclick: () => {
      if (!f && inputs().at(-1) === input) { input.value = ''; input.focus(); return; }
      if (f) gone.push(f.id);
      li.remove(); inputs().at(-1).focus();
    } }, 'Borrar'));
    li.folder = f;
    return li;
  };
  list.append(...db.folders.map(row), row());
  $dlg.className = 'manage'; $dlg.onclose = null;
  $dlg.replaceChildren(h('form', { onsubmit: async e => {
    e.preventDefault();
    try {
      const { folders } = await api('POST', 'organize', { items: [...list.children].map(li => ({ id: li.folder?.id, name: li.querySelector('input').value })), remove: gone });
      db.folders = folders;
      if (gone.includes(ui.folder)) ui.folder = 'all';
      $dlg.close(); render(); toast('Carpetas guardadas');
    } catch (err) { msg.textContent = err.message; }
  } },
  h('h2', {}, db.folders.length ? 'Editar carpetas' : 'Crea tus carpetas'),
  h('p', {}, db.folders.length ? 'Toca un nombre para cambiarlo. Si borras una carpeta, sus recetas no se pierden.' : 'Escribe las que tú quieras. Por ejemplo: Carnes, Pescados o Para el domingo. Podrás cambiarlas cuando quieras.'),
  list, msg,
  h('div', { className: 'actions' }, h('button', { type: 'button', className: 'btn', onclick: () => $dlg.close() }, db.folders.length ? 'Cancelar' : 'Ahora no'), h('button', { className: 'btn main' }, 'Guardar carpetas'))));
  $dlg.showModal();
  if (!db.folders.length) inputs()[0].focus();
}
/* ---------- inicio ---------- */
function home() {
  const msg = h('p', { className: `msg ${ui.busy ? 'busy' : 'err'}`, role: 'status', hidden: !ui.busy && !ui.msg }, ui.busy ? 'Leyendo la receta. Tarda unos segundos…' : ui.msg);
  const url = h('input', { value: ui.url, placeholder: 'https://…', autocomplete: 'off', oninput: () => { ui.url = url.value; } });
  const target = db.folders.find(f => f.id === ui.folder);
  const save = h('section', { className: 'hero' }, h('div', { className: 'save' },
    h('h1', {}, h('em', {}, 'Tus recetas'), ' siempre a mano.'),
    h('p', {}, 'Pega el enlace de Instagram, TikTok, YouTube, Facebook, Pinterest o una web. La foto, los ingredientes y los pasos se guardan solos. Si no los encuentro, te guardo el enlace.'),
    h('form', { onsubmit: e => { e.preventDefault(); addRecipe(); } },
      h('label', {}, 'Enlace de la receta', url),
      h('button', { className: 'btn main', disabled: ui.busy }, ui.busy ? 'Guardando…' : ['Guardar', icon('arrow')])),
    h('p', { className: 'where', hidden: ui.busy || !!ui.msg }, target ? ['Se guardará en ', h('b', {}, target.name), '. Después puedes añadirla a más carpetas.'] : db.folders.length ? 'Toca una carpeta de abajo si quieres guardarla ahí.' : 'Crea abajo tus carpetas para ordenarlas a tu manera.'),
    msg), cookPanel());

  const inFolder = id => db.recipes.filter(r => inPlace(r, id)).length;
  const chip = (id, name, n) => pill(`dir-${id}`, name, ui.folder === id, () => { ui.folder = id; render(); }, n);
  const loose = inFolder(null);
  const results = h('div');
  const search = h('input', { type: 'search', placeholder: 'Nombre o ingrediente', 'aria-label': 'Buscar recetas', value: ui.q, oninput: () => { ui.q = search.value; results.replaceChildren(...cards()); } });
  results.append(...cards());
  return [save,
    h('section', { className: 'bar' },
      h('div', { className: 'bar-head' }, h('div', { className: 'bar-title' }, h('h2', {}, 'Carpetas'), h('button', { className: 'btn edit-dirs', id: 'edit-folders', onclick: editFolders }, icon('pencil'), db.folders.length ? 'Editar o borrar' : 'Crear mis carpetas')), db.recipes.length > 0 && h('div', { className: 'search' }, search, icon('search'))),
      h('div', { className: 'folders', role: 'group', 'aria-label': 'Carpetas' },
        chip('all', 'Todas', db.recipes.length), chip('fav', '♥ Favoritas', db.recipes.filter(r => r.fav).length), db.folders.map(f => chip(f.id, f.name, inFolder(f.id))),
        db.folders.length > 0 && loose > 0 && chip(null, 'Sin carpeta', loose),
        h('button', { className: 'folder new', onclick: run(async () => { const f = await newFolder(); if (f) { ui.folder = f.id; render(); } }) }, '+ Nueva carpeta'))),
    results, cloud?.account()];
}

/* ---------- qué cocino hoy ---------- */
const TIMES = [[15, '15 min'], [30, '30 min'], [60, '1 hora'], [120, '2 horas'], [Infinity, 'Sin prisa']];
const inPlace = (r, where) => where === 'all' || (where === 'fav' ? r.fav : where ? r.folderIds.includes(where) : !foldersOf(r).length);

function cookPanel() {
  if (!['all', 'fav'].includes(ui.what) && !db.folders.some(f => f.id === ui.what)) ui.what = 'all';
  const last = db.recipes.find(r => r.image);
  const what = (id, name) => pill(`what-${id}`, name, ui.what === id, () => { ui.what = id; render(); });
  return h('section', { className: 'cook' },
    h('div', { className: 'plate', 'aria-hidden': 'true' }, last ? pic(last) : '🍳'),
    h('h2', {}, 'Qué cocino hoy'),
    h('h3', {}, '¿Qué quieres preparar?'),
    h('div', { className: 'folders', role: 'group', 'aria-label': 'Qué quieres preparar' }, what('all', 'Lo que sea'), db.folders.map(f => what(f.id, f.name)), what('fav', '♥ Favoritas')),
    h('h3', {}, '¿Cuánto tiempo tienes?'),
    h('div', { className: 'folders', role: 'group', 'aria-label': 'Cuánto tiempo tienes' }, TIMES.map(([m, t]) => pill(`max-${m}`, t, ui.max === m, () => { ui.max = m; render(); }))),
    h('button', { className: 'btn sun', onclick: cookNow }, 'A cocinar', icon('pot')));
}

let lastPick = null;
function cookNow() {
  const pool = db.recipes.filter(r => inPlace(r, ui.what));
  const place = ui.what === 'all' ? '' : ui.what === 'fav' ? ' en Favoritas' : ` en ${folderName(ui.what)}`;
  const show = (...kids) => { $dlg.className = 'pick'; $dlg.onclose = null; $dlg.replaceChildren(...kids.flat().filter(Boolean)); if (!$dlg.open) $dlg.showModal(); };
  const shut = label => h('button', { className: 'btn', onclick: () => $dlg.close() }, label);
  if (!pool.length) return show(h('h2', {}, `Aún no tienes recetas${place}`), h('p', {}, db.recipes.length ? 'Elige otra opción o guarda alguna ahí.' : 'Guarda la primera pegando su enlace y vuelve a probar.'), h('div', { className: 'actions' }, shut('Entendido')));

  // Primero las que caben en el tiempo; si no hay, las que no tienen tiempo anotado; si no, la más rápida.
  let options = pool.filter(r => ui.max === Infinity || (r.minutes && r.minutes <= ui.max)), note = '';
  if (!options.length) {
    options = pool.filter(r => !r.minutes);
    if (options.length) note = `Ninguna${place} dice que se haga en ${duration(ui.max)}. De esta no sé el tiempo: míralo antes de empezar.`;
    else { options = [pool.reduce((a, b) => (b.minutes < a.minutes ? b : a))]; note = `Ninguna${place} se hace en ${duration(ui.max)}. Esta es la más rápida que tienes.`; }
  }
  const queue = options.map(r => [Math.random(), r]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  if (queue.length > 1 && queue[0].id === lastPick) queue.push(queue.shift());
  let i = 0;
  const draw = () => {
    const r = queue[i % queue.length];
    lastPick = r.id;
    show(pic(r), h('p', { className: 'today' }, 'Hoy toca'), h('h2', {}, r.title),
      h('p', { className: 'sub' }, [timeText(r) || 'Sin tiempo anotado', onlyLink(r) ? 'Solo link' : count(r.ingredients, 'ingrediente', 'ingredientes')].join(' · ')),
      note && h('p', { className: 'note' }, note),
      h('div', { className: 'actions' },
        queue.length > 1 ? h('button', { className: 'btn', onclick: () => { i++; draw(); } }, 'Otra') : shut('Cerrar'),
        h('button', { className: 'btn main', onclick: () => { $dlg.close(); location.hash = `#/receta/${r.id}`; } }, 'Ver la receta')));
  };
  draw();
}

/* ---------- tutorial ---------- */
function tour() {
  const fake = (t, on) => h('span', { className: 'folder', 'aria-pressed': String(!!on) }, t);
  const slides = [
    ['Esto es El recetario', 'Guarda aquí las recetas que ves en redes y cocínalas sin volver a buscar el vídeo.', () => h('span', { className: 'big' }, '🍳')],
    ['Pega el enlace', 'En la publicación pulsa Compartir y Copiar enlace. Pégalo aquí y pulsa Guardar: salen la foto, los ingredientes y los pasos.', () => [h('span', { className: 'fake-input' }, 'https://instagram.com/…'), h('span', { className: 'btn main' }, 'Guardar', icon('arrow'))]],
    ['Ordénalas a tu manera', 'Escribe tus propias carpetas y cámbialas cuando quieras. Una receta puede estar en varias. Con el corazón marcas tus favoritas.', () => [fake('Carnes', true), fake('Pescados'), fake('Para el domingo', true), h('span', { className: 'fav solo', 'aria-pressed': 'true' }, h('span', {}, icon('heart')))]],
    ['Decide qué cocinar', 'En Qué cocino hoy, elige qué te apetece y cuánto tiempo tienes. Pulsa A cocinar y te propongo una de tus recetas.', () => [fake('Pescados', true), fake('30 min', true), h('span', { className: 'btn main' }, 'A cocinar', icon('pot'))]],
    ['Y a la compra', 'Dentro de cada receta, Ir a comprar te hace la lista de ingredientes para ir marcando.', () => h('ul', { className: 'checks' }, [['3 huevos', true], ['200 g de harina', true], ['1 limón', false]].map(([t, on]) => h('li', { className: on ? 'done' : '' }, h('label', {}, h('input', { type: 'checkbox', checked: on, tabIndex: -1 }), emoji(t), h('span', {}, t)))))],
  ];
  let i = 0;
  const draw = () => {
    const [title, text, art] = slides[i], end = i === slides.length - 1;
    $dlg.replaceChildren(
      h('div', { className: 'art', 'aria-hidden': 'true', inert: true }, art()),
      h('div', { 'aria-live': 'polite' }, h('h2', {}, title), h('p', {}, text)),
      h('div', { className: 'tour-foot' },
        h('span', { className: 'dots', role: 'img', 'aria-label': `${i + 1} de ${slides.length}` }, slides.map((_, n) => h('i', { className: n === i ? 'on' : '' }))),
        i > 0 ? h('button', { className: 'btn', onclick: () => { i--; draw(); } }, 'Atrás') : h('button', { className: 'btn', onclick: () => $dlg.close() }, 'Saltar'),
        h('button', { className: 'btn main', onclick: () => { if (end) $dlg.close(); else { i++; draw(); } } }, end ? 'Empezar' : 'Siguiente')));
    $dlg.querySelector('.tour-foot .main').focus();
  };
  $dlg.className = 'tour';
  $dlg.onclose = run(async () => { if (!db.tourSeen) { db.tourSeen = true; await api('POST', 'tour'); if (!db.folders.length) editFolders(); } });
  $dlg.showModal();
  draw();
}
document.getElementById('help').addEventListener('click', tour);

function cards() {
  const folder = db.folders.find(f => f.id === ui.folder);
  const words = norm(ui.q).split(/\s+/).filter(Boolean);
  const list = db.recipes.filter(r => inPlace(r, ui.folder) && words.every(w => norm(`${r.title} ${r.ingredients.join(' ')}`).includes(w)));
  const head = folder && h('div', { className: 'folder-head' }, h('h2', {}, folder.name),
    h('button', { className: 'link', onclick: run(async () => {
      const name = await ask({ title: 'Cambiar el nombre', input: 'Nombre', value: folder.name, ok: 'Guardar nombre' });
      if (name) { put('folders', (await api('PATCH', `folders/${folder.id}`, { name })).folder); render(); }
    }) }, 'Cambiar nombre'),
    h('button', { className: 'link danger', onclick: run(async () => {
      if (!await ask({ title: `¿Borrar la carpeta ${folder.name}?`, text: 'Solo se borra la carpeta. Sus recetas no se pierden.', ok: 'Borrar carpeta', danger: true })) return;
      await api('DELETE', `folders/${folder.id}`);
      db.folders = db.folders.filter(f => f !== folder);
      ui.folder = 'all';
      render();
    }) }, 'Borrar carpeta'));
  const body = list.length
    ? h('ul', { className: 'grid' }, list.map(r => h('li', {}, h('a', { className: 'card', href: `#/receta/${r.id}` }, pic(r), h('div', { className: 'card-text' },
      h('h3', {}, r.title), h('p', { className: 'in' }, folderNames(r) || 'Sin carpeta'),
      onlyLink(r) ? h('p', { className: 'n' }, r.site) : [h('p', { className: 'n' }, count(r.ingredients, 'ingrediente', 'ingredientes')), h('p', {}, count(r.steps, 'paso', 'pasos')), h('p', {}, timeText(r) || r.site)])), favButton(r, 'on-card'), linkTag(r),
      r.ingredients.length > 0 && h('button', { className: 'plus', title: 'Ir a comprar', 'aria-label': `Ir a comprar: ${r.title}`, onclick: () => goShopping(r) }, h('span', {}, icon('plus'))))))
    : h('div', { className: 'empty' }, words.length
      ? [h('h2', {}, 'No hay ninguna receta con eso'), h('p', {}, 'Prueba con otra palabra o busca en Todas.')]
      : ui.folder === 'fav' && db.recipes.length ? [h('h2', {}, 'Aún no tienes favoritas'), h('p', {}, 'Pulsa el corazón en la foto de una receta para tenerla aquí.')]
      : [h('h2', {}, folder ? 'Esta carpeta está vacía' : 'Aún no tienes recetas'), h('p', {}, folder && db.recipes.length ? 'Abre una receta y marca esta carpeta, o pega arriba un enlace nuevo.' : 'En la publicación, pulsa Compartir y Copiar enlace. Después pégalo arriba.')]);
  return head ? [head, body] : [body];
}

async function addRecipe() {
  if (ui.busy) return;
  if (!ui.url.trim()) { ui.msg = 'Pega primero el enlace de la receta.'; return render(); }
  ui.busy = true; ui.msg = ''; render();
  try {
    const { recipe, duplicate } = await api('POST', 'recipes', { url: ui.url, folderId: ui.folder });
    put('recipes', recipe);
    ui.url = ''; ui.busy = false;
    const names = folderNames(recipe);
    toast(!duplicate && onlyLink(recipe) ? `Guardado solo el link${names && ` en ${names}`}` : duplicate ? `Ya la tenías${names && `. Está en ${names}`}` : names ? `Guardada en ${names}` : 'Guardada. Elige sus carpetas');
    location.hash = `#/receta/${recipe.id}`;
  } catch (e) { ui.busy = false; ui.msg = e.message; if (route().name === 'home') render(); else toast(e.message); }
}

/* ---------- receta ---------- */
const patchRecipe = async (r, body) => { put('recipes', (await api('PATCH', `recipes/${r.id}`, body)).recipe); render(); };

function grouped(items, wrap) {
  const out = []; let cur = [];
  const flush = () => { if (cur.length) out.push(wrap(cur)); cur = []; };
  for (const t of items) { if (isHead(t)) { flush(); out.push(h('h3', {}, t.slice(0, -1))); } else cur.push(t); }
  flush();
  return out;
}

function recipePage(id) {
  const r = db.recipes.find(x => x.id === id);
  if (!r) return notFound('Esta receta ya no existe');
  const list = db.lists.find(l => l.recipeId === id);
  if (ui.editing) return editPage(r);
  let n = 0;
  const jump = (key, label, on) => h('button', { 'aria-pressed': String(on), onclick: e => {
    for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
    document.getElementById(key).scrollIntoView();
  } }, label);
  const setTime = run(async () => {
    const v = await ask({ title: '¿Cuánto se tarda?', text: 'Cuenta también el horno y el reposo.', input: 'Minutos', type: 'number', value: r.minutes || '', ok: 'Guardar tiempo' });
    if (v) await patchRecipe(r, { minutes: v });
  });
  const dir = (id, name) => { const on = r.folderIds.includes(id); return pill(`dir-${id}`, on ? ['✓ ', name] : name, on, run(() => patchRecipe(r, { folder: id, on: !on }))); };
  const fact = (name, ...kids) => h('div', { className: 'fact' }, h('i', {}, icon(name)), kids);
  return [h('article', { className: 'recipe' },
    h('div', { className: 'photo' }, pic(r), h('a', { className: 'glass', href: '#/', 'aria-label': 'Volver a las recetas' }, icon('close')), favButton(r, 'on-photo')),
    h('div', { className: 'sheet' },
      linkTag(r), h('h1', {}, r.title),
      h('div', { className: 'facts' },
        !onlyLink(r) && fact('list', count(r.ingredients, 'ingrediente', 'ingredientes')), (!onlyLink(r) || r.steps.length > 0) && fact('pot', count(r.steps, 'paso', 'pasos')),
        fact('play', h('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer' }, `Ver en ${r.site}`)), fact('clock', h('button', { className: 'link', id: 'time', onclick: setTime }, timeText(r) || 'Poner tiempo'))),
      h('p', { className: 'dirs' }, h('b', {}, 'Carpetas'), db.folders.length ? ' Marca todas las que quieras.' : ' Crea la primera para ordenarla.'),
      h('div', { className: 'folders', role: 'group', 'aria-label': 'Carpetas de esta receta' }, db.folders.map(f => dir(f.id, f.name)),
        h('button', { className: 'folder new', onclick: run(async () => { const f = await newFolder(); if (f) await patchRecipe(r, { folder: f.id, on: true }); }) }, '+ Nueva carpeta'),
        db.folders.length > 0 && h('button', { className: 'folder new', onclick: editFolders }, 'Editar carpetas')),
      h('div', { className: 'actions' },
        onlyLink(r) ? h('a', { className: 'btn main', href: r.url, target: '_blank', rel: 'noopener noreferrer' }, `Abrir en ${r.site}`, icon('arrow')) : h('button', { className: 'btn main', onclick: () => goShopping(r) }, icon('bag'), 'Ir a comprar'),
        h('button', { className: 'btn', onclick: () => { ui.editing = true; render(); } }, 'Editar'),
        h('button', { className: 'btn danger', onclick: run(async () => {
          if (!await ask({ title: '¿Borrar esta receta?', text: `"${r.title}"${list ? ' y su lista de la compra' : ''} se borrará para siempre.`, ok: 'Borrar receta', danger: true })) return;
          await api('DELETE', `recipes/${r.id}`);
          db.recipes = db.recipes.filter(x => x !== r); db.lists = db.lists.filter(l => l.recipeId !== r.id);
          location.hash = '#/'; toast('Receta borrada');
        }) }, 'Borrar')),
      r.foreign && h('div', { className: 'part foreign' }, h('p', {}, 'Esta receta está en otro idioma y no he podido pasarla a castellano.'),
        h('button', { className: 'btn', onclick: run(async e => { e.currentTarget.disabled = true; try { put('recipes', (await api('POST', `spanish/${r.id}`)).recipe); toast('Receta en castellano'); } finally { render(); } }) }, 'Pasar a castellano')),
      r.ingredients.length > 0
        ? h('div', { className: 'seg', role: 'group', 'aria-label': 'Ir a' }, jump('ingredientes', 'Ingredientes', true), jump('pasos', 'Pasos', false))
        : h('div', { style: 'height:26px' }),
      r.ingredients.length
        ? h('section', { className: 'block', id: 'ingredientes' }, h('h2', {}, 'Ingredientes'), h('p', { className: 'sub' }, count(r.ingredients, 'ingrediente', 'ingredientes')), grouped(r.ingredients, g => h('ul', { className: 'ing' }, g.map(t => h('li', {}, emoji(t), h('span', {}, t))))))
        : missing(r),
      (r.steps.length > 0 || r.ingredients.length > 0) && h('section', { className: 'block', id: 'pasos' }, h('h2', { style: 'margin-bottom:14px' }, 'Pasos'), r.steps.length
        ? grouped(r.steps, g => h('ol', { className: 'steps' }, g.map(t => h('li', {}, h('b', {}, String(++n)), h('span', {}, t)))))
        : h('div', { className: 'part missing' }, h('p', {}, `La publicación no trae los pasos por escrito. Míralos en ${r.site} y añádelos si quieres tenerlos aquí.`), h('button', { className: 'btn', onclick: () => { ui.editing = true; render(); } }, 'Escribir los pasos'))),
      r.text && h('details', {}, h('summary', {}, 'Texto original de la publicación'), h('p', { className: 'raw' }, r.text))))];
}

function missing(r) {
  const ta = h('textarea', { rows: 6, placeholder: 'Ingredientes:\n200 g de harina\n3 huevos\n…' });
  const retry = run(async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Leyendo…';
    try { const { recipe } = await api('POST', `retry/${r.id}`); put('recipes', recipe); toast(onlyLink(recipe) ? 'Sigue sin traer los ingredientes' : 'Receta completada'); }
    finally { if (route().id === r.id && !ui.editing) render(); }
  });
  return h('section', { className: 'part missing' }, h('h2', {}, r.unread ? 'El enlace está guardado' : 'No he encontrado los ingredientes'),
    r.unread && [h('p', {}, `No he podido leer la receta. ${r.unread}`), h('button', { className: 'btn', style: 'margin-bottom:20px', onclick: retry }, 'Volver a intentarlo')],
    h('p', {}, r.unread ? 'Si tienes el texto de la receta, pégalo aquí y separo los ingredientes de los pasos. Para ponerle otro nombre, pulsa Editar.' : 'La publicación no los trae por escrito; puede que solo se digan en el vídeo o estén en un comentario. Pega aquí el texto y separo los ingredientes de los pasos.'),
    h('label', {}, 'Texto de la receta', ta),
    h('button', { className: 'btn main', onclick: run(async () => {
      const x = await api('POST', 'parse', { text: ta.value });
      if (!x.ingredients.length) return toast('No veo ingredientes en ese texto. Pon uno en cada línea.');
      await patchRecipe(r, { ingredients: x.ingredients, steps: x.steps.length ? x.steps : r.steps, foreign: x.foreign });
    }) }, 'Añadir a la receta'));
}

function editPage(r) {
  const title = h('input', { value: r.title, required: true, maxLength: 200 });
  const ing = h('textarea', { rows: Math.max(8, r.ingredients.length + 2), value: r.ingredients.join('\n') });
  const st = h('textarea', { rows: Math.max(10, r.steps.length * 2 + 2), value: r.steps.join('\n') });
  const lines = t => t.value.split('\n').map(x => x.trim()).filter(Boolean);
  return [h('h1', { className: 'page-title' }, 'Editar receta'),
    h('form', { className: 'edit', onsubmit: run(async e => { e.preventDefault(); const body = { title: title.value, ingredients: lines(ing), steps: lines(st) }; put('recipes', (await api('PATCH', `recipes/${r.id}`, body)).recipe); ui.editing = false; render(); toast('Cambios guardados'); }) },
      h('label', {}, 'Nombre', title),
      h('label', {}, 'Ingredientes ', h('span', { className: 'hint' }, 'Uno por línea. Si la línea acaba en dos puntos, es un apartado: "Para la base:"'), ing),
      h('label', {}, 'Pasos ', h('span', { className: 'hint' }, 'Uno por línea.'), st),
      h('div', { className: 'actions' }, h('button', { className: 'btn main' }, 'Guardar cambios'), h('button', { type: 'button', className: 'btn', onclick: () => { ui.editing = false; render(); } }, 'Cancelar')))];
}

/* ---------- compra ---------- */
const left = l => l.items.filter(i => !i.done).length;

function shopIndex() {
  return [h('h1', { className: 'page-title' }, 'Listas de la compra'), db.lists.length
    ? h('ul', { className: 'lists' }, db.lists.map(l => { const r = db.recipes.find(x => x.id === l.recipeId); return h('li', {}, h('a', { href: `#/compra/${l.recipeId}` }, pic(r), h('div', {}, h('h2', {}, r?.title), h('p', {}, left(l) ? `Te ${left(l) === 1 ? 'falta' : 'faltan'} ${left(l)} de ${l.items.length}` : 'Lo tienes todo')))); }))
    : h('div', { className: 'empty' }, h('h2', {}, 'No hay nada que comprar'), h('p', {}, 'Abre una receta y pulsa Ir a comprar para hacer su lista.'), h('a', { className: 'btn main', href: '#/', style: 'margin-top:12px' }, 'Ver mis recetas'))];
}

function shopPage(recipeId) {
  const l = db.lists.find(x => x.recipeId === recipeId), r = db.recipes.find(x => x.id === recipeId);
  if (!l || !r) return notFound('Esta lista ya no existe');
  const patch = run(async body => { put('lists', (await api('PATCH', `lists/${l.id}`, body)).list); render(); });
  const input = h('input', { id: 'add-item', placeholder: 'Añadir otra cosa', 'aria-label': 'Añadir otra cosa', maxLength: 200 });
  const groups = [...new Set(l.items.map(i => i.group))];
  const text = () => `${r.title}\n${l.items.map(i => `${i.done ? '☑' : '☐'} ${i.text}`).join('\n')}`;
  return [h('div', { className: 'shop' },
    h('a', { className: 'back', href: `#/receta/${r.id}` }, icon('back'), 'Volver a la receta'),
    h('div', { className: 'shop-head' }, pic(r), h('div', {}, h('h1', {}, r.title), h('p', { role: 'status' }, left(l) ? `Te ${left(l) === 1 ? 'falta' : 'faltan'} ${left(l)} de ${l.items.length}` : 'Lo tienes todo. ¡A cocinar!'))),
    h('progress', { max: l.items.length || 1, value: l.items.length - left(l), 'aria-label': 'Comprado' }),
    h('section', { className: 'part', style: 'margin-top:14px' }, h('h2', { hidden: groups[0] !== '' }, 'Lista de la compra'), groups.map(g => [g && h('h3', {}, g),
      h('ul', { className: 'checks' }, l.items.filter(i => i.group === g).map(i => h('li', { className: i.done ? 'done' : '' },
        h('label', {}, h('input', { type: 'checkbox', id: `i-${i.id}`, checked: i.done, onchange: e => patch({ toggle: i.id, done: e.target.checked }) }), emoji(i.text), h('span', {}, i.text)),
        h('button', { className: 'x', title: 'Quitar de la lista', 'aria-label': `Quitar ${i.text}`, onclick: () => patch({ remove: i.id }) }, '×'))))]),
      h('form', { className: 'add', onsubmit: e => { e.preventDefault(); if (input.value.trim()) patch({ add: input.value }); } }, input, h('button', { className: 'btn' }, 'Añadir'))),
    h('div', { className: 'actions' },
      h('button', { className: 'btn', onclick: run(async () => { await navigator.clipboard.writeText(text()); toast('Lista copiada'); }) }, 'Copiar lista'),
      h('button', { className: 'btn', onclick: run(async () => {
        if (!await ask({ title: '¿Empezar la lista de nuevo?', text: 'Vuelven todos los ingredientes sin marcar y se quita lo que añadiste.', ok: 'Empezar de nuevo' })) return;
        put('lists', (await api('POST', 'lists', { recipeId, reset: true })).list); render();
      }) }, 'Empezar de nuevo'),
      h('button', { className: 'btn danger', onclick: run(async () => { await api('DELETE', `lists/${l.id}`); db.lists = db.lists.filter(x => x.id !== l.id); location.hash = '#/compra'; toast('Lista borrada'); }) }, 'Borrar lista')))];
}

/* ---------- navegación ---------- */
const notFound = t => [h('div', { className: 'empty' }, h('h2', {}, t), h('a', { className: 'btn main', href: '#/' }, 'Ver mis recetas'))];
function route() { const [, a, b] = location.hash.split('/'); return a === 'receta' ? { name: 'recipe', id: b } : a === 'compra' ? { name: b ? 'list' : 'shop', id: b } : { name: 'home' }; }

function render() {
  const focus = document.activeElement?.id;
  const { name, id } = route();
  const view = name === 'recipe' ? recipePage(id) : name === 'list' ? shopPage(id) : name === 'shop' ? shopIndex() : home();
  $app.replaceChildren(...view.flat(3).filter(Boolean));
  if (focus && focus !== 'app') document.getElementById(focus)?.focus({ preventScroll: true });
  const tab = name === 'shop' || name === 'list' ? 'shop' : 'home';
  for (const a of document.querySelectorAll('[data-nav]')) a.dataset.nav === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  const pending = db.lists.filter(left).length, badge = document.getElementById('shop-count');
  badge.textContent = pending; badge.hidden = !pending;
  document.title = name === 'recipe' ? `${db.recipes.find(r => r.id === id)?.title || 'Receta'} · El recetario` : 'El recetario';
}
addEventListener('hashchange', () => { ui.editing = false; ui.msg = ''; render(); scrollTo(0, 0); $app.focus({ preventScroll: true }); });

// Cambios hechos desde otro dispositivo
cloud?.onChange(state => { db = state; if (!ui.editing && !ui.busy && !$dlg.open && !document.activeElement?.matches('input:not([type=checkbox]), textarea')) render(); });

try { db = await api('GET', 'state'); render(); if (!db.tourSeen) tour(); }
catch (e) { $app.replaceChildren(h('div', { className: 'empty' }, h('h2', {}, 'No puedo abrir tus recetas'), h('p', {}, e.message))); }
