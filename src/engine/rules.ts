/** The rules of Cruce: seating, legal play, trick resolution, cruci, scoring. */

import type { Card, Suit } from './cards';
import { trickRank } from './cards';

/** Clockwise order of play. */
export const SEATS = ['sud', 'vest', 'nord', 'est'] as const;
export type Seat = (typeof SEATS)[number];

export type TeamId = 'ns' | 've';

export interface PlayedCard {
  readonly seat: Seat;
  readonly card: Card;
}

export interface Contract {
  readonly bid: number;
  readonly declarer: Seat;
}

/** Points one game point is worth. */
export const POINTS_PER_UNIT = 33;
export const MIN_BID = 2;
export const MAX_BID = 6;
export const TARGET_SCORE = 11;

export const SEAT_NAMES: Record<Seat, string> = {
  sud: 'Tu',
  vest: 'Vest',
  nord: 'Nord',
  est: 'Est',
};

export const TEAM_NAMES: Record<TeamId, string> = {
  ns: 'Noi',
  ve: 'Ei',
};

export function teamOf(seat: Seat): TeamId {
  return seat === 'sud' || seat === 'nord' ? 'ns' : 've';
}

export function nextSeat(seat: Seat): Seat {
  return SEATS[(SEATS.indexOf(seat) + 1) % SEATS.length];
}

export function partnerOf(seat: Seat): Seat {
  return SEATS[(SEATS.indexOf(seat) + 2) % SEATS.length];
}

/**
 * Cards playable from `hand` into `trick`. Follow the led suit if able;
 * otherwise anything goes — beating and trumping are never compulsory.
 */
export function legalMoves(hand: readonly Card[], trick: readonly PlayedCard[]): Card[] {
  if (trick.length === 0) return [...hand];
  const led = trick[0].card.suit;
  const followers = hand.filter((card) => card.suit === led);
  return followers.length > 0 ? followers : [...hand];
}

/** The seat that takes the trick: highest atu, else highest card of the led suit. */
export function trickWinner(trick: readonly PlayedCard[], atu: Suit | null): Seat {
  const led = trick[0].card.suit;
  const trumped = atu !== null && trick.some((play) => play.card.suit === atu);
  const suit = trumped ? (atu as Suit) : led;

  let best = trick.find((play) => play.card.suit === suit) as PlayedCard;
  for (const play of trick) {
    if (play.card.suit !== suit) continue;
    if (trickRank(play.card) > trickRank(best.card)) best = play;
  }
  return best.seat;
}

/** Suits in which the hand holds both king and queen. */
export function crucileIn(hand: readonly Card[]): Suit[] {
  const kings = new Set(hand.filter((c) => c.rank === 'K').map((c) => c.suit));
  return hand.filter((c) => c.rank === 'Q' && kings.has(c.suit)).map((c) => c.suit);
}

export function cruceValue(suit: Suit, atu: Suit | null): number {
  return suit === atu ? 40 : 20;
}

/**
 * A cruce is announced by leading either half of a pair still held in hand,
 * and only once per suit per deal.
 */
export function canDeclareCruce(
  hand: readonly Card[],
  card: Card,
  isLead: boolean,
  alreadyDeclared: readonly Suit[]
): boolean {
  if (!isLead) return false;
  if (card.rank !== 'K' && card.rank !== 'Q') return false;
  if (alreadyDeclared.includes(card.suit)) return false;
  return crucileIn(hand).includes(card.suit);
}

/**
 * Game points for a finished hand. The declaring team swings ±bid on whether it
 * reached `bid × 33`; the defenders bank a point per full 33 they took.
 */
export function scoreHand(contract: Contract, points: Record<TeamId, number>): Record<TeamId, number> {
  const declaring = teamOf(contract.declarer);
  const defending: TeamId = declaring === 'ns' ? 've' : 'ns';
  const target = contract.bid * POINTS_PER_UNIT;

  return {
    [declaring]: points[declaring] >= target ? contract.bid : -contract.bid,
    [defending]: Math.floor(points[defending] / POINTS_PER_UNIT),
  } as Record<TeamId, number>;
}
