import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { solve, formats, groups, rule, evaluate } from './circle.mjs';

const load = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const card = name => rule(load('./skills/' + name + '/SKILL.md'));
const example = JSON.parse(load('./example.json'));
const run = (session, input = example) => evaluate(input, session, card(session), card('bottleneck'));
const requests = extra => ({ ...Object.fromEntries(groups.map(g => [g, 0])), ...extra });

test('a spare standard copy cannot release the large-print and audio bottleneck', () => {
  assert.equal(run('onsite').need, 0);
  const result = run('takehome');
  assert.deepEqual(result.witness, { pool: 'LA', readers: 3, copies: 2, gap: 1 });
  assert.deepEqual(result.options, [{ S: 0, L: 0, A: 1 }, { S: 0, L: 1, A: 0 }]);
  for (const f of formats) {
    const scenario = structuredClone(example);
    scenario.loan[f]++;
    assert.equal(run('takehome', scenario).need, f === 'S' ? 1 : 0);
  }
});

test('look ahead when a flexible reader could strand two others', () => {
  const result = solve(requests({ SL: 1, SA: 2 }), { S: 1, L: 1, A: 1 });
  assert.deepEqual(result.plan[0], { group: 'SL', format: 'L', n: 1 });
});

test('the worst pool alone is insufficient to approve a transfer', () => {
  const result = solve(requests({ S: 2, L: 1 }), { S: 1, L: 0, A: 2 });
  assert.equal(result.witness.pool, 'SL');
  assert.deepEqual(result.options, [{ S: 1, L: 1, A: 0 }]);
});

test('reject unknown sessions, malformed counts and extra fields', () => {
  for (const x of [-1, 0.1, '2', false, NaN, null, 101, undefined]) {
    assert.throws(() => run('onsite', { ...example, room: { ...example.room, A: x } }));
  }
  assert.throws(() => run('onsite', { ...example, loan: { L: 0, A: 0 } }));
  assert.throws(() => run('takehome', { ...example, names: [] }));
  assert.throws(() => run('onsite', { ...example, requests: requests({ A: 100, L: 1 }) }));
  assert.throws(() => evaluate(example, 'takehome', card('onsite'), card('bottleneck')));
  assert.throws(() => rule('{}\n{}'));
});

test('100 completely flexible requests with empty shelves have 5,151 minimal mixes', () => {
  const { need, options } = solve(requests({ SLA: 100 }), { S: 0, L: 0, A: 0 });
  assert.equal(need, 100);
  assert.equal(options.length, 5151);
});

// Independent oracle. Try every reader-to-format assignment, then calculate
// missing copies by format for that assignment. No subset inequalities here.
function allAssignments(readers, demand = { S: 0, L: 0, A: 0 }) {
  if (!readers.length) return [demand];
  const [group, ...rest] = readers;
  return [...group].flatMap(f => allAssignments(rest, { ...demand, [f]: demand[f] + 1 }));
}

function checkPlan(result, input, stock) {
  const remaining = { ...input };
  const left = { ...stock };
  for (const { group, format, n } of result.plan) {
    assert.ok(group.includes(format) && Number.isInteger(n) && n > 0);
    remaining[group] -= n;
    left[format] -= n;
    assert.ok(left[format] >= 0);
  }
  assert.deepEqual(remaining, requests({}));
}

test('all 3,456 binary request and ternary inventory snapshots agree with exhaustive assignment', () => {
  let cases = 0;
  for (let mask = 0; mask < 128; mask++) {
    const readers = groups.filter((_, i) => mask & (1 << i));
    const input = requests(Object.fromEntries(readers.map(g => [g, 1])));
    const demand = allAssignments(readers);
    for (let i = 0; i < 27; i++) {
      const stock = { S: i % 3, L: Math.floor(i / 3) % 3, A: Math.floor(i / 9) };
      const mixes = demand.map(row => formats.map(f => Math.max(0, row[f] - stock[f])));
      const size = mix => mix.reduce((a, b) => a + b, 0);
      const min = Math.min(...mixes.map(size));
      const result = solve(input, stock);
      assert.equal(result.need, min);
      if (min === 0) checkPlan(result, input, stock);
      else {
        const best = new Set(mixes.filter(m => size(m) === min).map(String));
        assert.equal(result.options.length, best.size);
        assert.deepEqual(new Set(result.options.map(x => String([x.S, x.L, x.A]))), best);
      }
      cases++;
    }
  }
  assert.equal(cases, 3456);
});
