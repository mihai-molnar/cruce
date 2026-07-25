import { describe, test, expect } from 'vitest';
import {
  SUITS,
  RANKS,
  buildDeck,
  cardValue,
  trickRank,
  cardId,
  parseCard,
  shuffle,
} from '../src/engine/cards';

describe('deck', () => {
  test('contains 24 cards, six per suit', () => {
    const deck = buildDeck();
    expect(deck).toHaveLength(24);
    for (const suit of SUITS) {
      expect(deck.filter((c) => c.suit === suit)).toHaveLength(6);
    }
  });

  test('holds 120 points in total', () => {
    const total = buildDeck().reduce((sum, c) => sum + cardValue(c), 0);
    expect(total).toBe(120);
  });

  test('has no duplicate cards', () => {
    const ids = buildDeck().map(cardId);
    expect(new Set(ids).size).toBe(24);
  });
});

describe('card values', () => {
  test.each([
    ['A', 11],
    ['10', 10],
    ['K', 4],
    ['Q', 3],
    ['J', 2],
    ['9', 0],
  ] as const)('%s is worth %i points', (rank, value) => {
    expect(cardValue({ suit: 'ghinda', rank })).toBe(value);
  });
});

describe('trick ranking', () => {
  test('orders A > 10 > K > Q > J > 9', () => {
    const ordered = [...RANKS].sort(
      (a, b) => trickRank({ suit: 'rosu', rank: b }) - trickRank({ suit: 'rosu', rank: a })
    );
    expect(ordered).toEqual(['A', '10', 'K', 'Q', 'J', '9']);
  });

  test('ten beats king', () => {
    expect(trickRank({ suit: 'rosu', rank: '10' })).toBeGreaterThan(
      trickRank({ suit: 'rosu', rank: 'K' })
    );
  });
});

describe('card ids', () => {
  test('round-trips through parseCard', () => {
    const card = { suit: 'duba', rank: '10' } as const;
    expect(parseCard(cardId(card))).toEqual(card);
  });
});

describe('shuffle', () => {
  test('preserves every card', () => {
    const deck = buildDeck();
    const shuffled = shuffle(deck, mulberry32(42));
    expect(shuffled.map(cardId).sort()).toEqual(deck.map(cardId).sort());
  });

  test('is deterministic for a given rng', () => {
    const a = shuffle(buildDeck(), mulberry32(7)).map(cardId);
    const b = shuffle(buildDeck(), mulberry32(7)).map(cardId);
    expect(a).toEqual(b);
  });

  test('does not mutate the input deck', () => {
    const deck = buildDeck();
    const before = deck.map(cardId);
    shuffle(deck, mulberry32(1));
    expect(deck.map(cardId)).toEqual(before);
  });
});

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
