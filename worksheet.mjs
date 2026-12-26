import { readFileSync, writeFileSync } from 'node:fs';
import { rule } from './circle.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const cards = Object.fromEntries(['onsite', 'takehome', 'bottleneck'].map(name =>
  [name, rule(read('skills/' + name + '/SKILL.md'))]));
const data = JSON.stringify({ cards, example: JSON.parse(read('example.json')) }).replaceAll('<', '\\u003c');
const source = read('circle.mjs') + '\nconst {cards, example} = ' + data + ';\n' + read('worksheet-ui.js');
const page = read('worksheet.html.in').replace('/* INSERT MODULE */', () => source);
writeFileSync(new URL('worksheet.html', import.meta.url), page);
