import { readFileSync } from 'node:fs';
import { evaluate, rule } from './circle.mjs';

const read = path => readFileSync(path, 'utf8');
const card = name => rule(read(new URL('./skills/' + name + '/SKILL.md', import.meta.url)));
const input = JSON.parse(read(process.argv[2] ?? new URL('./example.json', import.meta.url)));
for (const session of ['onsite', 'takehome']) {
  const answer = evaluate(input, session, card(session), card('bottleneck'));
  console.log(JSON.stringify(answer, null, 2));
}
