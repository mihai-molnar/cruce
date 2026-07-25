/** How the computer seats value a hand and decide what to bid. */

import type { Card, Suit } from '../engine/cards';
import { SUITS, cardValue } from '../engine/cards';
import { MAX_BID, MIN_BID, POINTS_PER_UNIT, crucileIn } from '../engine/rules';

/**
 * Rough points the hand should take with `atu` as trump. Trumps are counted at
 * close to face value, side aces and tens at a discount for the risk of being
 * trumped, and cruci at their announced value.
 */
export function estimateTake(hand: readonly Card[], atu: Suit): number {
  const trumps = hand.filter((card) => card.suit === atu);
  let estimate = trumps.reduce((sum, card) => sum + cardValue(card) + 3, 0);

  // Length in trumps pulls the opponents' trumps out and promotes the rest.
  if (trumps.length >= 4) estimate += 12;
  else if (trumps.length === 3) estimate += 6;

  for (const card of hand) {
    if (card.suit === atu) continue;
    if (card.rank === 'A') estimate += 8;
    else if (card.rank === '10') estimate += 4;
  }

  for (const suit of crucileIn(hand)) {
    estimate += suit === atu ? 40 : 20;
  }

  return estimate;
}

export function chooseAtu(hand: readonly Card[]): Suit {
  let best: Suit = SUITS[0];
  let bestEstimate = -Infinity;
  for (const suit of SUITS) {
    const estimate = estimateTake(hand, suit);
    if (estimate > bestEstimate) {
      bestEstimate = estimate;
      best = suit;
    }
  }
  return best;
}

/**
 * The bid this hand supports, or null to pass. The estimate is shaded down a
 * little: a hand that misses its contract loses the bid outright, so overbidding
 * costs more than passing.
 */
export function decideBid(hand: readonly Card[], highestBid: number): number | null {
  const estimate = estimateTake(hand, chooseAtu(hand));
  const supported = Math.floor((estimate - 8) / POINTS_PER_UNIT);
  const bid = Math.min(supported, MAX_BID);

  if (bid < MIN_BID || bid <= highestBid) return null;
  return bid;
}
