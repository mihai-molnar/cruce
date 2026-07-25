/** Card primitives for Cruce: a 24-card deck worth 120 points. */

export const SUITS = ['ghinda', 'rosu', 'duba', 'verde'] as const;
export type Suit = (typeof SUITS)[number];

/** Listed low-to-high in trick-taking strength. */
export const RANKS = ['9', 'J', 'Q', 'K', '10', 'A'] as const;
export type Rank = (typeof RANKS)[number];

export interface Card {
  readonly suit: Suit;
  readonly rank: Rank;
}

export type CardId = string;

const VALUES: Record<Rank, number> = {
  A: 11,
  '10': 10,
  K: 4,
  Q: 3,
  J: 2,
  '9': 0,
};

export const SUIT_NAMES: Record<Suit, string> = {
  ghinda: 'Ghindă',
  rosu: 'Roșu',
  duba: 'Dubă',
  verde: 'Verde',
};

export function buildDeck(): Card[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ suit, rank })));
}

/** Points the card contributes to a team's hand total. */
export function cardValue(card: Card): number {
  return VALUES[card.rank];
}

/** Strength within a suit; higher wins the trick. */
export function trickRank(card: Card): number {
  return RANKS.indexOf(card.rank);
}

export function cardId(card: Card): CardId {
  return `${card.suit}-${card.rank}`;
}

export function parseCard(id: CardId): Card {
  const separator = id.lastIndexOf('-');
  return {
    suit: id.slice(0, separator) as Suit,
    rank: id.slice(separator + 1) as Rank,
  };
}

export function sameCard(a: Card, b: Card): boolean {
  return a.suit === b.suit && a.rank === b.rank;
}

/** Fisher-Yates against an injected RNG, leaving the input untouched. */
export function shuffle(deck: readonly Card[], rng: () => number): Card[] {
  const result = [...deck];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Total point value of a set of cards. */
export function totalValue(cards: readonly Card[]): number {
  return cards.reduce((sum, card) => sum + cardValue(card), 0);
}
