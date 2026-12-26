import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rule, evaluate } from './circle.mjs';
import { withServer } from './mcp.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const saved = join(root, 'evidence');
const work = mkdtempSync(join(tmpdir(), 'circle-'));
const recording = process.argv[2] === '--record';
const options = {
  cwd: work, env: { HOME: work, USERPROFILE: work, PATH: process.env.PATH, SystemRoot: process.env.SystemRoot }
};
const load = path => JSON.parse(readFileSync(path, 'utf8'));
const store = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
const bin = (pkg, name) => join(root, 'node_modules', '@knolo', pkg, 'bin', name + '.mjs');
const cliBin = bin('cli', 'knolo');
const config = join(work, 'mcp.json');
const names = ['onsite', 'takehome', 'bottleneck'];

function run(exe, ...args) {
  const result = spawnSync(process.execPath, [exe, ...args], { ...options, encoding: 'utf8', timeout: 30000 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(result.stderr || result.stdout || 'command failed');
  return JSON.parse(result.stdout);
}
const cli = (...args) => run(cliBin, ...args);
const box = (...args) => run(bin('box', 'knolo-box'), ...args, '--config', join(work, 'box.json'));

function build() {
  // Copy exactly three allowlisted Markdown files into a disposable clean home.
  for (const name of names) {
    const relative = join('skills', name, 'SKILL.md');
    mkdirSync(join(work, 'skills', name), { recursive: true });
    copyFileSync(join(root, relative), join(work, relative));
  }
  mkdirSync(join(work, 'empty'));
  const setup = box('init', '--skills', join(work, 'skills'), '--managed-skills', join(work, 'empty'));
  for (const scope of ['files', 'memory', 'transcripts']) assert.deepEqual(setup.scopes[scope].roots, []);
  box('build');
  const report = box('export', '--license', 'Apache-2.0', '--out', join(work, 'share'));
  assert.equal(report.ok, true);
  assert.deepEqual(report.findings, []);
  assert.deepEqual(report.overrides, []);
  assert.deepEqual(report.images.map(x => [x.scope, x.chunks]), [['skills', 3]]);
  const { path, sha256, stateRoot } = report.images[0];
  const pin = { sha256, stateRoot };
  const image = join(saved, 'skills.v5');
  if (recording) {
    mkdirSync(saved);
    copyFileSync(path, image);
    copyFileSync(join(setup.output, 'policy.json'), join(saved, 'policy.json'));
    store(join(saved, 'pin.json'), pin);
  }
  assert.deepEqual(pin, load(join(saved, 'pin.json')));
  assert.deepEqual(readFileSync(path), readFileSync(image));
  const info = cli('verify', image);
  assert.equal(info.verified, true);
  assert.equal(info.stateRoot, stateRoot);
  console.log('Box export: 3 chunks, 0 findings. CLI verify:', JSON.stringify(info));
  const mount = cli('mount', 'add', 'sha256:' + sha256, '--config', config,
    '--policy', join(saved, 'policy.json'), '--path', image, '--id', 'circle',
    '--audit-dir', join(work, 'audit'));
  assert.equal(mount.ok, true);
  assert.equal(mount.stateRoot, stateRoot);
  return { image, pin };
}

// A receipt may be genuine but for a different policy. Require the query,
// authorized object and complete range obtained for this specific card.
function bind(bundle, expected, hit) {
  const r = bundle.receipt;
  assert.equal(r.query, expected, 'wrong session or method');
  assert.equal(r.imageId, 'circle');
  assert.equal(r.match, 'all');
  assert.deepEqual(r.queryResult.plan.textQuery.terms, [{ text: expected, phrase: false }]);
  assert.equal(r.queryResult.planRoot, hit.planRoot);
  assert.equal(r.queryResult.resultRoot, hit.resultRoot);
  const object = { objectId: hit.objectId, kind: 'chunk' };
  assert.deepEqual(r.queryResult.hits, [object]);
  assert.deepEqual(r.authorization.allowedHits, [object]);
  assert.deepEqual(r.returned, [{ objectId: hit.objectId, start: 0, end: hit.end }]);
}

function replay(path, image, pin) {
  const verify = cli('receipt', 'verify', path, '--pack', image);
  const cite = cli('receipt', 'cite', path, '--pack', image);
  assert.equal(verify.ok, true);
  assert.equal(verify.redactedCaller, true);
  assert.equal(verify.integrity, 'record-and-replay');
  assert.equal(verify.decision, 'allow');
  assert.equal(verify.principal, 'box:reader');
  assert.equal(verify.stateRoot, pin.stateRoot);
  assert.equal(verify.byteSha256, pin.sha256);
  assert.equal(cite.version, 'knolo-verified-answer-v1');
  assert.deepEqual(cite.pack, { byteSha256: pin.sha256, stateRoot: pin.stateRoot });
  assert.equal(cite.bundleSha256, 'sha256-' + createHash('sha256').update(readFileSync(path)).digest('hex'));
  return { verify, cite };
}

async function collect(call, image, pin) {
  const status = await call('knolo_verify', { imageId: 'circle' });
  assert.equal(status.results[0].valid, true);
  assert.equal(status.results[0].byteSha256, pin.sha256);
  const cards = {};
  const hits = {};
  for (const query of names) {
    const result = await call('knolo_search', { query, imageIds: ['circle'] });
    assert.equal(result.hits.length, 1, query);
    const hit = result.hits[0];
    const { imageId, stateRoot, objectId, receiptId } = hit;
    assert.equal(stateRoot, pin.stateRoot);
    const { content, end, start } = await call('knolo_get', { imageId, stateRoot, objectId });
    assert.equal(start, 0);
    assert.equal(end, Buffer.byteLength(content));
    assert.equal(hit.excerpt, content);
    assert.equal(hit.end, end);
    const source = readFileSync(join(root, 'skills', query, 'SKILL.md'), 'utf8');
    assert.equal(content.split('\n\n').slice(1).join('\n\n'), source.trimEnd());
    const live = join(work, query + '.json');
    const exported = cli('receipt', 'export', receiptId, '--config', config, '--out', live, '--redact');
    assert.equal(exported.redactedCaller, true);
    const fresh = replay(live, image, pin);
    assert.equal(fresh.verify.receiptId, receiptId);
    bind(load(live), query, hit);
    const file = join(saved, query + '.json');
    if (recording) {
      copyFileSync(live, file);
      store(join(saved, query + '.verify.json'), fresh.verify);
      store(join(saved, query + '.cite.json'), fresh.cite);
    }
    const stored = replay(file, image, pin);
    bind(load(file), query, hit);
    for (const op of ['verify', 'cite']) assert.deepEqual(stored[op], load(join(saved, query + '.' + op + '.json')));
    console.log(query, stored.verify.receiptId, stored.verify.integrity, stored.verify.decision, stored.cite.bundleSha256);
    cards[query] = rule(content);
    hits[query] = hit;
  }
  const swapped = load(join(saved, 'onsite.json'));
  assert.throws(() => bind(swapped, 'takehome', hits.takehome), /wrong session/);
  const damaged = readFileSync(image);
  damaged[damaged.length - 1] ^= 1;
  writeFileSync(join(work, 'bad.v5'), damaged);
  assert.throws(() => cli('receipt', 'verify', join(saved, 'onsite.json'), '--pack', join(work, 'bad.v5')),
    /digest|match|sha256|pin/i);
  console.log('Rejected a valid wrong-session receipt and a one-byte image mutation.');
  return cards;
}

try {
  const { image, pin } = build();
  const cards = await withServer(bin('mcp', 'knolo-mcp'), config, options, call => collect(call, image, pin));
  const input = load(join(root, 'example.json'));
  const onsite = evaluate(input, 'onsite', cards.onsite, cards.bottleneck);
  const loan = evaluate(input, 'takehome', cards.takehome, cards.bottleneck);
  assert.equal(onsite.need, 0);
  assert.deepEqual(loan.witness, { pool: 'LA', readers: 3, copies: 2, gap: 1 });
  assert.deepEqual(loan.options, [{ S: 0, L: 0, A: 1 }, { S: 0, L: 1, A: 0 }]);
  console.log('Onsite: all 5 fit. Takehome: 3 readers share 2 usable copies. Add 1 audio or 1 large print.');
} finally {
  rmSync(work, { recursive: true, force: true });
}
