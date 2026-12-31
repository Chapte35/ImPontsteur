import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { NETWORK, PHYSICS, parseClientMessage } from '@pont/shared';
import type { ServerMessage } from '@pont/shared';
import sirv from 'sirv';
import { WebSocket, WebSocketServer } from 'ws';
import { Game } from './game';
import { JobStatsFile } from './job-stats';

const port = Number(process.env.PORT ?? NETWORK.port);
const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));
const MAX_MESSAGE_BYTES = 2_048;
/** Au-delà de ce retard, on saute du temps au lieu de s'enfoncer. */
const MAX_CATCH_UP_STEPS = 5;

await Game.load();

const jobStats = new JobStatsFile(fileURLToPath(new URL('../data/job-stats.json', import.meta.url)));

const sockets = new Map<string, WebSocket>();

function send(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function broadcast(message: ServerMessage): void {
  const data = JSON.stringify(message);
  for (const socket of sockets.values()) {
    if (socket.readyState === WebSocket.OPEN) socket.send(data);
  }
}

function sendTo(playerId: string, message: ServerMessage): void {
  const socket = sockets.get(playerId);
  if (socket) send(socket, message);
}

const game = new Game({
  stateChanged: (state) => broadcast({ type: 'state', state }),
  entitiesChanged: (entities) => broadcast({ type: 'entities', entities }),
  fx: (kind, { x, y, z }) => broadcast({ type: 'fx', kind, position: { x, y, z } }),
  announce: (title, text) => broadcast({ type: 'announce', title, text }),
  privateChanged: (playerId, state) => sendTo(playerId, { type: 'private', state }),
  notice: (playerId, text) => sendTo(playerId, { type: 'notice', text }),
  jobsPicked: (jobs) => jobStats.add('picks', jobs),
  jobsWon: (jobs) => jobStats.add('wins', jobs),
});
game.jobStats = jobStats.stats;

// En production, le même port sert le client compilé : un seul service à exposer.
const serveClient = existsSync(clientDist) ? sirv(clientDist, { single: true }) : null;
const http = createServer((request, response) => {
  if (serveClient) {
    serveClient(request, response);
    return;
  }
  response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  response.end('Client non compilé. En dev, ouvre http://localhost:5173');
});

const wss = new WebSocketServer({ server: http, path: NETWORK.path, maxPayload: MAX_MESSAGE_BYTES });

wss.on('connection', (socket) => {
  const id = randomUUID();
  socket.on('error', (error) => console.warn(`Connexion ${id} : ${error.message}`));
  socket.on('message', (data) => {
    const message = parseClientMessage(data.toString());
    if (!message) return;
    if (message.type === 'join') {
      if (sockets.has(id)) return;
      // Inscrit avant addPlayer pour recevoir l'état initial diffusé.
      sockets.set(id, socket);
      send(socket, { type: 'welcome', playerId: id });
      if (!game.addPlayer(id, message.name)) {
        sockets.delete(id);
        send(socket, { type: 'refused', reason: 'Le chantier est complet.' });
        socket.close();
      }
      return;
    }
    if (!sockets.has(id)) return;
    switch (message.type) {
      case 'intent':
        game.setIntent(id, message.intent);
        break;
      case 'ready':
        game.toggleReady(id);
        break;
      case 'job':
        game.setJob(id, message.job);
        break;
      case 'addBot':
        game.addBot();
        break;
      case 'removeBot':
        game.removeBot();
        break;
      case 'nextBlueprint':
        game.nextBlueprint();
        break;
      case 'nextBiome':
        game.nextBiome();
        break;
      case 'nextSize':
        game.nextSize();
        break;
      case 'nextPracticeRole':
        game.nextPracticeRole();
        break;
      case 'buy':
        game.buySabotage(id, message.sabotage);
        break;
      case 'vote':
        game.vote(id, message.targetId);
        break;
    }
  });
  socket.on('close', () => {
    if (sockets.delete(id)) game.removePlayer(id);
  });
});

const stepMs = 1000 / PHYSICS.tickRate;
const snapshotMs = 1000 / NETWORK.snapshotRate;
let last = performance.now();
let lastSnapshot = 0;
let accumulator = 0;

setInterval(() => {
  const now = performance.now();
  // Au ralenti, le temps simulé s'écoule moins vite que le temps réel.
  accumulator = Math.min(accumulator + (now - last) * game.timeScale, stepMs * MAX_CATCH_UP_STEPS);
  last = now;
  // Personne en ligne : inutile de chauffer la pièce.
  if (sockets.size === 0) {
    accumulator = 0;
    return;
  }
  while (accumulator >= stepMs) {
    accumulator -= stepMs;
    game.step();
  }
  if (now - lastSnapshot >= snapshotMs - 1) {
    lastSnapshot = now;
    broadcast({ type: 'snapshot', time: now, ...game.frame });
  }
}, stepMs / 2);

http.listen(port, () => console.log(`Serveur du chantier sur http://localhost:${port}`));
