// Writes the pages of the website from the content (orange-wheels/admin/make/content.js) and the templates next to it.
// What this writes is plain HTML, kept in the repository. Run it after every change to those files:
//   node orange-wheels-build/build.mjs
// For a preview that can be clicked through without the server: --out=folder --demo. It writes a copy with made-up payments
// and links that also work from a folder on disk.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createHash } from 'node:crypto';
import { CONTENT, MOVED } from '../orange-wheels/admin/make/content.js'; import { files } from '../orange-wheels/admin/make/files.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SITE = path.join(HERE, '../orange-wheels');
const flag = name => process.argv.find(a => a === `--${name}` || a.startsWith(`--${name}=`))?.split('=')[1] ?? process.argv.includes(`--${name}`);
const out = flag('out') || SITE, demo = Boolean(flag('demo'));
if (out !== SITE) fs.cpSync(SITE, out, { recursive: true });
const write = (file, text) => { const f = path.join(out, file); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text.replace(/[ \t]+$/gm, '')); };
const read = file => fs.readFileSync(path.join(SITE, file), 'utf8'), print = text => createHash('sha256').update(text).digest();

const made = files(CONTENT, read('index.html'), { demo });
for (const [file, text] of Object.entries(made)) write(file, text);
write('ar/passes/my/sw.js', read('passes/my/sw.js')); // Each language keeps its own page for when there is no signal.
// The templates' own fingerprint. The server makes its pages again when it changes.
const stamp = `// Written by orange-wheels-build/build.mjs.\nexport const STAMP = '${print(['admin/make/pages.js', 'admin/make/files.js', 'js/hours.js'].map(read).join('') + read('index.html').replace(/<!-- made: ([\w-]+) -->[^]*?<!-- \/made -->/g, '')).toString('hex').slice(0, 12)}';\n`;

// Everyone is welcome, and so are the crawlers of search engines and AI assistants. The desk, the passes and the control
// room say "noindex" themselves. They are not named here: a crawler that may not look would never read that.
const bots = ['OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'Claude-SearchBot', 'Claude-User', 'ClaudeBot', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot', 'Applebot-Extended', 'Bingbot', 'Amazonbot', 'meta-externalagent', 'DuckAssistBot', 'MistralAI-User'];
write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /api/\n\n# Named as well, because some of them only look for their own name.\n${bots.map(b => `User-agent: ${b}`).join('\n')}\nAllow: /\nDisallow: /api/\n\nSitemap: ${CONTENT.SITE.url}/sitemap.xml\n`);

// For the host (Cloudflare and Netlify read these two files). Scripts may only come from us, from the marketing tags, and
// the few lines inside the pages that are known by their fingerprint.
const inline = new Set(Object.values(made).flatMap(h => [...h.matchAll(/<script(?: data-turn)?>([^]*?)<\/script>/g)].map(m => `'sha256-${print(m[1]).toString('base64')}'`)));
const scripts = 'https://www.googletagmanager.com https://googleads.g.doubleclick.net https://www.googleadservices.com https://connect.facebook.net https://analytics.tiktok.com https://sc-static.net https://tr.snapchat.com';
const calls = 'https://www.googletagmanager.com https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://*.g.doubleclick.net https://www.googleadservices.com https://pagead2.googlesyndication.com https://google.com https://www.google.com https://www.google.ae https://connect.facebook.net https://www.facebook.com https://analytics.tiktok.com https://sc-static.net https://tr.snapchat.com';
const policy = `default-src 'self'; script-src 'self' ${[...inline].join(' ')} ${scripts}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: ${calls}; connect-src 'self' ${calls}; font-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; frame-src 'self' https://tr.snapchat.com https://td.doubleclick.net https://www.googletagmanager.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'`;
// The control room has the names of parents in it. No marketing tag gets anywhere near it.
const inside = `default-src 'self'; script-src 'self' ${[...inline].join(' ')}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://login.microsoftonline.com; font-src 'self'; media-src 'self' blob:; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`;
if (policy.length > 1900) throw new Error('The security line is too long for Cloudflare: ' + policy.length);
// The server sends the same with the pages it makes.
write('admin/make/stamp.js', `${stamp}export const HEADERS = ${JSON.stringify({ 'content-security-policy': policy, 'strict-transport-security': 'max-age=31536000', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'permissions-policy': 'camera=(self), microphone=(), geolocation=(self), payment=(self)' }, null, 2)};\n`);
write('_headers', `/*
  Content-Security-Policy: ${policy}
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(self), microphone=(), geolocation=(self), payment=(self)
/media/*
  Cache-Control: public, max-age=604800, stale-while-revalidate=2592000
/assets/*
  Cache-Control: public, max-age=604800, stale-while-revalidate=2592000
/staff/*
  X-Robots-Tag: noindex
/admin/*
  X-Robots-Tag: noindex
  ! Content-Security-Policy
  Content-Security-Policy: ${inside}
/passes/my/*
  X-Robots-Tag: noindex
/ar/passes/my/*
  X-Robots-Tag: noindex
`);
// Every old address in the ways people write it: with and without a slash at the end.
write('_redirects', `# The addresses of the old website, so that links, search results and QR codes out there keep working.\n${Object.entries(MOVED).flatMap(([a, b]) => [`${a} ${b} 301`, `${a}/ ${b} 301`]).join('\n')}\n`);
write('.assetsignore', '_worker.js\n.assetsignore\nREADME.md\n');
console.log(`${Object.keys(made).filter(f => f.endsWith('.html')).length} pages${demo ? ', demo' : ''}, in ${path.relative(process.cwd(), out) || '.'}`);
