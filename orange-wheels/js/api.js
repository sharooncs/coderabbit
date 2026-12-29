// Talks to the server (orange-wheels-api). A preview has a pretend one instead, in demo.js.
import { CONFIG } from './config.js';

export const DEMO = CONFIG.demo;
let ready;
export async function api(method, path, body) {
  if (DEMO) return (await import('./demo.js')).answer(method, path, body);
  let res, data = {};
  try {
    res = await fetch('/api' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body), signal: AbortSignal.timeout?.(20e3) });
    if (/json/.test(res.headers.get('content-type') ?? '')) data = await res.json(); else throw 0;
  } catch { throw { status: 0, error: 'We could not reach our server. Check your connection and try again.' }; }
  if (!res.ok) throw { status: res.status, ...data };
  return data;
}
// What this website can do: { server, passes, test }. Without a server, birthdays go by WhatsApp and passes are not sold.
export const can = () => (ready ??= api('GET', '/config').then(c => ({ server: true, ...c }), () => ({ server: false, passes: false })));
