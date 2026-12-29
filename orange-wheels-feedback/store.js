// Where the feedback is kept: one Azure table, or this computer's memory for tests.
// A row: { pk, rk, ...values }. put() gives back the row's new tag, or false when somebody else changed the row in the meantime.
import { createHmac } from 'node:crypto';

export function memory() {
  const rows = new Map(); let n = 0;
  return {
    async get(pk, rk) { const r = rows.get(pk + '|' + rk); return r && structuredClone(r); },
    async put(row) { const at = row.pk + '|' + row.rk; if (rows.get(at)?.tag !== row.tag) return false; const tag = String(++n); rows.set(at, { ...structuredClone(row), tag }); return tag; },
    async list(pk) { return [...rows.values()].filter(r => r.pk === pk).map(r => structuredClone(r)); },
  };
}

export function azureTable(connection, table = 'feedback') {
  const c = Object.fromEntries(connection.split(';').filter(Boolean).map(p => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]));
  const base = c.TableEndpoint?.replace(/\/$/, '') ?? `https://${c.AccountName}.table.${c.EndpointSuffix ?? 'core.windows.net'}`, inPath = new URL(base).pathname.replace(/\/$/, ''), key = Buffer.from(c.AccountKey, 'base64');
  const call = async (method, path, query = '', { body, tag } = {}) => {
    const date = new Date().toUTCString(), sign = createHmac('sha256', key).update(`${date}\n/${c.AccountName}${inPath}/${path}`).digest('base64');
    return fetch(`${base}/${path}${query}`, { method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(8000), headers: {
      'x-ms-date': date, 'x-ms-version': '2019-02-02', authorization: `SharedKeyLite ${c.AccountName}:${sign}`, accept: 'application/json;odata=nometadata', dataserviceversion: '3.0;NetFx',
      ...(body && { 'content-type': 'application/json' }), ...(tag && { 'if-match': tag }) } });
  };
  const fail = async r => { throw new Error(`table ${r.status} ${(await r.text()).slice(0, 200)}`); };
  const at = (pk, rk) => `${table}(PartitionKey='${encodeURIComponent(pk)}',RowKey='${encodeURIComponent(rk)}')`;
  const out = ({ PartitionKey, RowKey, Timestamp, ...rest }, tag) => ({ ...rest, pk: PartitionKey, rk: RowKey, tag });
  let ready; const open = () => (ready ??= call('POST', 'Tables', '', { body: { TableName: table } }).then(r => (r.ok || r.status === 409 ? true : fail(r))).catch(e => { ready = undefined; throw e; }));
  return {
    async get(pk, rk) { await open(); const r = await call('GET', at(pk, rk)); if (r.status === 404) return; if (!r.ok) await fail(r); return out(await r.json(), r.headers.get('etag')); },
    async put({ pk, rk, tag, ...rest }) {
      await open(); const body = { PartitionKey: pk, RowKey: rk, ...rest }, r = tag ? await call('PUT', at(pk, rk), '', { body, tag }) : await call('POST', table, '', { body });
      if (r.status === 409 || r.status === 412) return false; if (!r.ok) await fail(r); return r.headers.get('etag');
    },
    async list(pk) {
      await open(); const rows = []; let next = '';
      do { const r = await call('GET', `${table}()`, `?$filter=${encodeURIComponent(`PartitionKey eq '${pk}'`)}${next}`); if (!r.ok) await fail(r); rows.push(...(await r.json()).value.map(x => out(x)));
        const p = r.headers.get('x-ms-continuation-nextpartitionkey'), k = r.headers.get('x-ms-continuation-nextrowkey'); next = p ? `&NextPartitionKey=${encodeURIComponent(p)}&NextRowKey=${encodeURIComponent(k ?? '')}` : ''; } while (next);
      return rows;
    },
  };
}
