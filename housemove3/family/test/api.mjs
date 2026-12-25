// The service's API, against a running one: node test/api.mjs [http://127.0.0.1:8799]
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
const at = process.argv[2] || 'http://127.0.0.1:8799'
const b64 = n => randomBytes(n).toString('base64url')
const id = b64(16), auth = b64(32), other = b64(32), k1 = b64(16), k2 = b64(16)
const call = async (method, path, body, key = auth) => {
  const r = await fetch(`${at}/v1/${id}${path}`, { method, headers: { authorization: `Bearer ${key}` }, body: body instanceof Uint8Array ? body : body && JSON.stringify(body) })
  return { status: r.status, body: (r.headers.get('content-type') || '').includes('json') ? await r.json() : new Uint8Array(await r.arrayBuffer()) }
}
assert.equal((await call('POST', '/sync', {})).status, 404)
assert.equal((await call('PUT', '')).status, 201)
assert.equal((await call('PUT', '')).status, 200)
assert.equal((await call('PUT', '', null, other)).status, 403)
assert.equal((await call('POST', '/sync', {}, other)).status, 403)
assert.equal((await fetch(`${at}/v1/${id}/sync`, { method: 'POST' })).status, 401)
assert.equal((await fetch(`${at}/v1/short/sync`, { method: 'POST' })).status, 400)

const heard = []
const live = new WebSocket(`${at.replace('http', 'ws')}/v1/${id}/live`, { headers: { authorization: `Bearer ${auth}` } })
await new Promise((ok, no) => { live.onopen = ok; live.onerror = no; live.onmessage = m => heard.push(m.data) })

let r = (await call('POST', '/sync', { since: 0, put: [{ k: k1, b: 'one' }, { k: k2, b: 'two' }] })).body
assert.deepEqual([r.seq, r.took[k1], r.took[k2], r.records.length], [2, 1, 2, 0])
r = (await call('POST', '/sync', { since: 0 })).body
assert.deepEqual(r.records.map(x => x.b), ['one', 'two'])
r = (await call('POST', '/sync', { since: 2, put: [{ k: k1, b: 'late', base: 0 }] })).body // it had not seen the first: refused
assert.deepEqual([r.took, r.records], [{}, []])
r = (await call('POST', '/sync', { since: 0, put: [{ k: k1, b: 'later', base: 1 }] })).body
assert.deepEqual([r.took[k1], r.records.map(x => x.b)], [3, ['two']])
r = (await call('POST', '/sync', { since: 99 })).body
assert.equal(r.records.length, 2)
for (const bad of [{ put: 'x' }, { since: 'x' }, { put: Array(401).fill({}) }]) assert.equal((await call('POST', '/sync', bad)).status, 400)

const many = Array.from({ length: 400 }, () => ({ k: b64(16), b: 'x' }))
await call('POST', '/sync', { since: 3, put: many }); await call('POST', '/sync', { since: 3, put: many.map(m => ({ ...m, k: b64(16) })) })
let since = 0, seen = 0, rounds = 0
do { r = (await call('POST', '/sync', { since })).body; since = r.seq; seen += r.records.length; rounds++ } while (r.more)
assert.deepEqual([seen, rounds], [802, 3])

assert.deepEqual((await call('POST', '/numbers', { count: 5, atLeast: 12, phone: true })).body, { from: 13, count: 5, phone: 1 })
assert.deepEqual((await call('POST', '/numbers', { count: 5, phone: true })).body, { from: 18, count: 5, phone: 2 })
assert.equal((await call('POST', '/numbers', { count: 51 })).status, 400)

const photo = new Uint8Array(randomBytes(900_000)), p = b64(16)
assert.equal((await call('GET', `/photo/${p}`)).status, 404)
assert.equal((await call('PUT', `/photo/${p}`, photo)).status, 200)
assert.deepEqual((await call('GET', `/photo/${p}`)).body, photo)
assert.equal((await call('PUT', `/photo/${b64(16)}`, new Uint8Array(1_950_000))).status, 413)
assert.equal((await call('GET', `/photo/${p}`, null, other)).status, 403)

await new Promise(ok => setTimeout(ok, 200))
assert.ok(heard.some(m => JSON.parse(m).seq === 2) && heard.some(m => JSON.parse(m).photo === p), heard.join())
const closed = new Promise(ok => { live.onclose = e => ok(e.code) })
assert.equal((await call('DELETE', '')).status, 200)
assert.equal(await closed, 4004)
assert.equal((await call('POST', '/sync', {})).status, 404)
assert.equal((await call('PUT', '')).status, 201); assert.equal((await call('POST', '/sync', {})).body.seq, 0); await call('DELETE', '')

const page = await fetch(`${at}/`), html = await page.text()
assert.ok(html.includes('housemove3://join/') && page.headers.get('content-security-policy').includes("default-src 'none'"))
assert.equal((await (await fetch(`${at}/.well-known/assetlinks.json`)).json())[0].target.package_name, 'app.housemove3')
console.log('the service does what it should')
