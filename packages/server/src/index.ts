import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { NETWORK, PHYSICS, REPLACED_CODE, parseClientMessage } from '@pont/shared';
import type { ServerMessage } from '@pont/shared';
import sirv from 'sirv';
import { WebSocket, WebSocketServer } from 'ws';
import { CareerFile } from './careers';
import { Game } from './game';
import { JobStatsFile } from './job-stats';
import { MatchLog } from './match-log';
import { Seats } from './seats';

const port = Number(process.env.PORT ?? NETWORK.port);
const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));
/** Une photo réduite, et un peu de marge. Tout le reste tient en deux cents octets. */
const MAX_MESSAGE_BYTES = 64_000;
/** Au-delà de ce retard, on saute du temps au lieu de s'enfoncer. */
const MAX_CATCH_UP_STEPS = 5;

await Game.load();

const jobStats = new JobStatsFile(fileURLToPath(new URL('../data/job-stats.json', import.meta.url)));

const careers = new CareerFile(fileURLToPath(new URL('../data/careers.json', import.meta.url)));
/** Jeton de CV de chaque joueur connecté. */
const profiles = new Map<string, string>();

const matchLog = new MatchLog(fileURLToPath(new URL('../data/matches.jsonl', import.meta.url)));

/** Temps laissé pour revenir. Au camp on ne garde pas longtemps la place des curieux. */
const GRACE_MS = { lobby: 10_000, match: 60_000 };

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
  matchEnded: (record) => matchLog.append(record),
  photosChanged: (photos) => broadcast({ type: 'photos', photos }),
  careerChanged: (playerId, career) => {
    const profile = profiles.get(playerId);
    if (profile) careers.save(profile, career);
    sendTo(playerId, { type: 'career', career });
  },
});
const seats = new Seats((id) => {
  game.removePlayer(id);
  profiles.delete(id);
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
  let id: string | null = null;
  socket.on('error', (error) => console.warn(`Connexion ${id ?? 'anonyme'} : ${error.message}`));
  socket.on('message', (data) => {
    const message = parseClientMessage(data.toString());
    if (!message) return;
    if (message.type === 'join') {
      if (id !== null) return;
      const seat = seats.claim(message.token);
      id = seat.id;
      const previous = sockets.get(id);
      // Inscrit avant addPlayer pour recevoir l'état initial diffusé.
      sockets.set(id, socket);
      previous?.close(REPLACED_CODE);
      send(socket, { type: 'welcome', playerId: id });
      profiles.set(id, message.profile);
      const career = careers.load(message.profile);
      send(socket, { type: 'career', career });
      if (seat.isReturning) game.setAway(id, false);
      else if (!game.addPlayer(id, message.name, false, career)) {
        profiles.delete(id);
        sockets.delete(id);
        seats.release(id);
        send(socket, { type: 'refused', reason: 'Le chantier est complet.' });
        socket.close();
      }
      return;
    }
    if (id === null || sockets.get(id) !== socket) return;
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
      case 'setup':
        game.setup(message.setting, message.choice);
        break;
      case 'hat':
        game.setHat(id, message.hat);
        break;
      case 'perk':
        game.choosePerk(id, message.perk);
        break;
      case 'photo':
        game.takePhoto(id, message.image);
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
    // Remplacée par une connexion plus récente du même joueur : rien à faire.
    if (id === null || sockets.get(id) !== socket) return;
    sockets.delete(id);
    game.setAway(id, true);
    seats.leave(id, game.state.phase === 'lobby' ? GRACE_MS.lobby : GRACE_MS.match);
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
