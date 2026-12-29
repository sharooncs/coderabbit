// Payment providers. Each one: start(order) gives the address of the provider's own payment page, paid(order) asks the
// provider whether the money is there, and event(request) reads a message from the provider and checks who sent it.
// The website never sees a card number. To use another provider, add it here and set PAY to its name.
import { hmac, same } from './safe.js';
import { sayDay, branch, ITEMS } from '../orange-wheels/js/rules.js';

const stripe = env => {
  const call = async (path, body, key) => {
    const res = await fetch('https://api.stripe.com/v1/' + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${env.STRIPE_KEY}`, ...(body && { 'content-type': 'application/x-www-form-urlencoded' }), ...(key && { 'idempotency-key': key }) }, body: body && new URLSearchParams(body) });
    const data = await res.json();
    if (!res.ok) throw new Error(`Stripe: ${data.error?.message ?? res.status}`);
    return data;
  };
  const settled = (s, order) => s.payment_status === 'paid' && s.client_reference_id === order.id && s.currency === 'aed' && s.amount_total === order.total;
  return {
    async start(order) {
      const lines = Object.entries(JSON.parse(order.items)).flatMap(([id, n], i) => [
        [`line_items[${i}][quantity]`, n], [`line_items[${i}][price_data][currency]`, 'aed'], [`line_items[${i}][price_data][unit_amount]`, ITEMS[id].price * 100],
        [`line_items[${i}][price_data][product_data][name]`, `Stay N Play: ${ITEMS[id].name}`], [`line_items[${i}][price_data][product_data][description]`, `${branch(order.branch).name}, ${sayDay(order.day)}`],
      ]);
      const s = await call('checkout/sessions', [['mode', 'payment'], ['client_reference_id', order.id], ['customer_email', order.email], ['expires_at', Math.floor(Date.now() / 1000) + 1860],
        ['success_url', `${env.SITE}/api/pay/back?order=${order.id}`], ['cancel_url', `${env.SITE}/passes/#cancelled`], ['payment_intent_data[metadata][order]', order.id], ...lines], order.id);
      return { url: s.url, session: s.id };
    },
    async paid(order) {
      const s = await call(`checkout/sessions/${order.session}`);
      return settled(s, order) && { payment: s.payment_intent };
    },
    async event(request) {
      const text = await request.text(), parts = Object.fromEntries((request.headers.get('stripe-signature') ?? '').split(',').map(p => p.split('=')).filter(p => p[0] !== 'v1')), signs = [...(request.headers.get('stripe-signature') ?? '').matchAll(/v1=([0-9a-f]+)/g)].map(m => m[1]);
      const due = await hmac(env.STRIPE_HOOK, `${parts.t}.${text}`, 'hex');
      if (!(Math.abs(Date.now() / 1000 - parts.t) < 300) || !signs.some(s => same(s, due))) return null;
      const { type, data: { object: o } } = JSON.parse(text);
      if (/^checkout\.session\.(completed|async_payment_succeeded)$/.test(type)) return { kind: 'paid', id: o.client_reference_id, ok: order => settled(o, order) && { payment: o.payment_intent } };
      if (type === 'charge.refunded') return { kind: 'refunded', payment: o.payment_intent, all: o.refunded === true };
      return { kind: 'other' };
    },
  };
};

// For trying things out: a page that says what it is, and takes no money. Never set PAY to "test" on the real website.
const test = env => ({
  async start(order) { return { url: `${env.SITE}/api/pay/test?order=${order.id}&sign=${await hmac(env.SECRET, 'test ' + order.id)}`, session: 'test' }; },
  async paid(order) { return order.session === 'test paid' && { payment: 'test ' + order.id }; },
  async event() { return null; },
});

export const provider = env => (env.PAY === 'stripe' && env.STRIPE_KEY && env.STRIPE_HOOK ? stripe(env) : env.PAY === 'test' ? test(env) : null);
