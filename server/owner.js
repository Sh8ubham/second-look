// Summary of beta use for the person running it. Needs OWNER_KEY, set in Vercel.
import { createHash, timingSafeEqual } from 'node:crypto';

const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const same = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

// Only people who agreed to be studied are read here. The rest are just counted.
export function summarise(everyone) {
  const all = everyone.filter((w) => w.study);
  const tests = all.flatMap((w) => w.tests), count = (f) => all.filter(f).length;
  const tally = (list) => list.reduce((o, k) => ({ ...o, [k]: (o[k] ?? 0) + 1 }), {});
  return {
    saved: everyone.length,
    people: all.length,
    withTest: count((w) => w.tests.length > 0),
    withTwo: count((w) => w.tests.length > 1),
    cameBack: count((w) => w.days.length > 1),
    gaveFeedback: count((w) => w.feedback.length > 0),
    tests: tests.length,
    changed: tests.filter((t) => t.changed).length,
    outcomes: tests.filter((t) => t.outcome).length,
    verdicts: tally(tests.map((t) => t.verdict)),
    useful: tally(all.map((w) => w.feedback.find((f) => f.useful)?.useful).filter(Boolean)),
    roles: tally(all.map((w) => w.role)),
    list: all.map((w) => ({ nickname: w.nickname, role: w.role, contact: w.contact, created: w.created, days: w.days.length, feedback: w.feedback, tests: w.tests.map(({ name, before, verdict, changed, outcome, at }) => ({ name, before, verdict, changed, outcome, at })) }))
      .sort((a, b) => b.created.localeCompare(a.created)),
  };
}

export async function owner(request, store, key) {
  if (!key || key.length < 16) return json({ error: 'Set OWNER_KEY in the Vercel project settings (16 characters or more), then redeploy.' }, 503);
  const given = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? '';
  if (!same(given, key)) return json({ error: 'That key does not match OWNER_KEY.' }, 401);
  try {
    const files = await Promise.all((await store.paths('workspaces/')).map((p) => store.read(p)));
    return json(summarise(files.filter(Boolean).map((f) => f.data)));
  } catch (e) { console.error('owner', e?.name, e?.message); return json({ error: 'The data could not be read. Try again in a minute.' }, 500); }
}
