const labels = { S: 'standard print', L: 'large print', A: 'audio' };
const describe = key => [...key].map(k => labels[k]).join(' or ');
const select = id => document.getElementById(id);
const field = (key, label) => '<input type="number" min="0" max="100" required id="' +
  key + '" aria-label="' + label + '">';
select('requests').innerHTML = groups.map(g =>
  '<label>' + describe(g) + field(g, 'Readers accepting ' + describe(g)) + '</label>').join('');
select('stock').innerHTML = formats.map(f =>
  '<tr><th scope="row">' + labels[f] + '</th><td>' + field('loan' + f, labels[f] + ' loan') +
  '</td><td>' + field('room' + f, labels[f] + ' room only') + '</td></tr>').join('');

function row(prefix, keys) {
  return Object.fromEntries(keys.map(k => [k, select(prefix + k).valueAsNumber]));
}

function render(result) {
  const { session, stock, need, witness, options, plan, checks } = result;
  const title = session === 'onsite' ? 'Onsite · both shelves' : 'Take home · loans only';
  const copies = formats.reduce((n, f) => n + stock[f], 0);
  let body;
  if (need) {
    const mixes = options.slice(0, 12).map(option => formats.filter(f => option[f])
      .map(f => option[f] + ' ' + labels[f]).join(' + '));
    body = '<h3>Short by ' + need + '</h3><p>' + witness.readers + ' restricted to ' +
      describe(witness.pool) + '. Usable copies in that pool: ' + witness.copies +
      '.</p><p>Choose one transfer mix (' + options.length + ' possible' +
      (options.length > 12 ? ', first 12 shown' : '') + ').</p><ul>' +
      mixes.map(m => '<li>' + m + '</li>').join('') + '</ul>';
  } else {
    body = plan.length ? '<h3>Everyone fits</h3><ul>' + plan.map(x => '<li>' + x.n +
      ' × ' + describe(x.group) + ' → ' + labels[x.format] + '</li>').join('') + '</ul>' :
      '<h3>No requests yet</h3>';
  }
  return '<section class="' + (need ? 'warning' : '') + '"><h2>' + title + '</h2><p>' +
    copies + ' eligible copies</p>' + body +
    '<details><summary>Inspect all seven pools</summary><p>Readers count only when all their options lie inside the pool.</p>' +
    '<table><thead><tr><th>Pool</th><th>Readers</th><th>Copies</th></tr></thead><tbody>' +
    checks.map(x => '<tr><th scope="row">' + describe(x.pool) + '</th><td>' + x.readers +
      '</td><td>' + x.copies + '</td></tr>').join('') + '</tbody></table></details></section>';
}

function update() {
  try {
    const input = { requests: row('', groups), loan: row('loan', formats), room: row('room', formats) };
    select('answers').innerHTML = ['onsite', 'takehome'].map(session =>
      render(evaluate(input, session, cards[session], cards.bottleneck))).join('');
  } catch (error) {
    select('answers').textContent = error.message;
  }
}
function fill(empty) {
  for (const [scope, counts] of Object.entries(example)) {
    for (const [key, value] of Object.entries(counts)) {
      select((scope === 'requests' ? '' : scope) + key).value = empty ? 0 : value;
    }
  }
  update();
}
select('reset').onclick = () => fill(false);
select('clear').onclick = () => fill(true);
document.addEventListener('input', update);
fill(false);
