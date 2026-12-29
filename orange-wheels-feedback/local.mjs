// The test website on this computer:  node build.mjs && node local.mjs   then open http://localhost:8788
// The feedback stays in memory. With ANTHROPIC_API_KEY and CLAUDE_MODEL set, Claude answers; without, the fixed questions.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chat } from './chat.js'; import { memory } from './store.js'; import { talker } from './claude.js';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp4': 'video/mp4', '.woff2': 'font/woff2' };

export async function serve({ port = 0, root = path.join(import.meta.dirname, 'out/site'), store = memory(), code = 'local-code-for-reading', talk } = {}) {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'staticwebapp.config.json'))); let answer;
  const s = http.createServer(async (q, r) => {
    const url = new URL(q.url, 'http://' + q.headers.host);
    if (url.pathname === '/api/feedback') { const bits = []; for await (const c of q) bits.push(c); const res = await answer(new Request(url, { method: q.method, headers: q.headers, ...(q.method !== 'GET' && { body: Buffer.concat(bits) }) })); r.writeHead(res.status, Object.fromEntries(res.headers)); return r.end(await res.text()); }
    let f = path.join(root, decodeURIComponent(url.pathname)); if (!f.startsWith(root)) { r.writeHead(400); return r.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) { if (!url.pathname.endsWith('/')) { r.writeHead(301, { location: url.pathname + '/' }); return r.end(); } f += 'index.html'; }
    const there = fs.existsSync(f), head = { ...config.globalHeaders, ...(url.pathname.startsWith('/admin/') && config.routes.find(x => x.route === '/admin/*').headers) }; delete head['Strict-Transport-Security'];
    r.writeHead(there ? 200 : 404, { ...head, 'content-type': there ? TYPES[path.extname(f)] ?? 'application/octet-stream' : TYPES['.html'] }); fs.createReadStream(there ? f : path.join(root, '404.html')).pipe(r);
  });
  await new Promise(done => s.listen(port, done)); const url = 'http://localhost:' + s.address().port; answer = chat({ store, code, site: url, talker: talk });
  return { url, code, store, close: () => { s.closeAllConnections(); s.close(); } };
}
if (process.argv[1] === import.meta.filename) { const { ANTHROPIC_API_KEY: apiKey, CLAUDE_MODEL: model } = process.env, s = await serve({ port: 8788, talk: apiKey && model ? talker({ apiKey, model }) : undefined }); console.log(`${s.url}   feedback: ${s.url}/feedback/#code=${s.code}   ${apiKey && model ? 'with Claude' : 'with fixed questions'}`); }
