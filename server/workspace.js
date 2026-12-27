// A workspace is one person's saved tests. It has no password: whoever holds the
// secret link can open it. Only a hash of the secret is stored, as the file name.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { FIELDS, problem, reviewForm, changedMind } from '../model.js';

const PLACES = 200;      // limits storage use during the beta
const MAX_TESTS = 100;
const MAX_BODY = 8000;
export const CONSENT = '2026-12-28';
export const ROLES = ['product', 'growth', 'data', 'engineering', 'founder', 'student', 'other'];
const OUTCOMES = ['shipped', 'reran', 'dropped', 'waiting'];
const BEFORE = ['ship', 'drop', 'unsure'];

class Refuse extends Error { constructor(status, message) { super(message); this.status = status; } }
const fileFor = (token) => `workspaces/${createHash('sha256').update(token).digest('hex')}.json`;
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '');
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const day = (iso) => iso.slice(0, 10);

function tokenFrom(request) {
  const t = /^Bearer ([\w-]{43})$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!t) throw new Refuse(401, 'This link is not complete. Open the full private link you saved.');
  return t;
}
async function body(request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY) throw new Refuse(413, 'That is too much text to save.');
  try { const b = JSON.parse(raw); if (b && typeof b === 'object') return b; } catch { /* handled below */ }
  throw new Refuse(400, 'The request could not be read.');
}
async function open(store, token) {
  const f = await store.read(fileFor(token));
  if (!f) throw new Refuse(404, 'No workspace matches this link. It may have been deleted.');
  return f;
}
// Read, change, write. If another tab wrote first, start again from its version.
async function change(store, token, edit) {
  for (let i = 0; i < 6; i++) {
    if (i) await new Promise((r) => setTimeout(r, Math.random() * 150 * i)); // let the other write finish
    const f = await open(store, token);
    edit(f.data);
    const today = day(new Date().toISOString());
    if (!f.data.days.includes(today)) f.data.days.push(today);
    try { await store.write(fileFor(token), f.data, f.etag); return f.data; } catch (e) {
      if (e?.name !== 'BlobPreconditionFailedError' && e?.constructor?.name !== 'BlobPreconditionFailedError') throw e;
    }
  }
  throw new Refuse(409, 'Another tab changed this at the same time. Try again.');
}

function readTest(t) {
  const inputs = Object.fromEntries(FIELDS.map((k) => [k, t?.inputs?.[k]]));
  const wrong = problem(inputs);
  if (wrong) throw new Refuse(400, wrong.message);
  if (!BEFORE.includes(t.before)) throw new Refuse(400, 'Say what you were going to do before the check.');
  const { verdict } = reviewForm(inputs); // the server decides, so saved results can be trusted
  return { id: randomUUID(), name: text(t.name, 80) || 'Untitled test', inputs, before: t.before, verdict, changed: changedMind(t.before, verdict), outcome: null, at: new Date().toISOString() };
}

const actions = {
  save(w, b) {
    if (w.tests.length >= MAX_TESTS) throw new Refuse(400, `You have ${MAX_TESTS} saved tests, which is the limit. Delete one first.`);
    w.tests.unshift(readTest(b.test));
  },
  outcome(w, b) {
    const t = w.tests.find((x) => x.id === b.id);
    if (!t || !OUTCOMES.includes(b.outcome)) throw new Refuse(400, 'That test could not be updated.');
    t.outcome = b.outcome;
  },
  remove(w, b) { w.tests = w.tests.filter((x) => x.id !== b.id); },
  feedback(w, b) {
    const f = { useful: ['yes', 'partly', 'no'].includes(b.useful) ? b.useful : null, text: text(b.text, 1000), at: new Date().toISOString() };
    if (!f.useful && !f.text) throw new Refuse(400, 'Choose an answer or write something first.');
    w.feedback = [f, ...w.feedback].slice(0, 20);
  },
};

export async function workspace(request, store) {
  try {
    // Browsers send Origin on writes. Refuse writes that start on another site.
    const origin = request.headers.get('origin');
    if (origin && new URL(origin).host !== (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? new URL(request.url).host)) throw new Refuse(403, 'Requests from other sites are not accepted.');

    if (request.method === 'GET') return json({ workspace: (await open(store, tokenFrom(request))).data });
    if (request.method === 'DELETE') { const t = tokenFrom(request); await open(store, t); await store.remove(fileFor(t)); return json({ deleted: true }); }
    if (request.method !== 'POST') throw new Refuse(405, 'Not supported.');

    const b = await body(request);
    if (b.action === 'create') {
      if (b.website) throw new Refuse(400, 'The request could not be read.'); // hidden field that only bots fill in
      if (b.consent !== true || b.adult !== true) throw new Refuse(400, 'Tick the first two boxes to save your tests.');
      const nickname = text(b.nickname, 40);
      if (!nickname) throw new Refuse(400, 'Enter a nickname.');
      if (!ROLES.includes(b.role)) throw new Refuse(400, 'Choose what you do.');
      const first = readTest(b.test);
      if ((await store.paths('workspaces/')).length >= PLACES) throw new Refuse(503, 'All beta places are taken. You can still check tests without saving.');
      const token = randomBytes(32).toString('base64url'), now = new Date().toISOString();
      const w = { nickname, role: b.role, contact: b.contactOk === true ? text(b.contact, 120) : '', study: b.study === true, consent: { version: CONSENT, at: now }, created: now, days: [day(now)], tests: [first], feedback: [] };
      await store.write(fileFor(token), w);
      return json({ token, workspace: w }, 201);
    }
    const act = Object.hasOwn(actions, b.action) && actions[b.action];
    if (!act) throw new Refuse(400, 'The request could not be read.');
    return json({ workspace: await change(store, tokenFrom(request), (w) => act(w, b)) });
  } catch (e) {
    if (e instanceof Refuse) return json({ error: e.message }, e.status);
    console.error('workspace', e?.name, e?.message);
    return json({ error: 'Saving is not working right now. Your numbers are still on this page, so try again in a minute.' }, 500);
  }
}
