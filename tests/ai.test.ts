import { describe, test, expect } from 'vitest';
import type { Card, Suit } from '../src/engine/cards';
import { cardId } from '../src/engine/cards';
import { MAX_BID, MIN_BID, legalMoves } from '../src/engine/rules';
import { newGame, apply, type GameState } from '../src/engine/game';
import { decideBid, chooseAtu } from '../src/ai/bidder';
import { decidePlay } from '../src/ai/player';

const c = (suit: Suit, rank: Card['rank']): Card => ({ suit, rank });

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STRONG = [
  c('verde', 'A'),
  c('verde', '10'),
  c('verde', 'K'),
  c('verde', 'Q'),
  c('rosu', 'A'),
  c('duba', 'A'),
];

const WEAK = [
  c('verde', '9'),
  c('rosu', '9'),
  c('rosu', 'J'),
  c('duba', '9'),
  c('duba', 'J'),
  c('ghinda', '9'),
];

describe('bidding', () => {
  test('passes on a hand with nothing in it', () => {
    expect(decideBid(WEAK, 0)).toBeNull();
  });

  test('opens on a hand with a long strong suit and a cruce', () => {
    const bid = decideBid(STRONG, 0);
    expect(bid).not.toBeNull();
    expect(bid).toBeGreaterThanOrEqual(MIN_BID);
  });

  test('never bids beyond the maximum', () => {
    expect(decideBid(STRONG, 0)).toBeLessThanOrEqual(MAX_BID);
  });

  test('either raises the standing bid or passes', () => {
    for (let highest = MIN_BID; highest <= MAX_BID; highest++) {
      const bid = decideBid(STRONG, highest);
      if (bid !== null) expect(bid).toBeGreaterThan(highest);
    }
  });

  test('passes rather than overreach against a high bid', () => {
    expect(decideBid(WEAK, 5)).toBeNull();
  });

  test('picks its longest, strongest suit as atu', () => {
    expect(chooseAtu(STRONG)).toBe('verde');
  });
});

/** A playing-phase state with hands we control. */
function playing(overrides: Partial<GameState> = {}): GameState {
  return {
    ...newGame(rng(1)),
    phase: 'playing',
    contract: { bid: 2, declarer: 'sud' },
    atu: 'verde',
    turn: 'sud',
    trickLeader: 'sud',
    hands: {
      sud: [c('rosu', 'K'), c('rosu', 'Q'), c('ghinda', '9')],
      vest: [c('rosu', 'A'), c('verde', '9'), c('duba', 'A')],
      nord: [c('rosu', '9'), c('verde', '10'), c('duba', '10')],
      est: [c('rosu', '10'), c('verde', 'K'), c('duba', 'K')],
    },
    ...overrides,
  };
}

describe('playing', () => {
  test('always chooses a legal card', () => {
    let state = newGame(rng(11));
    state = apply(state, { type: 'bid', seat: 'sud', value: 2 });
    state = apply(state, { type: 'pass', seat: 'vest' });
    state = apply(state, { type: 'pass', seat: 'nord' });
    state = apply(state, { type: 'pass', seat: 'est' });
    state = apply(state, { type: 'choose-atu', suit: chooseAtu(state.hands.sud) });

    while (state.phase === 'playing') {
      const choice = decidePlay(state, state.turn);
      const legal = legalMoves(state.hands[state.turn], state.trick).map(cardId);
      expect(legal).toContain(cardId(choice.card));
      state = apply(state, {
        type: 'play',
        seat: state.turn,
        card: choice.card,
        declareCruce: choice.declareCruce,
      });
      if (state.pendingWinner) state = apply(state, { type: 'resolve-trick' });
    }
    expect(state.phase).toBe('hand-over');
  });

  test('announces a cruce when it leads with one', () => {
    const choice = decidePlay(playing(), 'sud');
    expect(choice.declareCruce).toBe(true);
    expect(['K', 'Q']).toContain(choice.card.rank);
    expect(choice.card.suit).toBe('rosu');
  });

  test('follows the led suit', () => {
    const state = apply(playing(), { type: 'play', seat: 'sud', card: c('rosu', 'K') });
    expect(decidePlay(state, 'vest').card.suit).toBe('rosu');
  });

  test('feeds points to a partner who has the trick won', () => {
    // vest leads, nord takes it with the ace, est cannot beat it — sud plays last
    // with its partner sitting on the trick, so it should throw its ten.
    let state = playing({
      turn: 'vest',
      trickLeader: 'vest',
      hands: {
        sud: [c('duba', '10'), c('duba', '9')],
        vest: [c('rosu', 'J')],
        nord: [c('rosu', 'A')],
        est: [c('rosu', '9')],
      },
    });
    state = apply(state, { type: 'play', seat: 'vest', card: c('rosu', 'J') });
    state = apply(state, { type: 'play', seat: 'nord', card: c('rosu', 'A') });
    state = apply(state, { type: 'play', seat: 'est', card: c('rosu', '9') });

    expect(decidePlay(state, 'sud').card).toEqual(c('duba', '10'));
  });

  test('takes a valuable trick from an opponent when it can', () => {
    const state = apply(
      playing({
        turn: 'sud',
        trickLeader: 'sud',
        hands: {
          sud: [c('rosu', 'A')],
          vest: [c('rosu', '9')],
          nord: [c('rosu', 'K')],
          est: [c('verde', '9'), c('ghinda', 'J')],
        },
      }),
      { type: 'play', seat: 'sud', card: c('rosu', 'A') }
    );
    const afterVest = apply(state, { type: 'play', seat: 'vest', card: c('rosu', '9') });
    const afterNord = apply(afterVest, { type: 'play', seat: 'nord', card: c('rosu', 'K') });
    // est is void in rosu and holds the only atu: it should trump to steal 15 points.
    const choice = decidePlay(afterNord, 'est');
    expect(choice.card).toEqual(c('verde', '9'));
  });

  test('discards its cheapest card when it cannot win', () => {
    const state = apply(
      playing({
        turn: 'sud',
        trickLeader: 'sud',
        hands: {
          sud: [c('verde', 'A')],
          vest: [c('verde', '10')],
          nord: [c('rosu', '9')],
          est: [c('ghinda', 'A'), c('ghinda', '9'), c('duba', 'J')],
        },
      }),
      { type: 'play', seat: 'sud', card: c('verde', 'A') }
    );
    const afterVest = apply(state, { type: 'play', seat: 'vest', card: c('verde', '10') });
    const afterNord = apply(afterVest, { type: 'play', seat: 'nord', card: c('rosu', '9') });
    // sud (an opponent) holds the winning atu ace; est cannot beat it and should shed cheap.
    const choice = decidePlay(afterNord, 'est');
    expect(choice.card).toEqual(c('ghinda', '9'));
  });
});
