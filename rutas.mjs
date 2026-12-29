// Lo que hace la app con las recetas. Lo usan el servidor del ordenador y la versión web.
import { extract, normalizeLink, bareLink } from './extract.mjs';
import { downloadImage, LinkError } from './red.mjs';
import { guessMinutes } from './parse.mjs';
import { readRecipe, toSpanish } from './idioma.mjs';

const id = () => crypto.randomUUID().slice(0, 8);
export const newData = () => ({ folders: [], recipes: [], lists: [] }); // las carpetas las escribe cada persona
// Antes cada receta tenía una sola carpeta (folderId); ahora puede estar en varias.
export function upgrade(d) {
  for (const r of d.recipes) { r.folderIds ??= r.folderId ? [r.folderId] : []; delete r.folderId; }
  return d;
}

export class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const linesOf = v => (Array.isArray(v) ? v : []).map(x => str(x, 2000)).filter(Boolean).slice(0, 300);

export function makeRoutes({ data, save, putImage, dropImage }) {
  const need = (arr, key, what) => arr.find(x => x.id === key) ?? (() => { throw new HttpError(404, `${what} ya no existe.`); })();
  const isFolder = v => data().folders.some(f => f.id === v);
  const setFolder = (r, key, on) => { if (!isFolder(key)) return; r.folderIds = r.folderIds.filter(x => x !== key); if (on) r.folderIds.push(key); };
  // Si el enlace ya estaba guardado, se añade a la carpeta elegida.
  const known = async (r, key) => { if (isFolder(key) && !r.folderIds.includes(key)) { setFolder(r, key, true); await save(); } return { recipe: r, duplicate: true }; };
  const setAside = (r, gone) => { r.folderIds = r.folderIds.filter(x => !gone.includes(x)); };
  const addImage = async (r, src) => {
    if (!src) return;
    try { const img = await downloadImage(src); if (img) r.image = await putImage(r.id, img); } catch (e) { console.warn('Imagen no guardada:', e.message); }
  };
  const buildItems = r => {
    let group = '';
    return r.ingredients.flatMap(t => {
      if (t.endsWith(':')) { group = t.slice(0, -1); return []; }
      return [{ id: id(), text: t, group, done: false }];
    });
  };
  return {
    'GET state': () => data(),

    'POST recipes': async b => {
      const url = normalizeLink(b.url);
      const dup = data().recipes.find(r => r.url === url);
      if (dup) return known(dup, b.folderId);
      // Aunque la publicación no se pueda leer, el enlace se guarda siempre.
      let x, unread = '';
      try { x = await extract(url); }
      catch (e) { if (!(e instanceof LinkError)) console.error(e); x = bareLink(url); unread = e instanceof LinkError ? e.message : 'No he podido leer esa página.'; }
      const again = data().recipes.find(r => r.url === url);
      if (again) return known(again, b.folderId);
      const recipe = { id: id(), url, site: x.site, title: x.title, folderIds: isFolder(b.folderId) ? [b.folderId] : [], ingredients: x.ingredients, steps: x.steps, minutes: x.minutes, timeBy: x.timeBy, fav: false, foreign: x.foreign, text: x.text, image: '', createdAt: new Date().toISOString() };
      if (unread) recipe.unread = unread;
      await addImage(recipe, x.image);
      data().recipes.unshift(recipe);
      await save();
      return { recipe };
    },
    // Vuelve a leer un enlace que se guardó sin ingredientes. No pisa lo que ya haya escrito la persona.
    'POST retry': async (_, key) => {
      const url = need(data().recipes, key, 'Esta receta').url, x = await extract(url);
      const r = need(data().recipes, key, 'Esta receta');
      if (r.title === bareLink(url).title) r.title = x.title;
      if (!r.ingredients.length) { r.ingredients = x.ingredients; r.foreign = x.foreign; }
      if (!r.steps.length) r.steps = x.steps;
      if (!r.minutes) { r.minutes = x.minutes; r.timeBy = x.timeBy; }
      r.text ||= x.text;
      delete r.unread;
      if (!r.image) await addImage(r, x.image);
      await save();
      return { recipe: r };
    },
    'PATCH recipes': async (b, key) => {
      const r = need(data().recipes, key, 'Esta receta');
      if ('title' in b) r.title = str(b.title, 200) || r.title;
      if ('folder' in b) setFolder(r, b.folder, !!b.on);
      if ('ingredients' in b) r.ingredients = linesOf(b.ingredients);
      if ('steps' in b) { r.steps = linesOf(b.steps); if (r.timeBy === 'aprox') r.minutes = guessMinutes(r.steps, r.text); }
      if ('fav' in b) r.fav = !!b.fav;
      if ('foreign' in b) r.foreign = !!b.foreign;
      if ('minutes' in b) {
        const m = Math.round(Number(b.minutes));
        if (!(m > 0 && m <= 10000)) throw new HttpError(400, 'Escribe los minutos con un número, por ejemplo 45.');
        r.minutes = m; r.timeBy = 'tú';
      }
      await save();
      return { recipe: r };
    },
    'DELETE recipes': async (_, key) => {
      const r = need(data().recipes, key, 'Esta receta');
      data().recipes = data().recipes.filter(x => x !== r);
      data().lists = data().lists.filter(l => l.recipeId !== key);
      await save();
      await dropImage(r);
      return {};
    },
    'POST tour': async () => { data().tourSeen = true; await save(); return {}; },
    'POST parse': async b => { const { ingredients, steps, foreign } = await readRecipe(str(b.text, 20000)); return { ingredients, steps, foreign }; },
    // Reintenta pasar a castellano una receta que se guardó en otro idioma.
    'POST spanish': async (_, key) => {
      const r = need(data().recipes, key, 'Esta receta');
      const x = await toSpanish(r);
      if (x.foreign) throw new HttpError(503, 'El traductor no responde o ha llegado a su límite de hoy. Prueba mañana.');
      Object.assign(r, x);
      if (r.timeBy === 'aprox') r.minutes = guessMinutes(r.steps, r.text);
      await save();
      return { recipe: r };
    },

    'POST folders': async b => {
      const name = str(b.name, 40);
      if (!name) throw new HttpError(400, 'Escribe un nombre para la carpeta.');
      if (data().folders.some(f => f.name.toLowerCase() === name.toLowerCase())) throw new HttpError(400, `Ya tienes una carpeta "${name}".`);
      const folder = { id: id(), name };
      data().folders.push(folder);
      await save();
      return { folder };
    },
    'PATCH folders': async (b, key) => {
      const f = need(data().folders, key, 'Esta carpeta'), name = str(b.name, 40);
      if (!name) throw new HttpError(400, 'Escribe un nombre para la carpeta.');
      if (data().folders.some(o => o !== f && o.name.toLowerCase() === name.toLowerCase())) throw new HttpError(400, `Ya tienes una carpeta "${name}".`);
      f.name = name;
      await save();
      return { folder: f };
    },
    'DELETE folders': async (_, key) => {
      need(data().folders, key, 'Esta carpeta');
      data().folders = data().folders.filter(f => f.id !== key);
      for (const r of data().recipes) setAside(r, [key]);
      await save();
      return {};
    },
    // Ventana "Editar carpetas": cambia nombres, añade y borra de una vez.
    'POST organize': async b => {
      const gone = Array.isArray(b.remove) ? b.remove : [], next = data().folders.filter(f => !gone.includes(f.id)).map(f => ({ ...f }));
      for (const it of (Array.isArray(b.items) ? b.items : []).slice(0, 200)) {
        const name = str(it?.name, 40);
        if (!it?.id) { if (name) next.push({ id: id(), name }); continue; }
        const f = next.find(x => x.id === it.id);
        if (!f) continue;
        if (!name) throw new HttpError(400, `La carpeta "${f.name}" se ha quedado sin nombre. Escribe uno o pulsa Borrar.`);
        f.name = name;
      }
      const seen = new Set();
      for (const { name } of next) { const k = name.toLowerCase(); if (seen.has(k)) throw new HttpError(400, `Tienes dos carpetas que se llaman "${name}".`); seen.add(k); }
      data().folders = next;
      for (const r of data().recipes) setAside(r, gone);
      await save();
      return { folders: next };
    },

    // "Ir a comprar": abre la lista de la receta o la crea. reset la rehace desde cero.
    'POST lists': async b => {
      const r = need(data().recipes, b.recipeId, 'Esta receta');
      let list = data().lists.find(l => l.recipeId === r.id);
      if (list && !b.reset) return { list };
      const items = buildItems(r);
      if (!items.length) throw new HttpError(400, 'Esta receta todavía no tiene ingredientes. Añádelos y vuelve a intentarlo.');
      if (list) list.items = items;
      else { list = { id: id(), recipeId: r.id, items, createdAt: new Date().toISOString() }; data().lists.unshift(list); }
      await save();
      return { list };
    },
    'PATCH lists': async (b, key) => {
      const l = need(data().lists, key, 'Esta lista');
      if (b.toggle) { const it = need(l.items, b.toggle, 'Ese producto'); it.done = !!b.done; }
      if (b.remove) l.items = l.items.filter(i => i.id !== b.remove);
      if (b.add) { const text = str(b.add, 200); if (text) l.items.push({ id: id(), text, group: 'Añadido por ti', done: false }); }
      await save();
      return { list: l };
    },
    'DELETE lists': async (_, key) => { data().lists = data().lists.filter(l => l.id !== key); await save(); return {}; },
  };
}
