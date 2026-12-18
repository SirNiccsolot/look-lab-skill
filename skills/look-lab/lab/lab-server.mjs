#!/usr/bin/env node
// The look lab's small helper server. Run it from your project folder while you use the lab:
//   node ~/.claude/skills/look-lab/lab/lab-server.mjs [port]      (default port 4400)
// It serves the lab card (lab-card.js), reads lab/ideas.json, and saves your marks to lab/marks.json.
// It only listens on your own computer (127.0.0.1) and needs nothing installed besides Node 18+.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const port = Number(process.argv[2] ?? process.env.LOOK_LAB_PORT ?? 4400);
const ideasPath = join(process.cwd(), 'lab', 'ideas.json');
const marksPath = join(process.cwd(), 'lab', 'marks.json');

const readJson = (p, fallback) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback);

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, {
    'Content-Type': `${type}; charset=utf-8`,
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  try {
    if (req.method === 'OPTIONS') return send(res, 204, '');
    if (req.method === 'GET' && path === '/lab-card.js')
      return send(res, 200, readFileSync(join(here, 'lab-card.js'), 'utf8'), 'text/javascript');
    if (req.method === 'GET' && path === '/ideas') {
      if (!existsSync(ideasPath)) return send(res, 404, { error: `No ideas file at ${ideasPath}` });
      return send(res, 200, readJson(ideasPath, {}));
    }
    if (req.method === 'GET' && path === '/marks') return send(res, 200, readJson(marksPath, { marks: {} }));
    if (req.method === 'POST' && path === '/marks') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        try {
          const { key, v, note } = JSON.parse(body || '{}');
          if (typeof key !== 'string' || !key) return send(res, 400, { error: 'key is required' });
          const data = readJson(marksPath, { marks: {} });
          data.marks ??= {};
          const mark = { ...(data.marks[key] ?? {}) };
          if (v !== undefined) {
            if (v === null) delete mark.v;
            else if (['keep', 'change', 'drop', 'later'].includes(v)) mark.v = v;
            else return send(res, 400, { error: 'v must be keep, change, drop, later or null' });
          }
          if (note !== undefined) {
            if (note) mark.note = String(note);
            else delete mark.note;
          }
          mark.at = new Date().toISOString();
          if (mark.v || mark.note) data.marks[key] = mark;
          else delete data.marks[key];
          mkdirSync(dirname(marksPath), { recursive: true });
          writeFileSync(marksPath, JSON.stringify(data, null, 2) + '\n');
          send(res, 200, data);
        } catch (e) {
          send(res, 400, { error: String(e.message ?? e) });
        }
      });
      return;
    }
    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, 500, { error: String(e.message ?? e) });
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Look lab helper on http://127.0.0.1:${port}`);
  console.log(`Ideas: ${ideasPath}${existsSync(ideasPath) ? '' : '  (not there yet)'}`);
  console.log(`Marks: ${marksPath}`);
  console.log(`Add to your app's page while you use the lab:  <script src="http://127.0.0.1:${port}/lab-card.js"></script>`);
});
