// Talks to the server (orange-wheels-api). A preview has a pretend one instead, in demo.js.
import { DEMO } from '../live/data.js';

export { DEMO };
let known;
export async function api(method, path, body) {
  if (DEMO) return (await import('./demo.js')).answer(method, path, body);
  let res, data = {};
  try {
    res = await fetch('/api' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body), signal: AbortSignal.timeout?.(25e3) });
    if (/json/.test(res.headers.get('content-type') ?? '')) data = await res.json(); else throw 0;
  } catch { throw { status: res?.status === 404 ? 404 : 0, away: true, error: res ? 'Something is wrong on our side. Please try again in a minute.' : 'There is no connection to our server. Check your internet and try again.' }; }
  if (!res.ok) throw { status: res.status, ...data };
  return data;
}
// What this website can do: { server, passes }. Without a server, birthdays go by WhatsApp and passes are not sold.
// "No server" is only believed when the website itself answers that there is none. No connection is something else.
export const can = () => (known ??= api('GET', '/config').then(c => ({ server: true, ...c }), err => { if (err.status === 404) return { server: false, passes: false }; known = undefined; throw err; }));
