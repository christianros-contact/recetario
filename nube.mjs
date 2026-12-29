// Versión web: entra con la cuenta de Firebase y guarda cada receta en la nube.
// Usa la misma cuenta que MOTIV. Los documentos empiezan por "rec-" para no mezclarse con los suyos.
import { makeRoutes, newData, upgrade, HttpError } from './rutas.mjs';
import { LinkError } from './red.mjs';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const ERRORS = {
  'auth/invalid-email': 'Ese correo no es válido.', 'auth/missing-password': 'Escribe tu contraseña.', 'auth/weak-password': 'La contraseña necesita al menos 6 caracteres.',
  'auth/email-already-in-use': 'Ya hay una cuenta con ese correo. Pulsa "Ya tengo cuenta".', 'auth/invalid-credential': 'Correo o contraseña incorrectos.', 'auth/invalid-login-credentials': 'Correo o contraseña incorrectos.',
  'auth/wrong-password': 'Correo o contraseña incorrectos.', 'auth/user-not-found': 'No hay ninguna cuenta con ese correo.', 'auth/too-many-requests': 'Demasiados intentos. Espera un poco y vuelve a probar.', 'auth/network-request-failed': 'Sin conexión. Revisa tu internet.',
};
const h = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids.filter(Boolean)); return el; };
const load = f => new Promise((ok, ko) => document.head.append(h('script', { crossOrigin: 'anonymous', src: SDK + f, onload: ok, onerror: () => ko(new Error('Sin conexión. Revisa tu internet y vuelve a abrir la app.')) })));

let auth, store, user, col, stop, onChange = () => {};
const docs = new Map();   // id del documento -> { json, value }
const images = new Map(); // id de receta -> foto
let data = { folders: [], recipes: [], lists: [] };
let ready, fail;
const first = new Promise((ok, ko) => { ready = ok; fail = ko; });
first.catch(() => {});

/* ---------- datos ---------- */
const newest = (a, b) => (b.createdAt || '').localeCompare(a.createdAt || '');
function rebuild() {
  const kind = k => [...docs].filter(([id]) => id.startsWith(k)).map(([, d]) => d.value).sort(newest);
  const main = docs.get('rec-main')?.value;
  data = upgrade({ folders: main?.folders || [], tourSeen: !!main?.tourSeen, recipes: kind('rec-r-'), lists: kind('rec-l-') });
}
const warn = e => { console.error(e); const t = document.getElementById('toast'); t.textContent = 'No he podido guardar ese cambio en la nube.'; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 4000); };

// No se espera a la nube: sin cobertura el cambio queda en el móvil y sube al recuperarla.
function save() {
  const want = new Map([['rec-main', { folders: data.folders, tourSeen: !!data.tourSeen }], ...data.recipes.map(r => [`rec-r-${r.id}`, r]), ...data.lists.map(l => [`rec-l-${l.id}`, l])]);
  for (const [id, value] of want) {
    const json = JSON.stringify(value);
    if (docs.get(id)?.json === json) continue;
    docs.set(id, { json, value });
    col.doc(id).set({ json }).catch(warn);
  }
  for (const id of [...docs.keys()]) if (!want.has(id)) { docs.delete(id); col.doc(id).delete().catch(warn); }
}

const routes = makeRoutes({
  data: () => data, save,
  putImage: async (id, img) => { images.set(id, img.body); col.doc(`rec-i-${id}`).set({ data: img.body }).catch(warn); return `${id}.jpg`; },
  dropImage: async r => { images.delete(r.id); if (r.image) col.doc(`rec-i-${r.id}`).delete().catch(warn); },
});

// Las primeras cuentas nacieron con cuatro carpetas puestas. Si siguen tal cual, se quitan Comidas y Cenas; las recetas se quedan.
function dropPresets() {
  if (data.folders.slice(0, 4).map(f => f.name).join() !== 'Desayunos,Comidas,Cenas,Postres') return false;
  const gone = data.folders.slice(1, 3).map(f => f.id);
  data.folders = data.folders.filter(f => !gone.includes(f.id));
  for (const r of data.recipes) r.folderIds = r.folderIds.filter(x => !gone.includes(x));
  save();
  return true;
}

function connect() {
  col = store.collection(`data/users/${user.uid}`);
  let started = false;
  const slow = setTimeout(() => { if (!started) fail(new Error('No consigo conectar con la nube. Revisa tu internet y vuelve a abrir la app.')); }, 25000);
  stop = col.orderBy('__name__').startAt('rec-').endAt('rec-\uf8ff').onSnapshot({ includeMetadataChanges: true }, snap => {
    let changed = false;
    for (const { type, doc } of snap.docChanges()) {
      const gone = type === 'removed', x = doc.data();
      if (doc.id.startsWith('rec-i-')) {
        const id = doc.id.slice(6), img = typeof x.data === 'string' && x.data.startsWith('data:image/') ? x.data : '';
        if (gone ? images.delete(id) : img && images.get(id) !== img && images.set(id, img)) changed = true;
      } else if (gone) { if (docs.delete(doc.id)) changed = true; }
      else if (docs.get(doc.id)?.json !== x.json) {
        try { docs.set(doc.id, { json: x.json, value: JSON.parse(x.json) }); changed = true; } catch { console.warn('Documento dañado', doc.id); }
      }
    }
    if (changed) rebuild();
    if (!snap.metadata.fromCache && dropPresets()) changed = true; // solo con los datos de la nube al día
    if (!started) {
      // Con la memoria del móvil vacía no se sabe aún si la cuenta es nueva: se espera a la nube.
      if (!docs.has('rec-main')) { if (snap.metadata.fromCache) return; data = { ...newData(), recipes: data.recipes, lists: data.lists }; save(); }
      started = true; clearTimeout(slow); ready();
    } else if (changed) onChange(structuredClone(data));
  }, e => { console.error(e); clearTimeout(slow); fail(new Error('La nube no me deja abrir tus recetas. Cierra sesión y vuelve a entrar.')); });
}

/* ---------- cuenta ---------- */
function login(mode = 'in') {
  document.getElementById('login')?.remove();
  const isNew = mode === 'up';
  const mail = h('input', { type: 'email', autocomplete: 'email', inputMode: 'email', required: true });
  const pass = h('input', { type: 'password', autocomplete: isNew ? 'new-password' : 'current-password', required: true });
  const msg = h('p', { className: 'login-msg', role: 'alert' });
  const go = h('button', { className: 'btn main' }, isNew ? 'Crear cuenta' : 'Entrar');
  const say = e => { msg.textContent = ERRORS[e.code] || 'Algo ha fallado. Vuelve a intentarlo.'; };
  const form = h('form', { noValidate: true, onsubmit: async ev => {
    ev.preventDefault();
    if (!mail.value.trim() || !pass.value) { msg.textContent = 'Escribe tu correo y tu contraseña.'; return; }
    go.disabled = true; msg.textContent = '';
    try { await (isNew ? auth.createUserWithEmailAndPassword(mail.value.trim(), pass.value) : auth.signInWithEmailAndPassword(mail.value.trim(), pass.value)); }
    catch (e) { say(e); go.disabled = false; }
  } },
  h('img', { src: 'icons/icon-192.png', alt: '', width: 76, height: 76 }), h('h1', {}, 'El recetario'),
  h('p', {}, isNew ? 'Solo necesitas un correo y una contraseña. Tus recetas son privadas.' : 'Entra con el mismo correo y contraseña que en MOTIV.'),
  h('label', {}, 'Correo', mail), h('label', {}, 'Contraseña', pass), msg, go,
  h('button', { type: 'button', className: 'link', onclick: () => login(isNew ? 'in' : 'up') }, isNew ? 'Ya tengo cuenta' : '¿Primera vez? Crea tu cuenta'),
  !isNew && h('button', { type: 'button', className: 'link', onclick: async () => {
    if (!mail.value.trim()) { msg.textContent = 'Escribe tu correo arriba y vuelve a pulsar.'; return; }
    try { await auth.sendPasswordResetEmail(mail.value.trim()); msg.textContent = 'Te he enviado un correo para cambiar la contraseña.'; } catch (e) { say(e); }
  } }, 'He olvidado mi contraseña'));
  document.body.append(h('div', { id: 'login' }, form));
}

async function logout() {
  stop?.();
  await auth.signOut();
  try { await store.terminate(); await store.clearPersistence(); } catch { /* otra pestaña abierta */ }
  location.hash = '#/'; location.reload();
}

window.recetario = {
  async api(method, path, body) {
    await first;
    const [what, key] = path.split('/'), fn = routes[`${method} ${what}`];
    if (!fn) throw new Error('No existe.');
    try { return structuredClone(await fn(structuredClone(body || {}), key)); }
    catch (e) {
      if (e instanceof LinkError || e instanceof HttpError) throw e;
      console.error(e);
      throw new Error(navigator.onLine ? 'Algo ha fallado. Vuelve a intentarlo.' : 'No tienes internet. Prueba cuando recuperes la conexión.');
    }
  },
  image: r => images.get(r.id) || 'icons/icon-192.png',
  onChange: fn => { onChange = fn; },
  account: () => h('p', { className: 'account' }, `Cuenta: ${user?.email || ''}`, h('button', { className: 'link', onclick: logout }, 'Cerrar sesión')),
};

(async () => {
  try {
    if (!window.firebase) { await load('firebase-app-compat.js'); await Promise.all([load('firebase-auth-compat.js'), load('firebase-firestore-compat.js')]); }
    const app = firebase.initializeApp(window.RECETARIO_FIREBASE, 'recetario');
    auth = app.auth(); store = app.firestore();
    // Igual que en MOTIV: en el iPhone la conexión normal puede quedarse colgada.
    store.settings({ experimentalForceLongPolling: true });
    await store.enablePersistence({ synchronizeTabs: true }).catch(e => console.warn('Sin memoria local:', e.code));
    auth.onAuthStateChanged(u => {
      if (!u) { if (!user) login(); return; }
      if (user) return;
      user = u; document.getElementById('login')?.remove(); connect();
    });
  } catch (e) { fail(e); }
})();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
