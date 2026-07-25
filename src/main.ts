/** Wires the engine, the computer seats, and the table together. */

import './style.css';
import type { Card, Suit } from './engine/cards';
import { SUIT_NAMES } from './engine/cards';
import { cruceValue, type Seat } from './engine/rules';
import { newGame, apply, type Action, type GameState } from './engine/game';
import { decideBid, chooseAtu } from './ai/bidder';
import { decidePlay } from './ai/player';
import {
  HUMAN,
  animateTrickCollection,
  announce,
  canHumanDeclare,
  render,
  type Handlers,
} from './ui/render';

const THINK_MS = 750;
const TRICK_PAUSE_MS = 1150;
const COLLECT_MS = 420;

let state: GameState = newGame();
let timer = 0;

const handlers: Handlers = {
  onBid: (value) => dispatch({ type: 'bid', seat: HUMAN, value }),
  onPass: () => dispatch({ type: 'pass', seat: HUMAN }),
  onAtu: (suit) => dispatch({ type: 'choose-atu', suit }),
  onPlay: (card) => playCard(HUMAN, card),
  onNextHand: () => dispatch({ type: 'next-hand' }),
  onNewGame: () => {
    state = newGame();
    refresh();
  },
};

function dispatch(action: Action): void {
  try {
    state = apply(state, action);
  } catch (error) {
    announce((error as Error).message, 2200);
    return;
  }
  refresh();
}

function playCard(seat: Seat, card: Card): void {
  const declareCruce = seat === HUMAN ? canHumanDeclare(state, card) : false;
  if (declareCruce) {
    announce(`Cruce în ${SUIT_NAMES[card.suit]} +${cruceValue(card.suit, state.atu)}`);
  }
  dispatch({ type: 'play', seat, card, declareCruce });
}

function refresh(): void {
  render(state, handlers);
  window.clearTimeout(timer);
  scheduleNext();
}

/** Drives the table forward: collect finished tricks, then let the AI act. */
function scheduleNext(): void {
  if (state.pendingWinner !== null) {
    const winner = state.pendingWinner;
    timer = window.setTimeout(() => {
      animateTrickCollection(winner);
      timer = window.setTimeout(() => dispatch({ type: 'resolve-trick' }), COLLECT_MS);
    }, TRICK_PAUSE_MS);
    return;
  }

  if (state.turn === HUMAN) return;

  switch (state.phase) {
    case 'bidding':
      timer = window.setTimeout(computerBid, THINK_MS);
      break;
    case 'atu':
      timer = window.setTimeout(computerAtu, THINK_MS);
      break;
    case 'playing':
      timer = window.setTimeout(computerPlay, THINK_MS);
      break;
    default:
      break;
  }
}

function computerBid(): void {
  const seat = state.turn;
  const bid = decideBid(state.hands[seat], state.highestBid);
  dispatch(bid === null ? { type: 'pass', seat } : { type: 'bid', seat, value: bid });
}

function computerAtu(): void {
  const suit: Suit = chooseAtu(state.hands[state.turn]);
  dispatch({ type: 'choose-atu', suit });
}

function computerPlay(): void {
  const seat = state.turn;
  const choice = decidePlay(state, seat);
  if (choice.declareCruce) {
    announce(`Cruce în ${SUIT_NAMES[choice.card.suit]} +${cruceValue(choice.card.suit, state.atu)}`);
  }
  dispatch({
    type: 'play',
    seat,
    card: choice.card,
    declareCruce: choice.declareCruce,
  });
}

refresh();
