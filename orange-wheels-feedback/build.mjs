// Makes the test website for Azure Static Web Apps: the preview of the website, plus the chat that collects feedback.
//   node build.mjs --out=folder     writes folder/site and folder/api
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { build } from 'esbuild';
const here = import.meta.dirname, out = path.resolve(process.argv.find(a => a.startsWith('--out='))?.slice(6) ?? path.join(here, 'out')), site = path.join(out, 'site'), api = path.join(out, 'api');
for (const d of [site, api]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }
execFileSync('node', [path.join(here, '../orange-wheels-build/build.mjs'), '--demo', '--out=' + site], { stdio: 'inherit' });
const read = f => fs.readFileSync(path.join(site, f), 'utf8'), write = (f, t) => fs.writeFileSync(path.join(site, f), t);

// The chat on every page.
let n = 0; for (const f of fs.readdirSync(site, { recursive: true })) if (f.endsWith('.html')) { const h = read(f); if (h.split('</body>').length !== 2) throw new Error('no single </body> in ' + f); write(f, h.replace('</body>', `<script type="module" src="${f === '404.html' ? '/' : '../'.repeat(f.split(path.sep).length - 1)}feedback/widget.js"></script>\n</body>`)); n++; }
fs.mkdirSync(path.join(site, 'feedback')); for (const f of ['widget.js', 'widget.css', 'list.js', 'list.css']) fs.copyFileSync(path.join(here, f), path.join(site, 'feedback', f)); fs.copyFileSync(path.join(here, 'list.html'), path.join(site, 'feedback/index.html'));

// The rules of _headers and _redirects, in the way Azure reads them. "auto" gives folders their slash and leaves files alone; "always" would break every file.
const blocks = {}; let at; for (const l of read('_headers').split('\n')) if (l.trim()) { if (!l.startsWith(' ')) blocks[(at = l.trim())] = {}; else if (!l.trim().startsWith('!')) { const i = l.indexOf(': '); blocks[at][l.slice(0, i).trim()] = l.slice(i + 2); } }
const { '/*': every, ...some } = blocks, routes = read('_redirects').split('\n').map(l => l.split(/\s+/)).filter(p => p[1] && p[0].startsWith('/') && !p[0].endsWith('/')).map(([route, redirect, code]) => ({ route, redirect, statusCode: Number(code ?? 302) }));
for (const [route, { 'X-Robots-Tag': _, ...headers }] of Object.entries(some)) if (Object.keys(headers).length) routes.push({ route, headers });
write('staticwebapp.config.json', JSON.stringify({ trailingSlash: 'auto', routes, responseOverrides: { 404: { rewrite: '/404.html' } }, globalHeaders: { ...every, 'X-Robots-Tag': 'noindex, nofollow' }, platform: { apiRuntime: 'node:22' }, mimeTypes: { '.bin': 'application/octet-stream', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.webp': 'image/webp', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8' } }, null, 1));
write('robots.txt', 'User-agent: *\nDisallow: /\n'); for (const f of ['_headers', '_redirects', '.assetsignore', 'README.md', 'sitemap.xml', 'llms.txt']) fs.rmSync(path.join(site, f), { force: true });

// The function behind it, in one file.
await build({ entryPoints: [path.join(here, 'azure.js')], outfile: path.join(api, 'index.js'), bundle: true, platform: 'node', target: 'node22', format: 'cjs', external: ['@azure/functions-core'], legalComments: 'none', logLevel: 'warning' });
fs.writeFileSync(path.join(api, 'package.json'), JSON.stringify({ name: 'feedback', version: '1.0.0', main: 'index.js' })); fs.writeFileSync(path.join(api, 'host.json'), JSON.stringify({ version: '2.0', extensionBundle: { id: 'Microsoft.Azure.Functions.ExtensionBundle', version: '[4.*, 5.0.0)' } }));
console.log(`${n} pages with the chat, in ${out}`);
