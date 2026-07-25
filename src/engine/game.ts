/** The Cruce state machine: one pure reducer over an immutable game state. */

import type { Card, Suit } from './cards';
import { SUIT_NAMES, buildDeck, cardId, sameCard, shuffle, totalValue } from './cards';
import {
  MAX_BID,
  MIN_BID,
  SEATS,
  TARGET_SCORE,
  canDeclareCruce,
  cruceValue,
  legalMoves,
  nextSeat,
  scoreHand,
  teamOf,
  trickWinner,
  type Contract,
  type PlayedCard,
  type Seat,
  type TeamId,
} from './rules';

export type Phase = 'bidding' | 'atu' | 'playing' | 'hand-over' | 'match-over';

export interface LogEntry {
  readonly text: string;
  readonly seat: Seat | null;
  readonly kind: 'bid' | 'atu' | 'cruce' | 'trick' | 'hand' | 'match';
}

export interface GameState {
  readonly phase: Phase;
  readonly dealer: Seat;
  readonly turn: Seat;
  readonly hands: Record<Seat, Card[]>;
  /** Bid announced by each seat this auction; null while still to speak. */
  readonly bids: Record<Seat, number | 'pas' | null>;
  readonly highestBid: number;
  readonly highestBidder: Seat | null;
  readonly contract: Contract | null;
  readonly atu: Suit | null;
  readonly trick: PlayedCard[];
  readonly trickLeader: Seat;
  /** Set once the fourth card lands, until `resolve-trick` clears the table. */
  readonly pendingWinner: Seat | null;
  readonly lastTrick: { plays: PlayedCard[]; winner: Seat } | null;
  readonly tricksWon: Record<TeamId, number>;
  readonly declaredCruci: Suit[];
  /** Every card played so far this deal, for reading the table. */
  readonly played: Card[];
  readonly handPoints: Record<TeamId, number>;
  readonly score: Record<TeamId, number>;
  readonly handResult: HandResult | null;
  readonly winner: TeamId | null;
  readonly log: LogEntry[];
}

export interface HandResult {
  readonly contract: Contract;
  readonly points: Record<TeamId, number>;
  readonly gained: Record<TeamId, number>;
  readonly made: boolean;
}

export type Action =
  | { type: 'bid'; seat: Seat; value: number }
  | { type: 'pass'; seat: Seat }
  | { type: 'choose-atu'; suit: Suit }
  | { type: 'play'; seat: Seat; card: Card; declareCruce?: boolean }
  | { type: 'resolve-trick' }
  | { type: 'next-hand' };

export type Rng = () => number;

const HAND_SIZE = 6;

function deal(rng: Rng): Record<Seat, Card[]> {
  const deck = shuffle(buildDeck(), rng);
  const hands = {} as Record<Seat, Card[]>;
  SEATS.forEach((seat, i) => {
    hands[seat] = deck.slice(i * HAND_SIZE, (i + 1) * HAND_SIZE);
  });
  return hands;
}

function emptyBids(): Record<Seat, number | 'pas' | null> {
  return { sud: null, vest: null, nord: null, est: null };
}

export function newGame(rng: Rng = Math.random): GameState {
  const dealer: Seat = 'est';
  return {
    phase: 'bidding',
    dealer,
    turn: nextSeat(dealer),
    hands: deal(rng),
    bids: emptyBids(),
    highestBid: 0,
    highestBidder: null,
    contract: null,
    atu: null,
    trick: [],
    trickLeader: nextSeat(dealer),
    pendingWinner: null,
    lastTrick: null,
    tricksWon: { ns: 0, ve: 0 },
    declaredCruci: [],
    played: [],
    handPoints: { ns: 0, ve: 0 },
    score: { ns: 0, ve: 0 },
    handResult: null,
    winner: null,
    log: [],
  };
}

/** Fresh deal on the same match score, with the deal moving one seat along. */
function startHand(state: GameState, rng: Rng, log: LogEntry[]): GameState {
  const dealer = nextSeat(state.dealer);
  return {
    ...state,
    phase: 'bidding',
    dealer,
    turn: nextSeat(dealer),
    hands: deal(rng),
    bids: emptyBids(),
    highestBid: 0,
    highestBidder: null,
    contract: null,
    atu: null,
    trick: [],
    trickLeader: nextSeat(dealer),
    pendingWinner: null,
    lastTrick: null,
    tricksWon: { ns: 0, ve: 0 },
    declaredCruci: [],
    played: [],
    handPoints: { ns: 0, ve: 0 },
    handResult: null,
    log,
  };
}

function note(log: readonly LogEntry[], entry: LogEntry): LogEntry[] {
  return [...log, entry];
}

/** Next seat still in the auction. */
function nextBidder(bids: Record<Seat, number | 'pas' | null>, from: Seat): Seat {
  let seat = nextSeat(from);
  while (bids[seat] === 'pas') seat = nextSeat(seat);
  return seat;
}

function stillBidding(bids: Record<Seat, number | 'pas' | null>): Seat[] {
  return SEATS.filter((seat) => bids[seat] !== 'pas');
}

export function apply(state: GameState, action: Action, rng: Rng = Math.random): GameState {
  switch (action.type) {
    case 'bid':
      return applyBid(state, action.seat, action.value);
    case 'pass':
      return applyPass(state, action.seat, rng);
    case 'choose-atu':
      return applyAtu(state, action.suit);
    case 'play':
      return applyPlay(state, action.seat, action.card, action.declareCruce ?? false);
    case 'resolve-trick':
      return applyResolveTrick(state);
    case 'next-hand':
      return applyNextHand(state, rng);
  }
}

function applyBid(state: GameState, seat: Seat, value: number): GameState {
  if (state.phase !== 'bidding') throw new Error('Nu se licitează acum.');
  if (state.turn !== seat) throw new Error(`Nu este rândul lui ${seat}.`);
  if (!Number.isInteger(value) || value < MIN_BID || value > MAX_BID) {
    throw new Error(`Licitația trebuie să fie între ${MIN_BID} și ${MAX_BID}.`);
  }
  if (value <= state.highestBid) throw new Error('Licitația trebuie să crească.');

  const bids = { ...state.bids, [seat]: value };
  return closeAuctionIfDone({
    ...state,
    bids,
    highestBid: value,
    highestBidder: seat,
    turn: nextBidder(bids, seat),
    log: note(state.log, { text: `a licitat ${value}`, seat, kind: 'bid' }),
  });
}

function applyPass(state: GameState, seat: Seat, rng: Rng): GameState {
  if (state.phase !== 'bidding') throw new Error('Nu se licitează acum.');
  if (state.turn !== seat) throw new Error(`Nu este rândul lui ${seat}.`);

  const bids = { ...state.bids, [seat]: 'pas' as const };
  const log = note(state.log, { text: 'a pasat', seat, kind: 'bid' });

  if (stillBidding(bids).length === 0) {
    return startHand(
      state,
      rng,
      note(log, { text: 'Toți au pasat — se împart din nou.', seat: null, kind: 'hand' })
    );
  }

  return closeAuctionIfDone({
    ...state,
    bids,
    turn: nextBidder(bids, seat),
    log,
  });
}

/** The auction ends when a bid stands and everyone else has passed. */
function closeAuctionIfDone(state: GameState): GameState {
  const remaining = stillBidding(state.bids);
  if (state.highestBidder === null || remaining.length > 1) return state;

  const declarer = state.highestBidder;
  return {
    ...state,
    phase: 'atu',
    contract: { bid: state.highestBid, declarer },
    turn: declarer,
    trickLeader: declarer,
  };
}

function applyAtu(state: GameState, suit: Suit): GameState {
  if (state.phase !== 'atu') throw new Error('Nu se alege atu acum.');
  const declarer = (state.contract as Contract).declarer;
  return {
    ...state,
    phase: 'playing',
    atu: suit,
    turn: declarer,
    trickLeader: declarer,
    log: note(state.log, { text: `a ales atu ${SUIT_NAMES[suit]}`, seat: declarer, kind: 'atu' }),
  };
}

function applyPlay(state: GameState, seat: Seat, card: Card, declareCruce: boolean): GameState {
  if (state.phase !== 'playing') throw new Error('Nu se joacă acum.');
  if (state.pendingWinner !== null) throw new Error('Levata trebuie strânsă întâi.');
  if (state.turn !== seat) throw new Error(`Nu este rândul lui ${seat}.`);

  const hand = state.hands[seat];
  if (!hand.some((held) => sameCard(held, card))) throw new Error('Cartea nu este în mână.');
  if (!legalMoves(hand, state.trick).some((legal) => sameCard(legal, card))) {
    throw new Error('Trebuie să răspunzi la culoare.');
  }

  const isLead = state.trick.length === 0;
  let handPoints = state.handPoints;
  let declaredCruci = state.declaredCruci;
  let log = state.log;

  if (declareCruce) {
    if (!canDeclareCruce(hand, card, isLead, state.declaredCruci)) {
      throw new Error('Nu poți anunța cruce acum.');
    }
    const team = teamOf(seat);
    const value = cruceValue(card.suit, state.atu);
    handPoints = { ...handPoints, [team]: handPoints[team] + value };
    declaredCruci = [...declaredCruci, card.suit];
    log = note(log, { text: `cruce în ${SUIT_NAMES[card.suit]} (+${value})`, seat, kind: 'cruce' });
  }

  const hands = {
    ...state.hands,
    [seat]: hand.filter((held) => cardId(held) !== cardId(card)),
  };
  const trick = [...state.trick, { seat, card }];
  const complete = trick.length === SEATS.length;

  return {
    ...state,
    hands,
    trick,
    played: [...state.played, card],
    handPoints,
    declaredCruci,
    log,
    pendingWinner: complete ? trickWinner(trick, state.atu) : null,
    turn: complete ? seat : nextSeat(seat),
  };
}

function applyResolveTrick(state: GameState): GameState {
  if (state.pendingWinner === null) throw new Error('Levata nu este completă.');

  const winner = state.pendingWinner;
  const team = teamOf(winner);
  const points = totalValue(state.trick.map((play) => play.card));

  const resolved: GameState = {
    ...state,
    handPoints: { ...state.handPoints, [team]: state.handPoints[team] + points },
    tricksWon: { ...state.tricksWon, [team]: state.tricksWon[team] + 1 },
    lastTrick: { plays: state.trick, winner },
    trick: [],
    pendingWinner: null,
    turn: winner,
    trickLeader: winner,
    log: note(state.log, { text: `a luat levata (+${points})`, seat: winner, kind: 'trick' }),
  };

  const cardsLeft = SEATS.some((seat) => resolved.hands[seat].length > 0);
  return cardsLeft ? resolved : finishHand(resolved);
}

function finishHand(state: GameState): GameState {
  const contract = state.contract as Contract;
  const gained = scoreHand(contract, state.handPoints);
  const score = {
    ns: state.score.ns + gained.ns,
    ve: state.score.ve + gained.ve,
  };
  const declaring = teamOf(contract.declarer);
  const made = gained[declaring] > 0;

  const log = note(state.log, {
    text: made
      ? `Contractul de ${contract.bid} a fost realizat (${state.handPoints[declaring]} puncte).`
      : `Contractul de ${contract.bid} a căzut (${state.handPoints[declaring]} puncte).`,
    seat: null,
    kind: 'hand',
  });

  const winner = matchWinner(score, declaring);
  return {
    ...state,
    phase: winner ? 'match-over' : 'hand-over',
    score,
    winner,
    handResult: { contract, points: state.handPoints, gained, made },
    log: winner
      ? note(log, { text: `Jocul s-a încheiat.`, seat: null, kind: 'match' })
      : log,
  };
}

/** Both teams over the line in the same hand: the bidding team takes it. */
function matchWinner(score: Record<TeamId, number>, declaring: TeamId): TeamId | null {
  const ns = score.ns >= TARGET_SCORE;
  const ve = score.ve >= TARGET_SCORE;
  if (ns && ve) return declaring;
  if (ns) return 'ns';
  if (ve) return 've';
  return null;
}

function applyNextHand(state: GameState, rng: Rng): GameState {
  if (state.phase !== 'hand-over') throw new Error('Mâna nu s-a terminat.');
  return startHand(state, rng, state.log);
}
