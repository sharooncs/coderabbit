// Unpacks a photograph once and cuts it into slices for the graphics chip. It works in the background, as a worker, because
// unpacking takes long enough to be seen as a hitch. Where there are no workers, film.js calls it directly.
let whole = null, from = '';

export async function cut(src, top, rows) {
  if (from !== src) {
    whole?.close(); whole = null; from = '';
    const made = await createImageBitmap(await (await fetch(src, { cache: 'force-cache' })).blob());
    whole?.close(); whole = made; from = src; // Only now, so that a photograph that failed is asked for again.
  }
  const height = Math.min(rows, whole.height - top), piece = await createImageBitmap(whole, 0, top, whole.width, height);
  if (top + height >= whole.height) { whole.close(); whole = null; from = ''; }
  return piece;
}

if (typeof WorkerGlobalScope !== 'undefined') {
  addEventListener('message', async ({ data: { src, top, rows } }) => {
    try { const piece = await cut(src, top, rows); postMessage(piece, [piece]); } catch { from = ''; postMessage(null); }
  });
}
