import { describe, test, expect } from 'vitest';
import type { Card, Suit } from '../src/engine/cards';
import { cardId } from '../src/engine/cards';
import {
  SEATS,
  teamOf,
  nextSeat,
  legalMoves,
  trickWinner,
  crucileIn,
  canDeclareCruce,
  cruceValue,
  scoreHand,
} from '../src/engine/rules';

const c = (suit: Suit, rank: Card['rank']): Card => ({ suit, rank });
const ids = (cards: Card[]) => cards.map(cardId).sort();

describe('seating', () => {
  test('partners sit across the cross', () => {
    expect(teamOf('sud')).toBe(teamOf('nord'));
    expect(teamOf('vest')).toBe(teamOf('est'));
    expect(teamOf('sud')).not.toBe(teamOf('vest'));
  });

  test('turn order runs sud, vest, nord, est and wraps', () => {
    expect(SEATS).toEqual(['sud', 'vest', 'nord', 'est']);
    expect(nextSeat('sud')).toBe('vest');
    expect(nextSeat('est')).toBe('sud');
  });
});

describe('legal moves', () => {
  const hand = [c('rosu', '9'), c('rosu', 'A'), c('verde', 'K'), c('duba', '10')];

  test('the leader may play anything', () => {
    expect(ids(legalMoves(hand, []))).toEqual(ids(hand));
  });

  test('following requires a card of the led suit', () => {
    const trick = [{ seat: 'sud' as const, card: c('rosu', 'K') }];
    expect(ids(legalMoves(hand, trick))).toEqual(ids([c('rosu', '9'), c('rosu', 'A')]));
  });

  test('following never forces you to beat the current winner', () => {
    const trick = [{ seat: 'sud' as const, card: c('rosu', 'K') }];
    const moves = legalMoves(hand, trick);
    expect(moves.map(cardId)).toContain(cardId(c('rosu', '9')));
  });

  test('a void hand may play any card, trumping optional', () => {
    const trick = [{ seat: 'sud' as const, card: c('ghinda', 'K') }];
    expect(ids(legalMoves(hand, trick))).toEqual(ids(hand));
  });
});

describe('trick winner', () => {
  const trick = [
    { seat: 'sud' as const, card: c('rosu', 'K') },
    { seat: 'vest' as const, card: c('rosu', 'A') },
    { seat: 'nord' as const, card: c('rosu', '9') },
    { seat: 'est' as const, card: c('verde', 'A') },
  ];

  test('highest card of the led suit wins when no atu is played', () => {
    expect(trickWinner(trick, 'duba')).toBe('vest');
  });

  test('off-suit cards never win, however valuable', () => {
    expect(trickWinner(trick, null)).toBe('vest');
  });

  test('any atu beats the led suit', () => {
    expect(trickWinner(trick, 'verde')).toBe('est');
  });

  test('the highest atu wins among several', () => {
    const trumped = [
      { seat: 'sud' as const, card: c('rosu', 'A') },
      { seat: 'vest' as const, card: c('verde', '9') },
      { seat: 'nord' as const, card: c('verde', 'J') },
      { seat: 'est' as const, card: c('rosu', '10') },
    ];
    expect(trickWinner(trumped, 'verde')).toBe('nord');
  });

  test('the led suit wins when it is also atu', () => {
    expect(trickWinner(trick, 'rosu')).toBe('vest');
  });
});

describe('cruce detection', () => {
  test('finds suits where both king and queen are held', () => {
    const hand = [
      c('rosu', 'K'),
      c('rosu', 'Q'),
      c('verde', 'K'),
      c('duba', 'Q'),
      c('ghinda', 'K'),
      c('ghinda', 'Q'),
    ];
    expect(crucileIn(hand).sort()).toEqual(['ghinda', 'rosu']);
  });

  test('a lone king is not a cruce', () => {
    expect(crucileIn([c('rosu', 'K'), c('verde', 'Q')])).toEqual([]);
  });

  test('is worth 20 in a plain suit and 40 in atu', () => {
    expect(cruceValue('rosu', 'verde')).toBe(20);
    expect(cruceValue('verde', 'verde')).toBe(40);
  });
});

describe('declaring a cruce', () => {
  const hand = [c('rosu', 'K'), c('rosu', 'Q'), c('verde', 'A')];

  test('is allowed when leading the king of a held pair', () => {
    expect(canDeclareCruce(hand, c('rosu', 'K'), true, [])).toBe(true);
  });

  test('is allowed when leading the queen of a held pair', () => {
    expect(canDeclareCruce(hand, c('rosu', 'Q'), true, [])).toBe(true);
  });

  test('is not allowed when following another player', () => {
    expect(canDeclareCruce(hand, c('rosu', 'K'), false, [])).toBe(false);
  });

  test('is not allowed for a card that is not part of a pair', () => {
    expect(canDeclareCruce(hand, c('verde', 'A'), true, [])).toBe(false);
  });

  test('is not allowed twice in the same suit', () => {
    expect(canDeclareCruce(hand, c('rosu', 'K'), true, ['rosu'])).toBe(false);
  });
});

describe('scoring a hand', () => {
  test('a made contract scores the bid', () => {
    const score = scoreHand({ bid: 3, declarer: 'sud' }, { ns: 99, ve: 21 });
    expect(score.ns).toBe(3);
  });

  test('a contract made exactly on the line counts as made', () => {
    const score = scoreHand({ bid: 2, declarer: 'sud' }, { ns: 66, ve: 54 });
    expect(score.ns).toBe(2);
  });

  test('a failed contract loses the bid', () => {
    const score = scoreHand({ bid: 3, declarer: 'sud' }, { ns: 98, ve: 22 });
    expect(score.ns).toBe(-3);
  });

  test('opponents always score their own thirty-threes', () => {
    const score = scoreHand({ bid: 3, declarer: 'sud' }, { ns: 98, ve: 22 });
    expect(score.ve).toBe(0);
  });

  test('opponents score even when the contract is made', () => {
    const score = scoreHand({ bid: 2, declarer: 'sud' }, { ns: 86, ve: 34 });
    expect(score.ve).toBe(1);
  });

  test('opponent thirty-threes round down', () => {
    const score = scoreHand({ bid: 2, declarer: 'sud' }, { ns: 55, ve: 65 });
    expect(score.ve).toBe(1);
  });

  test('scores from the declarer team regardless of which seat bid', () => {
    const score = scoreHand({ bid: 4, declarer: 'est' }, { ns: 20, ve: 140 });
    expect(score.ve).toBe(4);
    expect(score.ns).toBe(0);
  });
});
