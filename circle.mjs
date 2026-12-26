export const formats = ['S', 'L', 'A'];
export const groups = ['S', 'L', 'A', 'SL', 'SA', 'LA', 'SLA'];

const total = values => values.reduce((n, v) => n + v, 0);

function exact(record, keys) {
  if (!record || Array.isArray(record) || typeof record !== 'object' ||
      Object.keys(record).length !== keys.length || keys.some(k => !Object.hasOwn(record, k))) {
    throw Error('Expected exactly ' + keys.join(', '));
  }
}

function counts(row, keys, max = 100) {
  exact(row, keys);
  if (keys.some(k => !Number.isInteger(row[k]) || row[k] < 0 || row[k] > max)) {
    throw Error('Use whole counts from 0 through ' + max);
  }
}

export function rule(text) {
  const records = text.split('\n').filter(line => line.startsWith('{'));
  if (records.length !== 1) throw Error('Expected one rule per card');
  return JSON.parse(records[0]);
}

// A group is captive to a pool when every acceptable format is inside it.
const pools = groups.map(pool => ({
  pool,
  captive: groups.filter(group => [...group].every(f => pool.includes(f)))
}));

function gaps(requests, stock) {
  return pools.map(({ pool, captive }) => {
    const readers = total(captive.map(g => requests[g]));
    const copies = total([...pool].map(f => stock[f]));
    return { pool, readers, copies, gap: readers - copies };
  });
}

// Never commit a choice that would strand a remaining group.
function assign(requests, stock) {
  const pending = { ...requests };
  const left = { ...stock };
  const plan = [];
  for (const g of groups) {
    while (pending[g] > 0) {
      pending[g]--;
      const choice = [...g].find(f => {
        if (!left[f]) return false;
        left[f]--;
        if (gaps(pending, left).every(row => row.gap <= 0)) return true;
        left[f]++;
        return false;
      });
      if (!choice) throw Error('Inconsistent assignment');
      const previous = plan.at(-1);
      if (previous?.group === g && previous.format === choice) previous.n++;
      else plan.push({ group: g, format: choice, n: 1 });
    }
  }
  return plan;
}

export function solve(requests, stock) {
  counts(requests, groups);
  counts(stock, formats, 200);
  if (total(Object.values(requests)) > 100) throw Error('At most 100 readers');
  const checks = gaps(requests, stock);
  const worst = checks.reduce((a, b) => b.gap > a.gap ? b : a);
  if (worst.gap <= 0) return { need: 0, plan: assign(requests, stock), checks };
  const need = worst.gap;
  const options = [];
  for (let S = 0; S <= need; S++) {
    for (let L = 0; L <= need - S; L++) {
      const add = { S, L, A: need - S - L };
      if (checks.every(c => c.gap <= total([...c.pool].map(f => add[f])))) options.push(add);
    }
  }
  return { need, witness: worst, options, checks };
}

export function evaluate(input, session, policy, method) {
  exact(input, ['requests', 'loan', 'room']);
  exact(policy, ['session', 'count']);
  exact(method, ['method', 'formats']);
  if (method.method !== 'subset-cover-v1' || JSON.stringify(method.formats) !== JSON.stringify(formats)) {
    throw Error('Unsupported allocation method');
  }
  if (policy.session !== session || !['onsite', 'takehome'].includes(session) ||
      !Array.isArray(policy.count) || !policy.count.includes('loan') ||
      new Set(policy.count).size !== policy.count.length ||
      policy.count.some(k => !['loan', 'room'].includes(k))) {
    throw Error('Incorrect session policy');
  }
  counts(input.loan, formats);
  counts(input.room, formats);
  const stock = Object.fromEntries(formats.map(f => [f, total(policy.count.map(k => input[k][f]))]));
  return { session, stock, ...solve(input.requests, stock) };
}
