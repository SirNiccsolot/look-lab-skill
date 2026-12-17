#!/usr/bin/env node
// Lists every look lab idea that isn't settled: not shipped and not dropped, with its latest mark.
// Run from the project folder:  node <this file> [ideas.json] [marks.json]
// Defaults: lab/ideas.json and lab/marks.json. Ideas marked "later" are parked: still open, listed apart.
import { readFileSync, existsSync } from 'node:fs';

const ideasPath = process.argv[2] ?? 'lab/ideas.json';
const marksPath = process.argv[3] ?? 'lab/marks.json';
if (!existsSync(ideasPath)) {
  console.error(`No ideas file at ${ideasPath}. Pass its path: node unresolved.mjs <ideas.json> [marks.json]`);
  process.exit(1);
}
const { ideas = [], shipped = [] } = JSON.parse(readFileSync(ideasPath, 'utf8'));
const { marks = {} } = existsSync(marksPath) ? JSON.parse(readFileSync(marksPath, 'utf8')) : {};
const done = new Set(shipped);

const open = [];
const parked = [];
for (const i of ideas) {
  if (i.dropped || done.has(i.id)) continue;
  const all = Object.entries(marks)
    .filter(([k]) => k === i.id || k.startsWith(`${i.id}@`) || k === i.vkey)
    .map(([k, v]) => ({ k, ...v }))
    .sort((a, b) => String(a.at ?? '').localeCompare(String(b.at ?? '')));
  const last = all.at(-1);
  const current = i.vkey ? marks[i.vkey] : marks[i.id];
  const mark = last ? `${last.v} (${last.k}, ${String(last.at ?? '').slice(0, 10)})` : 'no mark';
  const review = current ? '' : 'NEEDS REVIEW';
  const row = `${i.id}\tround ${i.round ?? '-'}\t${mark}\t${review}\t${i.title ?? ''}`;
  (last?.v === 'later' ? parked : open).push(row);
}
console.log(open.join('\n') || '(nothing open)');
if (parked.length) console.log(`\nSaved for later (parked, still open):\n${parked.join('\n')}`);
console.log(`\n${open.length} open + ${parked.length} saved for later, none shipped, none dropped`);
