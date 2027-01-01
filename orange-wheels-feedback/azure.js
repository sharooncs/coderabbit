// Connects the chat to Azure Static Web Apps. The settings are in the website's "Environment variables":
//   FEEDBACK_TABLE  connection string of the storage account     FEEDBACK_CODE  opens the list of feedback
//   SITE            https://… of the website                      ANTHROPIC_API_KEY and CLAUDE_MODEL  without them the chat asks fixed questions
import { app } from '@azure/functions';
import { chat } from './chat.js';
import { azureTable } from './store.js';
import { talker } from './claude.js';

const { FEEDBACK_TABLE, FEEDBACK_CODE, SITE, ANTHROPIC_API_KEY, CLAUDE_MODEL } = process.env;
let answer; // Made at the first request, so that a missing setting gives an answer and not a dead function.
app.http('feedback', { route: 'feedback', methods: ['GET', 'POST'], authLevel: 'anonymous', handler: async (req, context) => {
  try { answer ??= chat({ store: azureTable(FEEDBACK_TABLE), code: FEEDBACK_CODE, site: SITE, talker: ANTHROPIC_API_KEY && CLAUDE_MODEL ? talker({ apiKey: ANTHROPIC_API_KEY, model: CLAUDE_MODEL }) : undefined, log: t => context.error(t) }); } catch (err) { context.error('settings: ' + err.message); return { status: 503, jsonBody: { error: 'settings' } }; }
  const res = await answer(new Request(req.url, { method: req.method, headers: Object.fromEntries(req.headers), ...(req.method === 'POST' && { body: await req.text() }) }));
  return { status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() };
} });
