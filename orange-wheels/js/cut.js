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
  let pen = null;
  addEventListener('message', async ({ data: { src, top, rows } }) => {
    try {
      const piece = await cut(src, top, rows), { width, height } = piece;
      // As plain pixels. The piece itself would do, but Safari's engine sends it over scrambled.
      pen ??= new OffscreenCanvas(width, rows).getContext('2d', { willReadFrequently: true });
      if (pen.canvas.width !== width) pen.canvas.width = width;
      pen.drawImage(piece, 0, 0);
      piece.close();
      const pixels = pen.getImageData(0, 0, width, height);
      postMessage(pixels, [pixels.data.buffer]);
    } catch { from = ''; postMessage(null); }
  });
}
