// "Feedback" on the edge of every page of the test website, and the chat that opens from it. The chat goes along from page to page.
const ar = document.documentElement.lang === 'ar', here = new URL('.', import.meta.url), KEY = 'ow-feedback', MOST = 1000;
const T = ar ? { tab: 'رأيكم', name: 'رأيكم في الموقع', about: 'مساعد آلي يسجّل ملاحظاتكم لفريق أورنج ويلس. رجاءً لا تكتبوا بيانات شخصية.', hello: 'أهلًا! ما الذي تودّون تغييره أو تحسينه في هذا الموقع؟ يفيدنا ما لم يكن واضحًا أو لم يعمل أو كان ناقصًا، تمامًا كما يفيدنا ما أعجبكم.', field: 'رسالتكم', send: 'إرسال', close: 'إغلاق', fresh: 'محادثة جديدة', wait: 'يكتب الآن', off: 'لم تصل الرسالة. تحققوا من الاتصال ثم أرسلوها مرة أخرى.', busy: 'وصلتنا رسائل كثيرة اليوم. جرّبوا غدًا من فضلكم.' }
  : { tab: 'Feedback', name: 'Your feedback', about: 'An automatic assistant writes down your feedback for the Orange Wheels team. Please leave out personal details.', hello: 'Hi! What would you change or improve on this website? Something that was unclear, broken or missing is just as useful as something you liked.', field: 'Your message', send: 'Send', close: 'Close', fresh: 'New chat', wait: 'Writing', off: 'Your message did not arrive. Check your connection, then send it again.', busy: 'We received a lot of messages today. Please try again tomorrow.' };
const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } }, keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify(talk)); } catch { /* It lasts as long as the page. */ } };
const newTalk = () => ({ id: crypto.randomUUID(), says: [{ me: true, text: T.hello }], open: false, draft: '' });
let talk = load() ?? newTalk(), waiting = false;

const make = (tag, set = {}, ...inside) => { const el = Object.assign(document.createElement(tag), set); el.append(...inside); return el; };
const css = make('link', { rel: 'stylesheet', href: new URL('widget.css', here) });
const tab = make('button', { type: 'button', className: 'fb-tab' }, make('span', { textContent: T.tab })), log = make('div', { className: 'fb-log' }), note = make('p', { className: 'fb-note' });
const field = make('textarea', { id: 'fb-text', rows: 1, maxLength: MOST, enterKeyHint: 'send', placeholder: T.field }), send = make('button', { type: 'submit', className: 'fb-send', textContent: T.send });
const form = make('form', { noValidate: true }, make('label', { htmlFor: 'fb-text', className: 'fb-hide', textContent: T.field }), field, send);
const close = make('button', { type: 'button', className: 'fb-x', textContent: '×' }), fresh = make('button', { type: 'button', className: 'fb-new', textContent: T.fresh });
const box = make('section', { className: 'fb-box', hidden: true }, make('div', { className: 'fb-head' }, make('h2', { id: 'fb-name', textContent: T.name }), fresh, close), make('p', { className: 'fb-about', textContent: T.about }), log, note, form);
tab.setAttribute('aria-expanded', 'false'); close.setAttribute('aria-label', T.close); box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'fb-name'); log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite'); log.tabIndex = 0; note.setAttribute('role', 'alert');

const bubble = s => make('p', { className: s.me ? 'fb-them' : 'fb-you', dir: 'auto', textContent: s.text });
const end = () => { log.scrollTop = log.scrollHeight; }, grow = () => { field.style.height = 'auto'; field.style.height = Math.min(field.scrollHeight + 2, 130) + 'px'; };
const draw = () => { log.replaceChildren(...talk.says.map(bubble)); fresh.hidden = talk.says.length < 3; end(); };
const show = (open, focus = true) => { talk.open = open; keep(); box.hidden = !open; tab.hidden = open; tab.setAttribute('aria-expanded', String(open)); if (open) { draw(); grow(); if (focus) field.focus({ preventScroll: true }); } else if (focus) tab.focus({ preventScroll: true }); };

// What the person is looking at: the room of the walk, or the last headline above the middle of the screen.
const part = () => {
  const film = document.querySelector('.film'), room = document.querySelector('#here')?.textContent.trim(); if (film && room && film.getBoundingClientRect().bottom > innerHeight * 0.6) return room;
  const above = [...document.querySelectorAll('h1, h2')].filter(h => !h.closest('.fb-box, .film') && h.getClientRects().length && h.getBoundingClientRect().top < innerHeight * 0.6); return (above.at(-1) ?? document.querySelector('h1'))?.textContent.trim() || document.title;
};
async function say() {
  const text = field.value.trim(); if (!text || waiting) return;
  waiting = true; note.textContent = ''; send.disabled = true; field.value = ''; talk.draft = ''; talk.says.push({ me: false, text }); keep(); draw();
  const dots = make('p', { className: 'fb-them fb-wait' }, make('span', { className: 'fb-hide', textContent: T.wait }), make('i'), make('i'), make('i')); log.append(dots); grow(); end();
  const mine = talk; let error;
  try {
    const r = await fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(50_000), body: JSON.stringify({ id: talk.id, text, page: location.pathname, title: part(), lang: ar ? 'ar' : 'en', device: `${innerWidth < 700 ? 'phone' : innerWidth < 1100 ? 'tablet' : 'computer'}, ${innerWidth} by ${innerHeight}` }) });
    if (r.ok) mine.says.push({ me: true, text: (await r.json()).reply }); else error = r.status === 429 ? T.busy : T.off;
  } catch { error = T.off; }
  waiting = false; send.disabled = false; dots.remove();
  if (error) { mine.says.pop(); if (mine === talk) { note.textContent = error; if (!field.value) field.value = text; talk.draft = field.value; } }
  keep(); if (mine === talk) { draw(); grow(); }
}
tab.addEventListener('click', () => show(true)); close.addEventListener('click', () => show(false));
fresh.addEventListener('click', () => { if (waiting) return; talk = { ...newTalk(), open: true }; note.textContent = ''; field.value = ''; keep(); draw(); grow(); field.focus({ preventScroll: true }); });
form.addEventListener('submit', e => { e.preventDefault(); say(); }); field.addEventListener('input', () => { talk.draft = field.value; keep(); grow(); });
field.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); say(); } });
box.addEventListener('keydown', e => { if (e.key === 'Escape') show(false); });
for (const kind of ['keydown', 'keyup', 'wheel', 'touchstart', 'touchmove', 'touchend', 'pointerdown', 'pointermove', 'pointerup', 'click']) box.addEventListener(kind, e => e.stopPropagation(), { passive: true }); // The walk listens to the whole page. What happens in here is not for it.
css.addEventListener('load', () => { field.value = talk.draft ?? ''; if (talk.open) show(true, false); }, { once: true });
document.head.append(css); document.body.append(tab, box);
