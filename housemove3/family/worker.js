// HouseMove's family service: it passes sealed records and photos between the phones of a move.
//
// Everything a phone sends is locked on the phone with a key that travels only in the family's link (after the #, which
// browsers never send). This service sees random names, sizes and times, and can open nothing. One Durable Object holds
// one move. README.md has the API; Family.kt is the phone's side.
import { DurableObject } from 'cloudflare:workers'

const MAX_MOVES = 40 // on this whole service: it is one family's, and nobody needs an account to start a move
const MAX_BYTES = 900 * 1024 * 1024 // one move
const MAX_RECORDS = 20_000
const MAX_RECORD = 64 * 1024
const MAX_PHOTO = 1_900_000 // a row of the database holds 2 MB
const PAGE = 400
const QUIET_DAYS = 200 // a move nobody has opened for this long is deleted

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
const no = (status, why) => json({ error: why }, status)
const ID = /^[A-Za-z0-9_-]{22}$/
const KEY = /^[A-Za-z0-9_-]{22}$/

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const [, v, id, what, key] = url.pathname.split('/')
    if (v !== 'v1') return page(url, env)
    if (!ID.test(id || '')) return no(400, 'which move?')
    const auth = (request.headers.get('authorization') || '').match(/^Bearer ([A-Za-z0-9_-]{43})$/)
    if (!auth) return no(401, 'no key')
    const move = env.MOVES.get(env.MOVES.idFromName(id))
    if (request.method === 'PUT' && !what) {
      const register = env.MOVES.get(env.MOVES.idFromName('*'))
      return move.fetch(new Request(url, { method: 'PUT', headers: { 'x-do': 'open', 'x-auth': auth[1], 'x-room': (await register.admit(id)) ? '1' : '0' } }))
    }
    const headers = new Headers(request.headers)
    headers.delete('authorization'); headers.set('x-auth', auth[1]); headers.set('x-do', what || ''); headers.set('x-key', key || '')
    const answer = await move.fetch(new Request(request, { headers }))
    if (request.method === 'DELETE' && !what && answer.status === 200) await env.MOVES.get(env.MOVES.idFromName('*')).forget(id)
    return answer
  },
}

export class Move extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    this.env = env
    this.tables()
  }

  tables() {
    this.sql.exec(`CREATE TABLE IF NOT EXISTS about (k TEXT PRIMARY KEY, v);
      CREATE TABLE IF NOT EXISTS record (k TEXT PRIMARY KEY, seq INTEGER NOT NULL, b TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS by_seq ON record (seq);
      CREATE TABLE IF NOT EXISTS photo (k TEXT PRIMARY KEY, n INTEGER NOT NULL, b BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS moves (id TEXT PRIMARY KEY, at INTEGER NOT NULL);`)
  }
  about(k, otherwise = null) { const r = this.sql.exec('SELECT v FROM about WHERE k = ?', k).toArray()[0]; return r ? r.v : otherwise }
  set(k, v) { this.sql.exec('INSERT INTO about (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, v) }

  // The list of moves, in the object named "*": only their ids, to keep strangers from filling the service.
  admit(id) {
    if (this.sql.exec('SELECT 1 FROM moves WHERE id = ?', id).toArray().length) return true
    if (this.sql.exec('SELECT COUNT(*) AS n FROM moves').one().n >= MAX_MOVES) return false
    this.sql.exec('INSERT INTO moves (id, at) VALUES (?, ?)', id, Date.now())
    return true
  }
  forget(id) { this.sql.exec('DELETE FROM moves WHERE id = ?', id) }

  async fetch(request) {
    const what = request.headers.get('x-do'), given = await hash(request.headers.get('x-auth')), kept = this.about('auth')
    if (what === 'open') {
      if (kept === null) {
        if (request.headers.get('x-room') !== '1') return no(507, 'the service is full')
        this.set('auth', given); this.set('seq', 0); this.set('number', 0); this.set('phones', 0); this.set('id', new URL(request.url).pathname.split('/')[2])
        await this.touch()
        return json({ made: true }, 201)
      }
      return same(kept, given) ? json({ made: false }) : no(403, 'another key')
    }
    if (kept === null) return no(404, 'no such move')
    if (!same(kept, given)) return no(403, 'another key')
    await this.touch()
    const key = request.headers.get('x-key')
    if (what === 'sync' && request.method === 'POST') return this.sync(await request.json())
    if (what === 'numbers' && request.method === 'POST') return this.numbers(await request.json())
    if (what === 'photo' && KEY.test(key)) return request.method === 'PUT' ? this.keep(key, await request.arrayBuffer()) : this.give(key)
    if (what === 'live' && request.headers.get('upgrade') === 'websocket') {
      const [theirs, mine] = Object.values(new WebSocketPair())
      this.ctx.acceptWebSocket(mine) // the object may sleep while the phones listen
      return new Response(null, { status: 101, webSocket: theirs })
    }
    if (what === '' && request.method === 'DELETE') {
      for (const s of this.ctx.getWebSockets()) s.close(4004, 'deleted')
      await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); this.tables()
      return json({ deleted: true })
    }
    return no(404, 'what?')
  }

  // Takes in what a phone changed and gives back what it has not seen. A record is taken only when the phone had seen its
  // latest version ("base"); otherwise the phone gets that version, puts the two together and sends it again.
  sync({ since = 0, put = [] }) {
    if (!Array.isArray(put) || put.length > PAGE || !Number.isInteger(since)) return no(400, 'not a sync')
    let seq = this.about('seq')
    if (since > seq) since = 0 // the phone knows more than this store: it was wiped and started again
    const took = {}
    this.ctx.storage.transactionSync(() => {
      let count = this.sql.exec('SELECT COUNT(*) AS n FROM record').one().n
      for (const { k, b, base = 0 } of put) {
        if (!KEY.test(k) || typeof b !== 'string' || b.length > MAX_RECORD) continue
        const now = this.sql.exec('SELECT seq FROM record WHERE k = ?', k).toArray()[0]
        if ((now ? now.seq : 0) !== base || (!now && ++count > MAX_RECORDS)) continue
        this.sql.exec('INSERT INTO record (k, seq, b) VALUES (?, ?, ?) ON CONFLICT (k) DO UPDATE SET seq = excluded.seq, b = excluded.b', k, ++seq, b)
        took[k] = seq
      }
      this.set('seq', seq)
    })
    const rows = this.sql.exec('SELECT k, seq, b FROM record WHERE seq > ? ORDER BY seq LIMIT ?', since, PAGE + 1).toArray()
    const more = rows.length > PAGE
    if (more) rows.pop()
    if (Object.keys(took).length) this.tell({ seq })
    return json({ seq: more ? rows[rows.length - 1].seq : seq, more, took, records: rows.filter(r => took[r.k] !== r.seq) })
  }

  // Numbers no other phone will use, so that two phones without signal never write the same one on a box.
  numbers({ count = 0, atLeast = 0, phone = false }) {
    if (![count, atLeast].every(n => Number.isInteger(n) && n >= 0 && n <= 9999) || count > 50) return no(400, 'not numbers')
    const from = Math.max(this.about('number'), atLeast)
    this.set('number', from + count)
    let index = 0
    if (phone) { index = this.about('phones') + 1; this.set('phones', index) }
    return json({ from: from + 1, count, phone: index })
  }

  keep(k, b) {
    if (!b.byteLength || b.byteLength > MAX_PHOTO) return no(413, 'too large')
    if (this.ctx.storage.sql.databaseSize + b.byteLength > MAX_BYTES) return no(507, 'this move is full')
    const old = this.sql.exec('SELECT n FROM photo WHERE k = ?', k).toArray()[0]
    if (!old) { this.sql.exec('INSERT INTO photo (k, n, b) VALUES (?, ?, ?)', k, b.byteLength, b); this.tell({ photo: k }) }
    return json({ kept: true })
  }
  give(k) {
    const r = this.sql.exec('SELECT b FROM photo WHERE k = ?', k).toArray()[0]
    return r ? new Response(r.b, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' } }) : no(404, 'not here yet')
  }

  tell(what) { const s = JSON.stringify(what); for (const w of this.ctx.getWebSockets()) { try { w.send(s) } catch { /* it has gone */ } } }
  webSocketMessage(w, m) { if (m === 'ping') w.send('pong') }
  webSocketClose(w, code) { try { w.close(code >= 3000 ? code : 1000) } catch { /* closed already */ } }

  // Deleted when nobody has used it for a long time. Written at most once a day.
  async touch() {
    const today = Math.floor(Date.now() / 86_400_000)
    if (this.about('day') === today) return
    this.set('day', today)
    await this.ctx.storage.setAlarm(Date.now() + QUIET_DAYS * 86_400_000)
  }
  async alarm() {
    const id = this.about('id')
    await this.ctx.storage.deleteAll(); this.tables()
    if (id) await this.env.MOVES.get(this.env.MOVES.idFromName('*')).forget(id)
  }
}

async function hash(s) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s || '')))].map(b => b.toString(16).padStart(2, '0')).join('') }
function same(a, b) { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length); return d === 0 }

// ---- what a person sees who opens the link in a browser ----------------------------------------------------------

function page(url, env) {
  if (url.pathname === '/.well-known/assetlinks.json') return json([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'app.housemove3', sha256_cert_fingerprints: [env.CERT] } }])
  if (url.pathname !== '/') return no(404, 'nothing here')
  const nonce = crypto.randomUUID().replace(/-/g, '')
  return new Response(PAGE_HTML.replaceAll('NONCE', nonce).replaceAll('APP_URL', env.APP_URL), { headers: {
    'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'x-robots-tag': 'noindex',
    'content-security-policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; img-src data:; base-uri 'none'; form-action 'none'`,
  } })
}

const PAGE_HTML = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Join the move</title>
<style nonce="NONCE">
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#fff;color:#121314;font:18px/1.45 "Barlow","Segoe UI",Roboto,system-ui,sans-serif}
.side{background:repeating-linear-gradient(90deg,#c4925a22 0 1px,#0000 1px 7px),linear-gradient(#e2b781,#ce9c64 60%,#c08f57);padding:0 22px 34px;border-bottom:4px solid #a87842;box-shadow:0 10px 18px #0003}
.in{max-width:560px;margin:0 auto}h1{font:800 46px/1.02 "Barlow Condensed","Roboto Condensed","Arial Narrow",Impact,sans-serif;margin:0;padding-top:30px}.side p{margin:12px 0 0;font-size:19px}
ol{list-style:none;margin:0;padding:30px 22px 40px}li{display:grid;grid-template-columns:56px 1fr;gap:16px;align-items:start;padding-bottom:28px}
.n{width:56px;height:56px;border-radius:4px;background:linear-gradient(#0000 22%,#ffc72c 22% 78%,#0000 78%),#ce9c64;display:grid;place-items:center;font:800 32px/1 "Barlow Condensed","Roboto Condensed","Arial Narrow",sans-serif}
b{font:700 25px/1.1 "Barlow Condensed","Roboto Condensed","Arial Narrow",sans-serif;display:block;padding-top:4px}
a{display:block;text-align:center;background:#121314;color:#fff;text-decoration:none;font:700 24px/1.1 "Barlow Condensed","Roboto Condensed","Arial Narrow",sans-serif;padding:18px;border-radius:14px;margin-top:12px}a.two{background:none;color:#121314;box-shadow:inset 0 0 0 2px #121314}
.small{color:#55585c;font-size:16px}
@media(prefers-color-scheme:dark){body{background:#131416;color:#f4f4f2}.side{color:#121314}a{background:#f4f4f2;color:#121314}a.two{color:#f4f4f2;box-shadow:inset 0 0 0 2px #f4f4f2}.n{color:#121314}.small{color:#b0b3b7}}
</style></head><body><div class="side"><div class="in"><h1 id="h">You’re invited to pack</h1><p id="p">Someone in your family is moving house with HouseMove 3 and shared their boxes with you.</p></div></div>
<ol class="in" id="steps"><li><span class="n">1</span><span><b>Get the app</b>Skip this if you have HouseMove 3 already.<a class="two" href="APP_URL">Download for Android</a></span></li>
<li><span class="n">2</span><span><b>Come back here and join</b>Your phone opens the move with all its boxes.<a id="open" href="#">Join the move</a></span></li>
<li><span></span><span class="small">Whoever has this link can see and change the boxes, so keep it in the family. This page cannot read them: the key stays in the link on your phone.</span></li></ol>
<script nonce="NONCE">
var k=location.hash.slice(1);
if(/^[A-Za-z0-9_-]{43}$/.test(k))document.getElementById('open').href='housemove3://join/'+location.host+'/'+k;
else{document.getElementById('h').textContent='This link is not whole';document.getElementById('p').textContent='Part of it got lost on the way. Ask for it again, and open it by tapping it rather than typing it.';document.getElementById('steps').remove()}
</script></body></html>`
