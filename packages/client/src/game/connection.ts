import { NETWORK, REPLACED_CODE } from '@pont/shared';
import type { ClientMessage, ServerMessage } from '@pont/shared';
import { emitFx, live } from './live';
import { snapshots } from './snapshots';
import { announce, pushNotice, resetStore, useGameStore } from './store';

let socket: WebSocket | null = null;

export function send(message: ClientMessage): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

/** Au-delà, le serveur a rendu la place. */
const RESUME_FOR_MS = 60_000;
const RETRY_MS = 1_500;
const TOKEN_KEY = 'pont-imposteur:jeton';
const PROFILE_KEY = 'pont-imposteur:cv';

/**
 * Jeton secret tiré par ce navigateur. Dans l'onglet, il permet de reprendre sa place après une coupure ;
 * dans le navigateur, il désigne le CV du joueur. `randomUUID` n'existe qu'en HTTPS, et sur le réseau local on joue en HTTP.
 */
function getToken(storage: () => Storage, key: string): string {
  const create = (): string => [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  try {
    const token = storage().getItem(key) ?? create();
    storage().setItem(key, token);
    return token;
  } catch {
    return create();
  }
}

export function connect(name: string): void {
  if (socket) return;
  useGameStore.setState({ connection: 'connecting', error: null });
  const token = getToken(() => sessionStorage, TOKEN_KEY);
  const profile = getToken(() => localStorage, PROFILE_KEY);
  open({ type: 'join', name, token, profile }, null);
}

/** `lostAt` : moment de la coupure, null pour une première connexion. */
function open(join: Extract<ClientMessage, { type: 'join' }>, lostAt: number | null): void {
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  const current = new WebSocket(`${scheme}://${location.host}${NETWORK.path}`);
  socket = current;
  let refusal: string | null = null;
  let hasJoined = false;

  current.addEventListener('open', () => send(join));
  current.addEventListener('message', (event: MessageEvent<string>) => {
    const message = JSON.parse(event.data) as ServerMessage;
    if (message.type === 'refused') refusal = message.reason;
    else handleMessage(message);
    if (message.type === 'state') hasJoined = true;
  });
  current.addEventListener('close', ({ code }) => {
    socket = null;
    const since = hasJoined ? performance.now() : lostAt;
    const canResume = refusal === null && code !== REPLACED_CODE && since !== null && performance.now() - since < RESUME_FOR_MS;
    if (canResume) {
      useGameStore.setState({ connection: 'resuming', menu: null });
      setTimeout(() => open(join, since), RETRY_MS);
      return;
    }
    snapshots.clear();
    const reason = code === REPLACED_CODE ? 'Tu as ouvert le jeu dans un autre onglet.' : 'Connexion au chantier perdue. Le serveur tourne ?';
    resetStore(refusal ?? reason);
  });
}

function handleMessage(message: Exclude<ServerMessage, { type: 'refused' }>): void {
  switch (message.type) {
    case 'welcome':
      snapshots.clear();
      useGameStore.setState({ playerId: message.playerId });
      break;
    case 'state':
      useGameStore.setState({ game: message.state, connection: 'playing' });
      break;
    case 'private':
      useGameStore.setState({ me: message.state });
      break;
    case 'career':
      useGameStore.setState({ career: message.career });
      break;
    case 'photos':
      useGameStore.setState({ photos: message.photos });
      break;
    case 'entities':
      useGameStore.setState({ entities: message.entities });
      break;
    case 'snapshot':
      snapshots.push(message.time, message.transforms);
      live.poses = message.poses;
      live.looks = message.looks;
      live.stress = message.stress;
      live.wind = message.wind;
      live.piers = message.piers;
      live.lift = message.lift;
      live.crane = message.crane;
      live.duel = message.duel;
      live.cannonPower = message.cannonPower;
      if (useGameStore.getState().timeLeft !== message.timeLeft) useGameStore.setState({ timeLeft: message.timeLeft });
      break;
    case 'fx':
      emitFx(message.kind, message.position);
      break;
    case 'announce':
      announce(message.title, message.text);
      break;
    case 'notice':
      pushNotice(message.text);
      break;
  }
}
