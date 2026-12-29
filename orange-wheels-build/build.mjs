// Makes the pages of the website from data.mjs and pages.mjs. The website itself needs no build step: what this writes is
// plain HTML, kept in the repository. Run it after every change here:
//   node orange-wheels-build/build.mjs
// For a preview that can be clicked through without the server: --out=folder --demo. It writes a copy, with made-up
// payments, clearly marked, and links that also work from a folder on disk.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto'; import * as data from './data.mjs'; import { pages, home } from './pages.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SITE = path.join(HERE, '../orange-wheels');
const flag = name => process.argv.find(a => a === `--${name}` || a.startsWith(`--${name}=`))?.split('=')[1] ?? process.argv.includes(`--${name}`);
const out = flag('out') || SITE, demo = Boolean(flag('demo')), on = data.PASSES.on || demo;
if (out !== SITE) fs.cpSync(SITE, out, { recursive: true });
const write = (file, text) => { const f = path.join(out, file); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text.replace(/[ \t]+$/gm, '')); };

// Links between pages are written as "/prices/" in pages.mjs, and made relative here, so that the site also works in a folder.
const relative = (html, file) => {
  const up = '../'.repeat(file.split('/').length - 1);
  return html.replace(/(href|src|srcset|data-root)="\/(?!\/)([^"]*)"/g, (_, kind, to) => {
    return `${kind}="${to.replace(/(^|, )\/?/g, (_, gap) => gap + up) || './'}"`;
  }).replace(/href="((?:\.{1,2}\/)*(?:[a-z0-9-]+\/)*)(#[^"]*)?"/g, (all, where, mark = '') => (demo && where ? `href="${where.replace(/^\.\//, '')}index.html${mark}"` : all)); // From a folder on disk, the file has to be named.
};

const js = v => JSON.stringify(v, null, 2);
write('js/data.js', `// Made by orange-wheels-build/build.mjs from data.mjs. Do not edit here.
export const BRANCHES = ${js(data.BRANCHES)};
export const PASS = ${js({ ahead: data.PASSES.ahead, most: data.PASSES.most, items: data.PLAY.filter(p => p.pass) })};
export const PARTY = ${js({ from: data.PARTY.from, most: data.PARTY.most, notice: data.PARTY.notice, ahead: data.PARTY.ahead, weekend: data.PARTY.weekend, packages: data.PARTY.packages, themes: data.PARTY.themes, extras: data.PARTY.extras })};
`);
if (demo) write('js/config.js', fs.readFileSync(path.join(SITE, 'js/config.js'), 'utf8').replace('demo: false', 'demo: true'));

const all = pages(data, { on, demo });
for (const p of all) write(p.file, p.anywhere && !demo ? p.html : relative(p.html, p.file));
write('index.html', relative(home(data, fs.readFileSync(path.join(SITE, 'index.html'), 'utf8'), { on, demo }), 'index.html'));

// For search engines and AI assistants
const { SITE: S, BRANCHES, PLAY, DROP, WORKSHOP, MEMBERSHIP, PARTY, FAQ, ROOMS, EVENTS, AGES } = data, url = p => S.url + '/' + p.file.replace(/index\.html$/, ''), listed = all.filter(p => p.list);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[{ file: 'index.html' }, ...listed].map(p => `  <url><loc>${url(p)}</loc><lastmod>${S.updated}</lastmod></url>`).join('\n')}\n</urlset>\n`);
const text = t => t.replace(/&nbsp;/g, ' ').replace(/<[^>]+>/g, '');
write('llms.txt', `# ${S.name}

> Indoor play areas for children from ${AGES} in the United Arab Emirates. Twelve locations: four in Abu Dhabi, seven in Dubai and one in Sharjah. No booking is needed to play. Phone 800 ORANGE (${S.phoneDigits}), WhatsApp +${S.whatsapp}.

Facts on this page were last checked on ${S.updated}. Prices are in UAE dirhams (AED).

## Prices

- Stay N Play, with a parent there: ${PLAY.map(p => `${p.name.toLowerCase()} AED ${p.price}`).join('; ')}.
- Drop N Shop, where our staff look after the child: ${DROP.map(p => `${p.name.toLowerCase()} AED ${p.price}`).join('; ')}. Call first about the arrangements for the child's age.
- Workshops: two hours AED ${WORKSHOP.alone}, or AED ${WORKSHOP.meal} with a meal.
- Orange Club membership: AED ${MEMBERSHIP.price} a month for one child. ${MEMBERSHIP.gives.join('. ')}.

## Locations and opening hours

${BRANCHES.map(b => `- [${b.name}, ${b.city}](${S.url}/locations/${b.id}/): ${b.where}. ${data.sayHours(b.hours).join('; ')}.`).join('\n')}

## What is inside

${ROOMS.map(([a, b]) => `- ${a}: ${b}`).join('\n')}

Every branch is laid out a little differently.

## Birthday parties

- Every package includes: ${PARTY.includes.map(t => t.toLowerCase()).join('; ')}.
- Packages: ${PARTY.packages.map(p => `${p.name} (${p.line.replace(/\.$/, '').toLowerCase()}${p.price ? `, AED ${p.price.weekday} per child on weekdays and ${p.price.weekend} at weekends` : ''})`).join('; ')}. They start at ${PARTY.from} children.
- Themes: ${PARTY.themes.map(t => t.name).join(', ')}.
- Extra: ${PARTY.extras.map(x => `${x.name.toLowerCase()} AED ${x.price}`).join('; ')}.
- [Send a request](${S.url}/birthdays/book/). It is a request: the date is only booked once the branch has confirmed it and received the deposit.

## Questions

${FAQ.filter(f => on || f[2] !== 'pass').map(([q, a]) => `### ${q}\n\n${a}`).join('\n\n')}

## Pages

${listed.map(p => `- [${p.name}](${url(p)}): ${p.about}`).join('\n')}
`);
write('robots.txt', `# Everyone is welcome, and so are the crawlers of search engines and AI assistants.
User-agent: *
Allow: /
Disallow: /api/
Disallow: /staff/
Disallow: /passes/my/

# Named as well, because some of them only look for their own name.
${['OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'Claude-SearchBot', 'Claude-User', 'ClaudeBot', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot', 'Applebot-Extended', 'Bingbot', 'Amazonbot', 'meta-externalagent', 'DuckAssistBot', 'MistralAI-User'].map(b => `User-agent: ${b}`).join('\n')}
Allow: /
Disallow: /api/
Disallow: /staff/
Disallow: /passes/my/

Sitemap: ${S.url}/sitemap.xml
`);
// For the host (Cloudflare and Netlify read these two files). Scripts may only come from us, from the tags in js/config.js,
// and the few lines inside the pages that are known by their fingerprint.
const inline = new Set([...all.map(p => p.html), fs.readFileSync(path.join(out, 'index.html'), 'utf8')].flatMap(h => [...h.matchAll(/<script>([^]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)));
const google = 'https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.g.doubleclick.net https://www.google.com', adverts = 'https://connect.facebook.net https://www.facebook.com https://analytics.tiktok.com https://sc-static.net https://tr.snapchat.com';
write('_headers', `/*
  Content-Security-Policy: default-src 'self'; script-src 'self' ${[...inline].join(' ')} https://www.googletagmanager.com https://connect.facebook.net https://analytics.tiktok.com https://sc-static.net; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: ${google} ${adverts}; connect-src 'self' ${google} ${adverts}; font-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; frame-src https://tr.snapchat.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=(self)
/media/*
  Cache-Control: public, max-age=604800, stale-while-revalidate=2592000
/assets/*
  Cache-Control: public, max-age=604800, stale-while-revalidate=2592000
/staff/*
  X-Robots-Tag: noindex
/passes/my/*
  X-Robots-Tag: noindex
  Referrer-Policy: no-referrer
`);
write('_redirects', `# The addresses of the old website, so that links, search results and QR codes out there keep working.
${Object.entries(data.MOVED).map(([a, b]) => `${a} ${b} 301`).join('\n')}
`);
console.log(`${all.length + 1} pages${demo ? ', demo' : ''}, ${listed.length + 1} of them for search engines, in ${path.relative(process.cwd(), out) || '.'}`);
