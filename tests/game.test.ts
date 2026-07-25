import { describe, test, expect } from 'vitest';
import type { Card, Suit } from '../src/engine/cards';
import { cardId } from '../src/engine/cards';
import type { Seat } from '../src/engine/rules';
import { newGame, apply, type GameState } from '../src/engine/game';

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

/** A game in the playing phase with hands we control. */
function playingState(overrides: Partial<GameState> = {}): GameState {
  const base = newGame(rng(1));
  return {
    ...base,
    phase: 'playing',
    contract: { bid: 2, declarer: 'sud' },
    atu: 'verde',
    turn: 'sud',
    trickLeader: 'sud',
    hands: {
      sud: [c('rosu', 'K'), c('rosu', 'Q'), c('verde', 'A')],
      vest: [c('rosu', '9'), c('duba', 'A'), c('verde', '9')],
      nord: [c('rosu', 'J'), c('duba', 'K'), c('verde', 'J')],
      est: [c('rosu', '10'), c('duba', 'Q'), c('verde', 'Q')],
    },
    ...overrides,
  };
}

/** Play out one full trick, leaving it resolved. */
function playTrick(state: GameState, cards: Card[]): GameState {
  let next = state;
  for (const card of cards) {
    next = apply(next, { type: 'play', seat: next.turn, card });
  }
  return apply(next, { type: 'resolve-trick' });
}

describe('a new game', () => {
  const game = newGame(rng(3));

  test('deals six cards to every seat', () => {
    for (const seat of ['sud', 'vest', 'nord', 'est'] as Seat[]) {
      expect(game.hands[seat]).toHaveLength(6);
    }
  });

  test('deals the whole deck exactly once', () => {
    const dealt = Object.values(game.hands).flat().map(cardId);
    expect(new Set(dealt).size).toBe(24);
  });

  test('opens in the bidding phase with nobody committed', () => {
    expect(game.phase).toBe('bidding');
    expect(game.contract).toBeNull();
    expect(game.atu).toBeNull();
  });

  test('starts the auction to the dealer’s left', () => {
    expect(game.turn).toBe('sud');
    expect(game.dealer).toBe('est');
  });

  test('starts both teams on zero', () => {
    expect(game.score).toEqual({ ns: 0, ve: 0 });
  });
});

describe('bidding', () => {
  test('records a bid and moves to the next seat', () => {
    const state = apply(newGame(rng(3)), { type: 'bid', seat: 'sud', value: 3 });
    expect(state.highestBid).toBe(3);
    expect(state.highestBidder).toBe('sud');
    expect(state.turn).toBe('vest');
  });

  test('rejects a bid below the minimum', () => {
    expect(() => apply(newGame(rng(3)), { type: 'bid', seat: 'sud', value: 1 })).toThrow();
  });

  test('rejects a bid above the maximum', () => {
    expect(() => apply(newGame(rng(3)), { type: 'bid', seat: 'sud', value: 7 })).toThrow();
  });

  test('rejects a bid that does not raise the current one', () => {
    const state = apply(newGame(rng(3)), { type: 'bid', seat: 'sud', value: 3 });
    expect(() => apply(state, { type: 'bid', seat: 'vest', value: 3 })).toThrow();
  });

  test('rejects a bid out of turn', () => {
    expect(() => apply(newGame(rng(3)), { type: 'bid', seat: 'nord', value: 3 })).toThrow();
  });

  test('skips seats that have already passed', () => {
    let state = newGame(rng(3));
    state = apply(state, { type: 'pass', seat: 'sud' });
    state = apply(state, { type: 'bid', seat: 'vest', value: 2 });
    state = apply(state, { type: 'bid', seat: 'nord', value: 3 });
    state = apply(state, { type: 'pass', seat: 'est' });
    expect(state.turn).toBe('vest');
  });

  test('ends when everyone but the top bidder has passed', () => {
    let state = newGame(rng(3));
    state = apply(state, { type: 'bid', seat: 'sud', value: 4 });
    state = apply(state, { type: 'pass', seat: 'vest' });
    state = apply(state, { type: 'pass', seat: 'nord' });
    state = apply(state, { type: 'pass', seat: 'est' });
    expect(state.phase).toBe('atu');
    expect(state.contract).toEqual({ bid: 4, declarer: 'sud' });
    expect(state.turn).toBe('sud');
  });

  test('redeals when all four players pass', () => {
    let state = newGame(rng(3));
    const firstHand = state.hands.sud.map(cardId);
    for (const seat of ['sud', 'vest', 'nord', 'est'] as Seat[]) {
      state = apply(state, { type: 'pass', seat }, rng(99));
    }
    expect(state.phase).toBe('bidding');
    expect(state.dealer).toBe('sud');
    expect(state.turn).toBe('vest');
    expect(state.hands.sud.map(cardId)).not.toEqual(firstHand);
  });
});

describe('choosing atu', () => {
  const bidWon = (): GameState => {
    let state = newGame(rng(3));
    state = apply(state, { type: 'bid', seat: 'sud', value: 2 });
    state = apply(state, { type: 'pass', seat: 'vest' });
    state = apply(state, { type: 'pass', seat: 'nord' });
    return apply(state, { type: 'pass', seat: 'est' });
  };

  test('sets the trump suit and starts play with the declarer on lead', () => {
    const state = apply(bidWon(), { type: 'choose-atu', suit: 'duba' });
    expect(state.atu).toBe('duba');
    expect(state.phase).toBe('playing');
    expect(state.turn).toBe('sud');
    expect(state.trickLeader).toBe('sud');
  });
});

describe('playing a trick', () => {
  test('moves the played card from hand to trick', () => {
    const state = apply(playingState(), { type: 'play', seat: 'sud', card: c('verde', 'A') });
    expect(state.hands.sud.map(cardId)).not.toContain(cardId(c('verde', 'A')));
    expect(state.trick).toHaveLength(1);
    expect(state.turn).toBe('vest');
  });

  test('rejects a card that is not in hand', () => {
    expect(() =>
      apply(playingState(), { type: 'play', seat: 'sud', card: c('ghinda', 'A') })
    ).toThrow();
  });

  test('rejects playing out of turn', () => {
    expect(() =>
      apply(playingState(), { type: 'play', seat: 'vest', card: c('duba', 'A') })
    ).toThrow();
  });

  test('rejects a card that fails to follow the led suit', () => {
    const state = apply(playingState(), { type: 'play', seat: 'sud', card: c('rosu', 'K') });
    expect(() => apply(state, { type: 'play', seat: 'vest', card: c('duba', 'A') })).toThrow();
  });

  test('holds the completed trick until it is resolved', () => {
    let state = playingState();
    for (const card of [c('rosu', 'K'), c('rosu', '9'), c('rosu', 'J'), c('rosu', '10')]) {
      state = apply(state, { type: 'play', seat: state.turn, card });
    }
    expect(state.trick).toHaveLength(4);
    expect(state.pendingWinner).toBe('est');
  });

  test('awards the trick’s points and the lead to the winner', () => {
    const state = playTrick(playingState(), [
      c('rosu', 'K'),
      c('rosu', '9'),
      c('rosu', 'J'),
      c('rosu', '10'),
    ]);
    expect(state.handPoints.ve).toBe(16);
    expect(state.handPoints.ns).toBe(0);
    expect(state.turn).toBe('est');
    expect(state.trick).toHaveLength(0);
  });

  test('lets atu steal a trick led in another suit', () => {
    const state = playTrick(playingState({ turn: 'vest', trickLeader: 'vest' }), [
      c('duba', 'A'),
      c('duba', 'K'),
      c('duba', 'Q'),
      c('verde', 'A'),
    ]);
    expect(state.turn).toBe('sud');
    expect(state.handPoints.ns).toBe(29);
  });
});

describe('declaring a cruce', () => {
  test('adds twenty points for a plain suit', () => {
    const state = apply(playingState(), {
      type: 'play',
      seat: 'sud',
      card: c('rosu', 'K'),
      declareCruce: true,
    });
    expect(state.handPoints.ns).toBe(20);
    expect(state.declaredCruci).toContain('rosu');
  });

  test('adds forty points when the suit is atu', () => {
    const state = apply(
      playingState({
        atu: 'rosu',
        hands: {
          sud: [c('rosu', 'K'), c('rosu', 'Q'), c('verde', 'A')],
          vest: [c('rosu', '9'), c('duba', 'A'), c('verde', '9')],
          nord: [c('rosu', 'J'), c('duba', 'K'), c('verde', 'J')],
          est: [c('rosu', '10'), c('duba', 'Q'), c('verde', 'Q')],
        },
      }),
      { type: 'play', seat: 'sud', card: c('rosu', 'K'), declareCruce: true }
    );
    expect(state.handPoints.ns).toBe(40);
  });

  test('rejects a declaration made while following', () => {
    const state = apply(playingState(), { type: 'play', seat: 'sud', card: c('verde', 'A') });
    expect(() =>
      apply(state, { type: 'play', seat: 'vest', card: c('verde', '9'), declareCruce: true })
    ).toThrow();
  });
});

/**
 * A three-trick deal with a known outcome: sud declares a 40-point cruce in atu,
 * the defenders take the first two tricks (50 points), sud trumps the last (28).
 * Final hand points: ns 68, ve 50.
 */
function scriptedDeal(overrides: Partial<GameState> = {}): GameState {
  return playingState({
    atu: 'rosu',
    hands: {
      sud: [c('rosu', 'K'), c('rosu', 'Q'), c('verde', '9')],
      vest: [c('rosu', 'A'), c('verde', 'A'), c('duba', 'A')],
      nord: [c('rosu', '9'), c('verde', '10'), c('duba', '10')],
      est: [c('rosu', '10'), c('verde', 'K'), c('duba', 'K')],
    },
    ...overrides,
  });
}

function playScriptedDeal(overrides: Partial<GameState> = {}): GameState {
  let state = scriptedDeal(overrides);
  state = apply(state, { type: 'play', seat: 'sud', card: c('rosu', 'K'), declareCruce: true });
  state = apply(state, { type: 'play', seat: 'vest', card: c('rosu', 'A') });
  state = apply(state, { type: 'play', seat: 'nord', card: c('rosu', '9') });
  state = apply(state, { type: 'play', seat: 'est', card: c('rosu', '10') });
  state = apply(state, { type: 'resolve-trick' });
  state = playTrick(state, [c('duba', 'A'), c('duba', '10'), c('duba', 'K'), c('verde', '9')]);
  state = playTrick(state, [c('verde', 'A'), c('verde', '10'), c('verde', 'K'), c('rosu', 'Q')]);
  return state;
}

describe('finishing a hand', () => {
  test('ends the hand once the last card is played', () => {
    expect(playScriptedDeal().phase).toBe('hand-over');
  });

  test('counts captured cards and declared cruci together', () => {
    const state = playScriptedDeal();
    expect(state.handPoints.ns).toBe(68); // 40 cruce in atu + 28 from the last trick
    expect(state.handPoints.ve).toBe(50);
  });

  test('scores a made contract as the bid', () => {
    expect(playScriptedDeal().score.ns).toBe(2); // 68 >= 2 x 33
  });

  test('scores a failed contract as minus the bid', () => {
    const state = playScriptedDeal({ contract: { bid: 3, declarer: 'sud' } });
    expect(state.score.ns).toBe(-3); // 68 < 3 x 33
  });

  test('gives the defenders a point for each full thirty-three they took', () => {
    expect(playScriptedDeal().score.ve).toBe(1); // floor(50 / 33)
  });

  test('deals a fresh hand with the next dealer on request', () => {
    const state = apply(playScriptedDeal(), { type: 'next-hand' }, rng(5));
    expect(state.phase).toBe('bidding');
    expect(state.dealer).toBe('sud');
    expect(state.turn).toBe('vest');
    expect(state.hands.sud).toHaveLength(6);
    expect(state.handPoints).toEqual({ ns: 0, ve: 0 });
    expect(state.contract).toBeNull();
    expect(state.score.ns).toBe(2);
  });
});

describe('winning the match', () => {
  test('ends at eleven game points', () => {
    const state = playScriptedDeal({ score: { ns: 9, ve: 0 } });
    expect(state.score.ns).toBe(11);
    expect(state.phase).toBe('match-over');
    expect(state.winner).toBe('ns');
  });

  test('keeps playing below eleven', () => {
    const state = playScriptedDeal({ score: { ns: 5, ve: 0 } });
    expect(state.phase).toBe('hand-over');
    expect(state.winner).toBeNull();
  });

  test('awards a shared crossing of the line to the bidding team', () => {
    const state = playScriptedDeal({ score: { ns: 10, ve: 10 } });
    expect(state.score.ns).toBeGreaterThanOrEqual(11);
    expect(state.score.ve).toBeGreaterThanOrEqual(11);
    expect(state.winner).toBe('ns');
  });
});
