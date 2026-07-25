/** How the computer seats choose a card to play. */

import type { Card, Suit } from '../engine/cards';
import { buildDeck, cardId, cardValue, totalValue, trickRank } from '../engine/cards';
import {
  canDeclareCruce,
  crucileIn,
  cruceValue,
  legalMoves,
  partnerOf,
  teamOf,
  trickWinner,
  type PlayedCard,
  type Seat,
} from '../engine/rules';
import type { GameState } from '../engine/game';

export interface PlayChoice {
  readonly card: Card;
  readonly declareCruce: boolean;
}

export function decidePlay(state: GameState, seat: Seat): PlayChoice {
  const hand = state.hands[seat];
  const legal = legalMoves(hand, state.trick);
  if (state.trick.length === 0) return lead(state, seat, legal);
  return { card: follow(state, seat, legal), declareCruce: false };
}

/** Cards of a suit still unseen — not in our hand, not yet on the table. */
function outstanding(state: GameState, seat: Seat, suit: Suit): Card[] {
  const seen = new Set([
    ...state.hands[seat].map(cardId),
    ...state.played.map(cardId),
    ...state.trick.map((play) => cardId(play.card)),
  ]);
  return buildDeck().filter((card) => card.suit === suit && !seen.has(cardId(card)));
}

/** True if nothing another player still holds can beat this card in its suit. */
function isTopOfSuit(state: GameState, seat: Seat, card: Card): boolean {
  return outstanding(state, seat, card.suit).every(
    (other) => trickRank(other) < trickRank(card)
  );
}

function lowestValue(cards: readonly Card[]): Card {
  return [...cards].sort(
    (a, b) => cardValue(a) - cardValue(b) || trickRank(a) - trickRank(b)
  )[0];
}

function highestValue(cards: readonly Card[]): Card {
  return [...cards].sort(
    (a, b) => cardValue(b) - cardValue(a) || trickRank(b) - trickRank(a)
  )[0];
}

function lead(state: GameState, seat: Seat, legal: readonly Card[]): PlayChoice {
  const hand = state.hands[seat];

  // Free points: announce the most valuable cruce we still hold.
  const cruci = crucileIn(hand)
    .filter((suit) => canDeclareCruce(hand, { suit, rank: 'K' }, true, state.declaredCruci))
    .sort((a, b) => cruceValue(b, state.atu) - cruceValue(a, state.atu));
  if (cruci.length > 0) {
    const suit = cruci[0];
    return { card: { suit, rank: 'K' }, declareCruce: true };
  }

  const trumps = legal.filter((card) => card.suit === state.atu);
  const sideCards = legal.filter((card) => card.suit !== state.atu);

  // Draw trumps while we hold the long, strong holding.
  if (trumps.length >= 3 && trumps.some((card) => isTopOfSuit(state, seat, card))) {
    return { card: highestValue(trumps.filter((c) => isTopOfSuit(state, seat, c))), declareCruce: false };
  }

  // Cash a side winner that nobody can beat on rank.
  const winners = sideCards.filter((card) => isTopOfSuit(state, seat, card));
  if (winners.length > 0) return { card: highestValue(winners), declareCruce: false };

  // Otherwise give away as little as possible, keeping trumps back.
  return { card: lowestValue(sideCards.length > 0 ? sideCards : legal), declareCruce: false };
}

function follow(state: GameState, seat: Seat, legal: readonly Card[]): Card {
  const leader = trickWinner(state.trick, state.atu);
  const pot = totalValue(state.trick.map((play) => play.card));
  const isLast = state.trick.length === 3;
  const partnerLeads = leader === partnerOf(seat);

  if (partnerLeads && (isLast || partnerHolds(state, seat))) {
    return highestValue(legal); // feed the partner's trick
  }
  if (partnerLeads) {
    return lowestValue(legal); // it may still be stolen; stay cheap
  }

  const winners = legal.filter((card) => wouldWin(state, seat, card));
  if (winners.length === 0) return lowestValue(legal);

  // Take it when the trick is worth taking, or when it is the last chance to.
  const cheapest = lowestValue(winners);
  if (isLast || pot >= 10 || cardValue(cheapest) <= 4) return cheapest;
  return lowestValue(legal);
}

/** Whether the partner's winning card is safe from the seats still to play. */
function partnerHolds(state: GameState, seat: Seat): boolean {
  const winning = state.trick.find(
    (play) => play.seat === trickWinner(state.trick, state.atu)
  ) as PlayedCard;
  if (state.atu !== null && winning.card.suit !== state.atu) return false;
  return isTopOfSuit(state, seat, winning.card);
}

function wouldWin(state: GameState, seat: Seat, card: Card): boolean {
  const trick = [...state.trick, { seat, card }];
  return trickWinner(trick, state.atu) === seat;
}

export { teamOf };
