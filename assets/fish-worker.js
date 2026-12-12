/* draws fish frames away from the page, so scrolling and the cursor never wait for it */
importScripts('betta.js');
const c = new OffscreenCanvas(1, 1);
onmessage = async e => {
  const { id, t, W, H, mode, bg, size, what, blob } = e.data;
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  Betta.draw(c.getContext('2d'), W, H, t, mode, bg, size, what);
  if (blob) return postMessage({ id, out: await c.convertToBlob({ type: 'image/jpeg', quality: .92 }) });
  const out = c.transferToImageBitmap(); postMessage({ id, out }, [out]);
};
