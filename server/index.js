// Serves the client and runs one shared party. Every browser that connects can claim a slot; bots play the rest.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Sim } from './sim.js';
import { preview } from './preview.js';
import { FIGHTS } from '../fights/index.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const TICK = 1000 / 30;

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json',
};
// Only these folders are reachable from the browser.
const MOUNTS = { '/shared/': 'shared', '/three/': 'node_modules/three', '/': 'client' };

const server = http.createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === '/') path = '/index.html';
    const mount = Object.keys(MOUNTS).find((m) => path.startsWith(m));
    const base = join(ROOT, MOUNTS[mount]);
    const file = normalize(join(base, path.slice(mount.length)));
    if (!file.startsWith(base + sep)) throw new Error('outside mount');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
  }
});

const sim = new Sim({ ...(FIGHTS.find((f) => f.fight.id === process.env.FIGHT) ?? FIGHTS[0]), seed: Number(process.env.SEED) || Date.now() });
const previews = new Map(FIGHTS.map((f) => [f.fight.id, preview(f)]));
const wss = new WebSocketServer({ server, maxPayload: 4096 });
const clients = new Map(); // socket -> { slot }

const send = (ws, msg) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg)); };

function leave(ws) {
  const c = clients.get(ws);
  if (!c?.slot) return;
  const p = sim.player(c.slot);
  p.human = false;
  p.name = null;
  p.y = 0;
  c.slot = null;
}

function claim(ws, slot, name) {
  const p = sim.player(slot);
  if (!p) return;
  const mine = clients.get(ws).slot === slot;
  if (p.human && !mine) { send(ws, { t: 'denied', slot }); return; }
  leave(ws);
  p.human = true;
  p.name = String(name || '').slice(0, 24) || null;
  p.epoch++;
  clients.get(ws).slot = slot;
  send(ws, { t: 'joined', slot });
}

const handlers = {
  join: (ws, m) => claim(ws, m.slot, m.name),
  spectate: (ws) => { leave(ws); send(ws, { t: 'joined', slot: null }); },
  pos: (ws, m) => { const { slot } = clients.get(ws); if (slot) sim.humanMove(slot, m); },
  act: (ws, m) => { const { slot } = clients.get(ws); if (slot) sim.useAbility(slot, m.id, m); },
  start: (_ws, m) => sim.start(m.from),
  reset: () => sim.reset(),
  fight: (_ws, m) => {
    const next = FIGHTS.find((f) => f.fight.id === m.id);
    if (!next || next.fight === sim.fight) return;
    sim.load(next.fight, next.strat);
    for (const c of clients.keys()) welcome(c);
  },
};

/** Everything a browser needs to draw the current encounter. */
function welcome(ws) {
  const { fight, strat } = sim;
  send(ws, {
    t: 'welcome',
    fights: FIGHTS.map((f) => ({ id: f.fight.id, name: f.fight.name })),
    fight: { id: fight.id, name: fight.name, boss: fight.boss, model: fight.model, arena: fight.arena, checkpoints: fight.checkpoints.map(({ id, name, t }) => ({ id, name, t })) },
    strat: { name: strat.name, notes: strat.notes, waymarks: strat.waymarks || {} },
    fx: [...sim.fx.values()],
    preview: previews.get(fight.id),
    kos: sim.koLog,
  });
}

wss.on('connection', (ws) => {
  clients.set(ws, { slot: null });
  welcome(ws);
  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (Object.hasOwn(handlers, m?.t)) handlers[m.t](ws, m);
  });
  ws.on('close', () => { leave(ws); clients.delete(ws); });
  ws.on('error', () => ws.terminate());
});

let last = performance.now();
let owed = 0;
setInterval(() => {
  const now = performance.now();
  owed = Math.min(owed + now - last, 250); // after a stall, do not fast-forward the fight
  last = now;
  let ticked = false;
  while (owed >= TICK) { sim.tick(TICK / 1000); owed -= TICK; ticked = true; }
  if (!ticked) return;
  const frame = JSON.stringify({ t: 's', ev: sim.drain(), ...sim.snapshot() });
  for (const ws of clients.keys()) if (ws.readyState === ws.OPEN) ws.send(frame);
}, 8);

server.listen(PORT, HOST, () => {
  console.log(`XIV Trainer is running. Open http://localhost:${PORT}`);
});
