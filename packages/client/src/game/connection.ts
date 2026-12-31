import { NETWORK } from '@pont/shared';
import type { ClientMessage, ServerMessage } from '@pont/shared';
import { emitFx, live } from './live';
import { snapshots } from './snapshots';
import { announce, pushNotice, resetStore, useGameStore } from './store';

let socket: WebSocket | null = null;

export function send(message: ClientMessage): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

export function connect(name: string): void {
  if (socket) return;
  useGameStore.setState({ connection: 'connecting', error: null });
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  const current = new WebSocket(`${scheme}://${location.host}${NETWORK.path}`);
  socket = current;
  let refusal: string | null = null;

  current.addEventListener('open', () => send({ type: 'join', name }));
  current.addEventListener('message', (event: MessageEvent<string>) => {
    const message = JSON.parse(event.data) as ServerMessage;
    if (message.type === 'refused') refusal = message.reason;
    else handleMessage(message);
  });
  current.addEventListener('close', () => {
    socket = null;
    snapshots.clear();
    resetStore(refusal ?? 'Connexion au chantier perdue. Le serveur tourne ?');
  });
}

function handleMessage(message: Exclude<ServerMessage, { type: 'refused' }>): void {
  switch (message.type) {
    case 'welcome':
      useGameStore.setState({ playerId: message.playerId });
      break;
    case 'state':
      useGameStore.setState({ game: message.state, connection: 'playing' });
      break;
    case 'private':
      useGameStore.setState({ me: message.state });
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
