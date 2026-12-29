// The chat itself, as one function from a request to an answer. It knows nothing about Azure.
//   POST { id, text, page, title, lang, device }  one message from a tester, answered with { reply, done }
//   GET  with the header x-code                   everything collected so far
import { createHash, timingSafeEqual } from 'node:crypto';

export const LIMITS = { text: 1000, talk: 14, visitor: 60, day: 3000, claude: 300 }; // The last three are per day. "claude" keeps the costs in check.
const SAY = {
  en: { hello: 'Hi! What would you change or improve on this website? Something that was unclear, broken or missing is just as useful as something you liked.', more: 'Thank you, that’s saved. What would you have expected instead, or how should it be?', else: 'Got it, that’s saved too. Is there anything else you would change?', on: 'Saved, thank you. You can add more whenever you like.', full: 'Thank you, all of it is saved. To tell us more, please start a new chat.' },
  ar: { hello: 'أهلًا! ما الذي تودّون تغييره أو تحسينه في هذا الموقع؟ يفيدنا ما لم يكن واضحًا أو لم يعمل أو كان ناقصًا، تمامًا كما يفيدنا ما أعجبكم.', more: 'شكرًا، حفظنا ملاحظتكم. ماذا كنتم تتوقعون بدلًا من ذلك، أو كيف ينبغي أن يكون؟', else: 'وصلت، وحفظناها أيضًا. هل من شيء آخر تودّون تغييره؟', on: 'حفظناها، شكرًا لكم. يمكنكم إضافة المزيد متى شئتم.', full: 'شكرًا لكم، حفظنا كل شيء. لإضافة المزيد، ابدؤوا محادثة جديدة من فضلكم.' },
};
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, line = (s, most) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, most);
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' } });
const hash = s => createHash('sha256').update(s).digest();

export function chat({ store, talker, code, site, log = console.error, now = () => new Date() }) {
  if (!code || code.length < 20) throw new Error('The code for reading the feedback is missing or too short.');
  // Counts up, and says whether there is still room. Two at once: one of them tries again.
  const room = async (rk, most) => { for (let i = 0; i < 6; i++) { const row = (await store.get('count', rk)) ?? { pk: 'count', rk, n: 0 }; if (row.n >= most) return false; if (await store.put({ ...row, n: row.n + 1 })) return true; await new Promise(r => setTimeout(r, 20 + Math.random() * 80)); } return false; };

  async function hear(req) {
    const from = req.headers.get('origin'); if (from && site && from !== site) return reply({ error: 'elsewhere' }, 403);
    if (Number(req.headers.get('content-length') ?? 0) > 9000) return reply({ error: 'long' }, 413);
    const raw = await req.text(); if (raw.length > 9000) return reply({ error: 'long' }, 413);
    let b; try { b = JSON.parse(raw); } catch { return reply({ error: 'shape' }, 400); }
    const text = typeof b?.text === 'string' ? b.text.trim() : ''; if (!ID.test(b?.id) || !text) return reply({ error: 'shape' }, 400); if (text.length > LIMITS.text) return reply({ error: 'long' }, 413);
    const lang = b.lang === 'ar' ? 'ar' : 'en', say = SAY[lang], at = now().toISOString(), day = at.slice(0, 10), page = line(`${line(b.title, 70)} (${line(b.page, 80)})`, 160);
    const who = hash(`${day} ${code} ${(req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim().replace(/:\d+$/, '')}`).toString('hex').slice(0, 16); // Today's number for this visitor. The address itself is not kept.
    if (!(await room(`${day} ${who}`, LIMITS.visitor)) || !(await room(day, LIMITS.day))) return reply({ error: 'busy' }, 429);

    const row = (await store.get('talk', b.id)) ?? { pk: 'talk', rk: b.id, at, lang, device: line(b.device, 40), says: JSON.stringify([{ me: true, text: say.hello, page }]), items: '[]', by: 'questions' };
    const says = JSON.parse(row.says), mine = says.filter(s => !s.me).length; if (mine >= LIMITS.talk) return reply({ reply: say.full, done: true, full: true });
    says.push({ me: false, text, page, at }); let items = JSON.parse(row.items);
    // Saved first. Whatever happens to the answer, what the person wrote is not lost.
    const tag = await store.put({ ...row, seen: at, says: JSON.stringify(says) }); if (!tag) return reply({ error: 'again' }, 409);
    let answer, by = row.by;
    if (talker && (await room(`${day} claude`, LIMITS.claude))) try { answer = await talker({ lang, device: row.device, says }); items = answer.items; by = 'claude'; } catch (err) { log('claude: ' + (err.status ?? '') + ' ' + (err.error?.error?.type ?? err.message)); }
    if (!answer) { const all = says.filter(s => !s.me); answer = { reply: [say.more, say.else][mine] ?? say.on, done: false }; if (by !== 'claude') items = [{ kind: 'note', title: line(all[0].text, 90), detail: all.map(s => s.text).join('\n').slice(0, 4000), page: all[0].page }]; }
    says.push({ me: true, text: answer.reply, page, at });
    await store.put({ ...row, tag, seen: at, by, says: JSON.stringify(says), items: JSON.stringify(items) });
    return reply({ reply: answer.reply, done: answer.done });
  }

  async function read(req) {
    if (!timingSafeEqual(hash(req.headers.get('x-code') ?? ''), hash(code))) return reply({ error: 'code' }, 401);
    const talks = (await store.list('talk')).map(t => ({ id: t.rk, at: t.at, seen: t.seen, lang: t.lang, device: t.device, by: t.by, says: JSON.parse(t.says), items: JSON.parse(t.items) })).sort((a, b) => b.seen.localeCompare(a.seen));
    return reply({ talks });
  }

  return async req => { try { return req.method === 'POST' ? await hear(req) : req.method === 'GET' ? await read(req) : reply({ error: 'method' }, 405); } catch (err) { log('feedback: ' + err.message); return reply({ error: 'down' }, 503); } };
}
