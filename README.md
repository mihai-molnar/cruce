# Cruce

**[Joacă aici →](https://mihai-molnar.github.io/cruce/)**

The Romanian trick-taking card game, played against three computer seats.
You are **Sud**; **Nord** is your partner across the cross, **Vest** and **Est**
are the opposition.

```bash
npm install
npm run dev      # http://localhost:5180
npm test         # engine + AI test suite
npm run build    # type-check and bundle
```

## Rules as implemented

**Deck** — 24 cards: A, 10, R (rege), D (damă), V (valet), 9 in four suits —
Ghindă, Roșu, Dubă, Verde.

| Card | A  | 10 | R | D | V | 9 |
|------|----|----|---|---|---|---|
| Puncte | 11 | 10 | 4 | 3 | 2 | 0 |

120 points sit in the deck. Trick strength follows the same order: A beats 10
beats R beats D beats V beats 9.

**Licitație** — bids run from 2 to 6, each unit worth 33 points. Highest bidder
names atu and leads. If all four pass, the hand is redealt.

**Cruce** — R + D of one suit, announced by *leading* either card while you hold
both: 20 points, or 40 if the suit is atu. Once per suit per deal.

**Joc** — follow the led suit if you can. Nothing else is compulsory: you need
not beat the trick, and trumping when void is your choice.

**Scor** — the bidding team needs `bid × 33` points from cards plus its cruci.
Made, it scores the bid; missed, it loses the bid. The defenders always bank
`floor(points / 33)`. First team to 11 wins; if both cross in the same hand, the
bidding team takes it.

## Layout

```
src/engine/    cards, rules, and the state machine — pure, headless, tested
src/ai/        bidding and card-play heuristics
src/ui/        SVG card artwork and DOM rendering
tests/         Vitest specs, including full computer-vs-computer matches
```

The engine is a reducer — `apply(state, action) → state` — with no DOM, no
timers, and an injected RNG. Rules live there and nowhere else; the UI reads
state and dispatches actions, the AI reads state and returns actions.

The design spec is in `docs/superpowers/specs/`.
