import test from 'node:test';
import assert from 'node:assert/strict';
import { workspace } from './workspace.js';
import { owner } from './owner.js';
import { memoryStore } from './store.js';

const inputs = { nA: 16000, cA: 1600, nB: 16000, cB: 1715, baseline: 10, lift: 10, splitB: 50, looks: 8, success: 20 };
const setup = () => {
  const store = memoryStore();
  const call = async (method, body, token, headers = {}) => {
    const r = await workspace(new Request('https://x.test/api/workspace', { method, headers: { host: 'x.test', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, body: body && JSON.stringify(body) }), store);
    return { status: r.status, ...(await r.json()) };
  };
  const join = (extra = {}) => call('POST', { action: 'create', nickname: 'Asha', role: 'product', consent: true, adult: true, study: true, test: { name: 'Paywall', before: 'ship', inputs }, ...extra });
  return { store, call, join };
};

test('joining saves the first test and opens again with the link', async () => {
  const { call, join, store } = setup(); const a = await join();
  assert.equal(a.status, 201); assert.match(a.token, /^[\w-]{43}$/);
  assert.equal(a.workspace.tests[0].verdict, 'peeked'); assert.equal(a.workspace.tests[0].changed, true);
  assert.equal((await call('GET', null, a.token)).workspace.nickname, 'Asha');
  assert.ok(!(await store.paths('')).join().includes(a.token), 'the secret must not appear in storage');
});

test('nothing is stored without both ticks', async () => {
  for (const no of [{ consent: false }, { adult: false }, { consent: 'yes' }]) { const { join, store } = setup(); assert.equal((await join(no)).status, 400); assert.equal((await store.paths('')).length, 0); }
});

test('wrong, short or missing links open nothing', async () => {
  const { call, join } = setup(); await join();
  assert.equal((await call('GET', null, 'A'.repeat(43))).status, 404);
  assert.equal((await call('GET', null, 'short')).status, 401); assert.equal((await call('GET')).status, 401);
});

test('save, log an outcome, give feedback, delete one test', async () => {
  const { call, join } = setup(); const { token } = await join();
  let w = (await call('POST', { action: 'save', test: { name: 'Two', before: 'unsure', inputs: { ...inputs, looks: 1 } } }, token)).workspace;
  assert.equal(w.tests.length, 2);
  w = (await call('POST', { action: 'outcome', id: w.tests[0].id, outcome: 'reran' }, token)).workspace; assert.equal(w.tests[0].outcome, 'reran');
  w = (await call('POST', { action: 'feedback', useful: 'yes', text: 'Clear' }, token)).workspace; assert.equal(w.feedback[0].text, 'Clear');
  w = (await call('POST', { action: 'remove', id: w.tests[0].id }, token)).workspace; assert.equal(w.tests.length, 1);
});

test('the server ignores a verdict sent by the page', async () => {
  const { join } = setup(); const a = await join({ test: { name: 'x', before: 'ship', verdict: 'ship', inputs } });
  assert.equal(a.workspace.tests[0].verdict, 'peeked');
});

test('bad input is refused with a useful message', async () => {
  const { call, join } = setup(); const { token } = await join();
  const r = await call('POST', { action: 'save', test: { before: 'ship', inputs: { ...inputs, cA: 99999 } } }, token);
  assert.equal(r.status, 400); assert.match(r.error, /Conversions for A/);
  assert.equal((await call('POST', { action: 'constructor' }, token)).status, 400);
  assert.equal((await call('POST', { action: 'feedback', text: 'x'.repeat(9000) }, token)).status, 413);
});

test('writes from another site are refused', async () => {
  const { call } = setup(); assert.equal((await call('POST', { action: 'create' }, null, { origin: 'https://evil.test' })).status, 403);
});

test('two tabs saving at once both keep their test', async () => {
  const { call, join } = setup(); const { token } = await join();
  await Promise.all(['a', 'b', 'c'].map((name) => call('POST', { action: 'save', test: { name, before: 'ship', inputs } }, token)));
  assert.equal((await call('GET', null, token)).workspace.tests.length, 4);
});

test('deleting removes everything', async () => {
  const { call, join, store } = setup(); const { token } = await join();
  assert.equal((await call('DELETE', null, token)).deleted, true);
  assert.equal((await call('GET', null, token)).status, 404); assert.equal((await store.paths('')).length, 0);
});

test('owner summary needs the right key and counts people correctly', async () => {
  const { join, call, store } = setup(); const { token } = await join(); await join({ nickname: 'Ben' }); await join({ nickname: 'Private', study: false });
  await call('POST', { action: 'save', test: { name: 'x', before: 'unsure', inputs } }, token);
  const ask = async (key, k = 'k'.repeat(20)) => { const r = await owner(new Request('https://x.test/api/owner', { headers: { authorization: `Bearer ${key}` } }), store, k); return { status: r.status, ...(await r.json()) }; };
  assert.equal((await ask('nope')).status, 401); assert.equal((await ask('x', undefined && 0)).status, 401); assert.equal((await ask('', '')).status, 503);
  const s = await ask('k'.repeat(20));
  assert.equal(s.saved, 3); assert.ok(!JSON.stringify(s).includes('Private'));
  assert.deepEqual([s.people, s.withTwo, s.tests, s.changed], [2, 1, 3, 2]);
});

test('a contact is stored only with separate permission', async () => {
  const { join } = setup();
  assert.equal((await join({ contact: 'someone' })).workspace.contact, '');
  assert.equal((await join({ contact: 'someone', contactOk: true })).workspace.contact, 'someone');
});
