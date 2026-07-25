import { describe, test, expect } from 'vitest';
import { cardId, totalValue } from '../src/engine/cards';
import { SEATS, legalMoves, teamOf } from '../src/engine/rules';
import { newGame, apply, type GameState } from '../src/engine/game';
import { decideBid, chooseAtu } from '../src/ai/bidder';
import { decidePlay } from '../src/ai/player';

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

/** Run a whole match with every seat played by the computer. */
function playMatch(seed: number): { state: GameState; hands: number } {
  const random = rng(seed);
  let state = newGame(random);
  let hands = 0;
  let guard = 0;

  while (state.phase !== 'match-over' && guard++ < 20000) {
    switch (state.phase) {
      case 'bidding': {
        const bid = decideBid(state.hands[state.turn], state.highestBid);
        state =
          bid === null
            ? apply(state, { type: 'pass', seat: state.turn }, random)
            : apply(state, { type: 'bid', seat: state.turn, value: bid }, random);
        break;
      }
      case 'atu':
        state = apply(state, { type: 'choose-atu', suit: chooseAtu(state.hands[state.turn]) });
        break;
      case 'playing': {
        if (state.pendingWinner !== null) {
          state = apply(state, { type: 'resolve-trick' });
          break;
        }
        const choice = decidePlay(state, state.turn);
        const legal = legalMoves(state.hands[state.turn], state.trick).map(cardId);
        expect(legal).toContain(cardId(choice.card));
        state = apply(state, {
          type: 'play',
          seat: state.turn,
          card: choice.card,
          declareCruce: choice.declareCruce,
        });
        break;
      }
      case 'hand-over':
        hands++;
        state = apply(state, { type: 'next-hand' }, random);
        break;
    }
  }
  return { state, hands: hands + 1 };
}

describe('full computer-played matches', () => {
  const seeds = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89];

  test.each(seeds)('seed %i reaches a winner without an illegal move', (seed) => {
    const { state } = playMatch(seed);
    expect(state.phase).toBe('match-over');
    expect(state.winner).not.toBeNull();
    expect(Math.max(state.score.ns, state.score.ve)).toBeGreaterThanOrEqual(11);
  });

  test('every deal accounts for all 120 card points', () => {
    const random = rng(7);
    let state = newGame(random);
    state = apply(state, { type: 'bid', seat: 'sud', value: 2 });
    state = apply(state, { type: 'pass', seat: 'vest' });
    state = apply(state, { type: 'pass', seat: 'nord' });
    state = apply(state, { type: 'pass', seat: 'est' });
    state = apply(state, { type: 'choose-atu', suit: chooseAtu(state.hands.sud) });

    let cruci = 0;
    while (state.phase === 'playing') {
      if (state.pendingWinner !== null) {
        state = apply(state, { type: 'resolve-trick' });
        continue;
      }
      const seat = state.turn;
      const team = teamOf(seat);
      const choice = decidePlay(state, seat);
      const before = state.handPoints[team];
      state = apply(state, {
        type: 'play',
        seat,
        card: choice.card,
        declareCruce: choice.declareCruce,
      });
      cruci += state.handPoints[team] - before;
    }

    expect(state.played).toHaveLength(24);
    expect(totalValue(state.played)).toBe(120);
    expect(state.handPoints.ns + state.handPoints.ve).toBe(120 + cruci);
  });

  test('nobody ever holds a card twice', () => {
    const state = newGame(rng(4));
    const dealt = SEATS.flatMap((seat) => state.hands[seat]).map(cardId);
    expect(new Set(dealt).size).toBe(24);
  });
});
