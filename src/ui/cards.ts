/** Card artwork: the four Romanian suits drawn as inline SVG. */

import type { Card, Rank, Suit } from '../engine/cards';
import { cardId } from '../engine/cards';

/** Romanian rank letters: As, Zece, Rege, Damă, Valet, Nouă. */
export const RANK_LABELS: Record<Rank, string> = {
  A: 'A',
  '10': '10',
  K: 'R',
  Q: 'D',
  J: 'V',
  '9': '9',
};

const SUIT_PATHS: Record<Suit, string> = {
  // Ghindă — an acorn in its cap.
  ghinda:
    'M50 6c-4 0-7 3-7 7v3c-15 2-25 9-25 18 0 5 4 8 10 9-4 9-7 18-7 26 0 16 13 27 29 27s29-11 29-27c0-8-3-17-7-26 6-1 10-4 10-9 0-9-10-16-25-18v-3c0-4-3-7-7-7z',
  // Roșu — the heart.
  rosu: 'M50 93C22 71 8 53 8 35 8 21 19 11 32 11c8 0 15 5 18 12 3-7 10-12 18-12 13 0 24 10 24 24 0 18-14 36-42 58z',
  // Dubă — a hawk bell with its clapper.
  duba: 'M50 5c-5 0-9 4-9 9 0 3 1 5 3 7-14 5-24 20-24 38 0 2-2 6-6 10-3 3-2 8 3 8h66c5 0 6-5 3-8-4-4-6-8-6-10 0-18-10-33-24-38 2-2 3-4 3-7 0-5-4-9-9-9z',
  // Verde — the leaf.
  verde:
    'M50 5C38 26 12 38 12 58c0 14 12 22 24 18 6-2 10-7 12-12-1 12-5 22-12 30h28c-7-8-11-18-12-30 2 5 6 10 12 12 12 4 24-4 24-18 0-20-26-32-38-53z',
};

/** Shading drawn over the main shape to pick out the cap, the clapper, a vein. */
const SUIT_EXTRAS: Partial<Record<Suit, string>> = {
  ghinda:
    '<path class="suit__shade" d="M18 34c0-9 10-16 25-18v-3c0-4 3-7 7-7s7 3 7 7v3c15 2 25 9 25 18 0 5-4 8-10 9H28c-6-1-10-4-10-9z" />',
  duba: '<path class="suit__shade" d="M43 60h14v14a7 7 0 0 1-14 0z" />',
  verde: '<path class="suit__shade" d="M48 30c1 20 1 44-6 62h8c-2-20-1-42 3-60z" />',
};

export function suitSvg(suit: Suit, className = ''): string {
  return `<svg class="suit suit--${suit} ${className}" viewBox="0 0 100 100" aria-hidden="true">
    <path d="${SUIT_PATHS[suit]}" />${SUIT_EXTRAS[suit] ?? ''}
  </svg>`;
}

/** A face-up card. */
export function cardFaceHtml(card: Card): string {
  const label = RANK_LABELS[card.rank];
  return `
    <span class="card__index card__index--tl">${label}${suitSvg(card.suit, 'suit--mini')}</span>
    <span class="card__pip">${suitSvg(card.suit)}</span>
    <span class="card__index card__index--br">${label}${suitSvg(card.suit, 'suit--mini')}</span>
  `;
}

export interface CardOptions {
  faceUp?: boolean;
  playable?: boolean;
  dimmed?: boolean;
  onClick?: (card: Card) => void;
}

export function cardEl(card: Card, options: CardOptions = {}): HTMLElement {
  const { faceUp = true, playable = false, dimmed = false, onClick } = options;
  const el = document.createElement('div');
  el.className = [
    'card',
    faceUp ? 'card--face' : 'card--back',
    playable ? 'card--playable' : '',
    dimmed ? 'card--dimmed' : '',
  ]
    .filter(Boolean)
    .join(' ');
  el.dataset.card = cardId(card);

  if (faceUp) {
    el.innerHTML = cardFaceHtml(card);
    el.dataset.suit = card.suit;
  }

  if (playable && onClick) {
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.addEventListener('click', () => onClick(card));
    el.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onClick(card);
      }
    });
  }

  return el;
}
