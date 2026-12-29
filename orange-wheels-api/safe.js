const bytes = text => new TextEncoder().encode(text);
export const base64 = data => btoa(String.fromCharCode(...new Uint8Array(data))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function hmac(secret, text, as) {
  const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), sign = await crypto.subtle.sign('HMAC', key, bytes(text));
  return as === 'hex' ? [...new Uint8Array(sign)].map(b => b.toString(16).padStart(2, '0')).join('') : base64(sign);
}
// Compares without giving away, by how long it takes, how much of it was right.
export function same(a, b) {
  const x = bytes(String(a)), y = bytes(String(b));
  let off = x.length ^ y.length;
  for (let i = 0; i < y.length; i++) off |= (x[i] ?? 0) ^ y[i];
  return off === 0;
}
export const secret = (n = 24) => base64(crypto.getRandomValues(new Uint8Array(n)));
// Codes people may have to read out: no I, L, O or U. 40 bits.
export const code = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[b & 31]).join('');
export function digits() { let n; do n = crypto.getRandomValues(new Uint32Array(1))[0]; while (n >= 4294e6); return String(n % 1e6).padStart(6, '0'); }
