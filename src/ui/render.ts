/** Draws the game state onto the table. Reads state, dispatches nothing itself. */

import type { Card, Suit } from '../engine/cards';
import { SUITS, SUIT_NAMES, cardId } from '../engine/cards';
import {
  MAX_BID,
  MIN_BID,
  SEATS,
  TEAM_NAMES,
  canDeclareCruce,
  legalMoves,
  type Seat,
} from '../engine/rules';
import type { GameState } from '../engine/game';
import { cardEl, suitSvg } from './cards';

export const HUMAN: Seat = 'sud';

/** Third-person names, so the log reads as plain Romanian. */
const LOG_NAMES: Record<Seat, string> = {
  sud: 'Sud',
  vest: 'Vest',
  nord: 'Nord',
  est: 'Est',
};

export interface Handlers {
  onBid(value: number): void;
  onPass(): void;
  onAtu(suit: Suit): void;
  onPlay(card: Card): void;
  onNextHand(): void;
  onNewGame(): void;
}

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

export function render(state: GameState, handlers: Handlers): void {
  renderSeats(state);
  renderHand(state, handlers);
  renderTrick(state);
  renderBubbles(state);
  renderActions(state, handlers);
  renderRail(state);
  renderOverlay(state, handlers);
}

function renderSeats(state: GameState): void {
  const live = state.phase === 'bidding' || state.phase === 'atu' || state.phase === 'playing';
  for (const seat of SEATS) {
    const node = el(`seat-${seat}`);
    node.classList.toggle('seat--active', live && state.turn === seat && !state.pendingWinner);

    if (seat === HUMAN) continue;
    const container = el(`cards-${seat}`);
    const count = state.hands[seat].length;
    if (container.childElementCount === count) continue;
    container.replaceChildren(
      ...state.hands[seat].map((card) => cardEl(card, { faceUp: false }))
    );
  }
}

function renderHand(state: GameState, handlers: Handlers): void {
  const container = el('hand');
  const hand = state.hands[HUMAN];
  const myTurn =
    state.phase === 'playing' && state.turn === HUMAN && state.pendingWinner === null;
  const legal = myTurn ? legalMoves(hand, state.trick).map(cardId) : [];

  const signature = `${hand.map(cardId).join(',')}|${legal.join(',')}`;
  if (container.dataset.sig === signature) return;
  container.dataset.sig = signature;

  container.replaceChildren(
    ...hand.map((card) => {
      const playable = legal.includes(cardId(card));
      return cardEl(card, {
        playable,
        dimmed: myTurn && !playable,
        onClick: handlers.onPlay,
      });
    })
  );
}

function renderTrick(state: GameState): void {
  const container = el('trick');

  if (state.trick.length === 0) {
    if (container.childElementCount > 0) container.replaceChildren();
    container.classList.remove('trick--collecting');
    container.removeAttribute('data-winner');
    return;
  }

  for (let i = container.childElementCount; i < state.trick.length; i++) {
    const play = state.trick[i];
    const node = cardEl(play.card);
    node.dataset.seat = play.seat;
    container.append(node);
  }
}

function renderBubbles(state: GameState): void {
  for (const seat of SEATS) {
    const bubble = el(`bubble-${seat}`);
    const bid = state.bids[seat];
    const show = state.phase === 'bidding' && bid !== null;

    bubble.textContent = show ? (bid === 'pas' ? 'Pas' : String(bid)) : '';
    bubble.classList.toggle('bubble--on', show);
    bubble.classList.toggle('bubble--pas', bid === 'pas');
  }
}

function renderActions(state: GameState, handlers: Handlers): void {
  const container = el('actions');
  const myTurn = state.turn === HUMAN && state.pendingWinner === null;

  if (state.phase === 'bidding' && myTurn) {
    const label = document.createElement('span');
    label.className = 'actions__label';
    label.textContent = 'Licitezi:';

    const buttons: HTMLElement[] = [label];
    for (let value = MIN_BID; value <= MAX_BID; value++) {
      const button = document.createElement('button');
      button.className = 'btn';
      button.textContent = String(value);
      button.disabled = value <= state.highestBid;
      button.addEventListener('click', () => handlers.onBid(value));
      buttons.push(button);
    }

    const pass = document.createElement('button');
    pass.className = 'btn btn--pas';
    pass.textContent = 'Pas';
    pass.addEventListener('click', handlers.onPass);
    buttons.push(pass);

    container.replaceChildren(...buttons);
    return;
  }

  if (state.phase === 'atu' && myTurn) {
    const label = document.createElement('span');
    label.className = 'actions__label';
    label.textContent = 'Alege atu:';

    const buttons = SUITS.map((suit) => {
      const button = document.createElement('button');
      button.className = 'btn btn--suit';
      button.innerHTML = `${suitSvg(suit)}<span>${SUIT_NAMES[suit]}</span>`;
      button.addEventListener('click', () => handlers.onAtu(suit));
      return button;
    });

    container.replaceChildren(label, ...buttons);
    return;
  }

  if (container.childElementCount > 0) container.replaceChildren();
}

function renderRail(state: GameState): void {
  el('score-ns').textContent = String(state.score.ns);
  el('score-ve').textContent = String(state.score.ve);
  el('points-ns').textContent = String(state.handPoints.ns);
  el('points-ve').textContent = String(state.handPoints.ve);

  el('contract-bid').textContent = state.contract
    ? `${state.contract.bid} (${LOG_NAMES[state.contract.declarer]}) — ${state.contract.bid * 33}p`
    : '—';

  const atu = el('contract-atu');
  atu.innerHTML = state.atu ? `${suitSvg(state.atu)}${SUIT_NAMES[state.atu]}` : '—';

  const log = el('log');
  if (log.childElementCount === state.log.length) return;

  log.replaceChildren(
    ...state.log.map((entry) => {
      const item = document.createElement('li');
      item.className = `log--${entry.kind}`;
      item.innerHTML = entry.seat
        ? `<b>${LOG_NAMES[entry.seat]}</b> ${entry.text}`
        : entry.text;
      return item;
    })
  );
  log.scrollTop = log.scrollHeight;
}

function renderOverlay(state: GameState, handlers: Handlers): void {
  const overlay = el('overlay');

  if (state.phase !== 'hand-over' && state.phase !== 'match-over') {
    overlay.hidden = true;
    overlay.replaceChildren();
    return;
  }

  const signature = `${state.phase}:${state.log.length}`;
  if (overlay.dataset.sig === signature) return;
  overlay.dataset.sig = signature;

  const result = state.handResult;
  const dialog = document.createElement('div');
  dialog.className = 'dialog';

  if (state.phase === 'match-over') {
    const won = state.winner === 'ns';
    dialog.innerHTML = `
      <h2>${won ? 'Ați câștigat!' : 'Ați pierdut'}</h2>
      <p>Scor final: ${state.score.ns} — ${state.score.ve}</p>
    `;
    const button = document.createElement('button');
    button.className = 'btn';
    button.textContent = 'Joc nou';
    button.addEventListener('click', handlers.onNewGame);
    dialog.append(button);
  } else if (result) {
    dialog.innerHTML = `
      <h2>${result.made ? 'Contract realizat' : 'Contract căzut'}</h2>
      <p>${LOG_NAMES[result.contract.declarer]} a jucat ${result.contract.bid} —
         ${result.contract.bid * 33} puncte necesare</p>
      <div class="dialog__rows">
        <span>${TEAM_NAMES.ns}</span><b>${result.points.ns} p</b>
        <b>${signed(result.gained.ns)}</b>
        <span>${TEAM_NAMES.ve}</span><b>${result.points.ve} p</b>
        <b>${signed(result.gained.ve)}</b>
      </div>
      <p>Scor: ${state.score.ns} — ${state.score.ve}</p>
    `;
    const button = document.createElement('button');
    button.className = 'btn';
    button.textContent = 'Mâna următoare';
    button.addEventListener('click', handlers.onNextHand);
    dialog.append(button);
  }

  overlay.replaceChildren(dialog);
  overlay.hidden = false;
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

/** Slides the finished trick towards the seat that won it. */
export function animateTrickCollection(winner: Seat): void {
  const container = el('trick');
  container.dataset.winner = winner;
  container.classList.add('trick--collecting');
}

/** Flashes a short message over the felt. */
export function announce(text: string, ms = 1600): void {
  const node = el('announce');
  node.textContent = text;
  node.classList.add('announce--on');
  window.setTimeout(() => node.classList.remove('announce--on'), ms);
}

export function canHumanDeclare(state: GameState, card: Card): boolean {
  return canDeclareCruce(state.hands[HUMAN], card, state.trick.length === 0, state.declaredCruci);
}
