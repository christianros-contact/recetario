// Acceso a internet desde el móvil. Un navegador no puede abrir Instagram o TikTok
// directamente, así que las páginas se piden a través del lector público r.jina.ai.
export class LinkError extends Error {}

export async function getHtml(u) {
  if (!/^https?:\/\//i.test(u)) throw new LinkError('Ese enlace no es una dirección web.');
  const r = await fetch(`https://r.jina.ai/${u}`, { headers: { 'x-return-format': 'html' }, signal: AbortSignal.timeout(45000) });
  if (r.status === 429) throw new LinkError('Has guardado muchas recetas seguidas. Espera un minuto y vuelve a probar.');
  if (!r.ok) throw new LinkError('No he podido abrir ese enlace. Revisa que esté completo o prueba otra vez.');
  const html = await r.text();
  // Dirección final: los enlaces cortos (vm.tiktok.com, pin.it...) llevan a otra
  const real = html.match(/<link[^>]*rel="canonical"[^>]*href="(https?:[^"]+)"/i)?.[1] || html.match(/<meta[^>]*property="og:url"[^>]*content="(https?:[^"]+)"/i)?.[1];
  return { status: 200, url: (real || u).replace(/&amp;/g, '&'), html };
}

export async function getJson(u) {
  const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

// La foto se guarda reducida para que la app vaya rápida con datos móviles.
export async function downloadImage(u) {
  const get = async src => { const r = await fetch(src, { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return createImageBitmap(await r.blob()); };
  let bmp;
  try { bmp = await get(u); } catch { bmp = await get(`https://images.weserv.nl/?url=${encodeURIComponent(u)}&w=640&output=jpg`); }
  const k = Math.min(1, 640 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  return { ext: 'jpg', body: c.toDataURL('image/jpeg', 0.72) };
}
