# Cruce — Design Spec

**Date:** 2026-07-25
**Status:** Approved

A single-player web implementation of the Romanian trick-taking card game *Cruce*:
one human player and three AI seats, played in two partnerships.

## 1. Rules

### Deck

24 cards: 9, J, Q, K, 10, A in each of four suits.

| Card | Value | Trick rank |
|------|-------|-----------|
| A    | 11    | 6 (high)  |
| 10   | 10    | 5         |
| K    | 4     | 4         |
| Q    | 3     | 3         |
| J    | 2     | 2         |
| 9    | 0     | 1 (low)   |

Total card points in the deck: **120**.

Suits use the German/Romanian names and symbols:

| Key      | Romanian | Symbol       |
|----------|----------|--------------|
| `ghinda` | Ghindă   | acorn        |
| `rosu`   | Roșu     | heart        |
| `duba`   | Dubă     | bell         |
| `verde`  | Verde    | leaf         |

### Seating

Four seats: `sud` (human), `vest`, `nord`, `est`, in clockwise order of play.
Teams are `sud`+`nord` and `vest`+`est` — partners sit across the cross.

### Deal

6 cards per player, dealt in two packets of 3. The dealer rotates one seat
clockwise each hand. The player to the dealer's left opens the bidding and, if
nobody bids, leads.

### Bidding

- Bids are integers from **2 to 6**. Each unit represents 33 card points.
- Turn order starts left of the dealer. On your turn: pass, or name a number
  strictly higher than the current highest bid.
- Once you pass you are out of the auction for that hand.
- The auction ends when three players have passed after a bid.
- **All four pass → redeal.** The dealer rotates and the hand is dealt again.
- The winning bidder announces atu (trump suit), then leads the first trick.

### Cruce (marriage)

Holding both K and Q of the same suit. Declared **only by leading either of the
two cards to a trick**, and only while both are still in hand.

- 20 points in a plain suit
- 40 points if the suit is atu

Points are credited to the declaring team immediately and count toward the
contract. There is no requirement to have won a trick first. Each suit's cruce
can be declared only once per hand.

### Play

Six tricks. The trick leader plays any card; each other player in clockwise
order must **follow the led suit if able**. That is the only obligation:

- No requirement to beat the current winner.
- If void in the led suit, trumping is optional — any card may be played.

The trick is won by the highest atu played, or if no atu was played, by the
highest card of the led suit. The winner leads the next trick.

### Scoring a hand

1. Each team totals the card points it captured in tricks (120 across both
   teams) plus any cruci it declared.
2. **Bidding team** — if their total ≥ `bid × 33`, they score **+bid** game
   points. Otherwise they score **−bid**.
3. **Opponents** — always score `floor(their_total / 33)` game points,
   regardless of the contract's outcome.

No last-trick bonus.

### Match

First team to reach **11** game points wins. If both teams cross 11 in the same
hand, the bidding team wins.

## 2. Architecture

Vite + TypeScript, no runtime dependencies. Vitest for engine tests.

```
src/
  engine/
    cards.ts    Suit/Rank types, deck construction, values, trick ranking, shuffle
    rules.ts    Legal moves, trick winner, cruce detection, hand scoring
    game.ts     GameState + apply(state, action) reducer; the state machine
  ai/
    bidder.ts   Hand evaluation → bid / pass, and atu choice
    player.ts   Card selection heuristics
  ui/
    cards.ts    Inline SVG card faces and suit symbols
    render.ts   GameState → DOM
    animate.ts  Deal, play, and trick-collection transitions
  main.ts       Wiring, input handling, AI turn scheduling
  style.css
tests/          Vitest specs against the engine
```

**The engine is headless and pure.** `apply(state, action) → state` returns a new
state and never touches the DOM, timers, or randomness beyond an injected RNG.
Every rule is testable in isolation. The UI reads state and dispatches actions;
the AI reads state and returns actions. Neither contains rules.

### State machine

`dealing → bidding → choosing-atu → playing → hand-over → (next hand | match-over)`

`GameState` holds: hands per seat, dealer, current turn, phase, bid history,
contract (bid + declarer + atu), current trick, captured piles, declared cruci,
hand points, match score, and an event log.

### Actions

`bid`, `pass`, `choose-atu`, `play-card` (with optional `declareCruce` flag),
`next-hand`.

### AI

One competence level.

**Bidding** — for each suit as candidate atu, estimate the hand's take: trump
length and strength, aces and tens in side suits, cruci held. Bid the highest
value that estimate supports, capped at 6; pass rather than overreach.

**Play** — heuristics in priority order: lead a cruce when holding one
(preferring atu); when the partner is winning, feed high-value cards; when an
opponent is winning, take the trick as cheaply as possible; otherwise discard the
lowest-value card. Tracks which cards have been played to infer voids.

## 3. UI

Wood-grain table, aged cream card faces, serif numerals, hand-drawn SVG suit
symbols in the German style. Human hand at the bottom; Nord across; Vest and Est
at the sides with fanned card backs.

- Bidding bar: buttons 2–6 plus **Pas**; other seats' bids appear as bubbles.
- Atu picker after winning the auction.
- Trick area at centre with deal, play, and collect animations.
- Side rail: match score, current contract, hand points so far, and a running
  Romanian event log (*"Vest a licitat 3"*, *"Cruce în atu +40"*).
- End-of-hand summary showing both teams' points and the contract result.

All UI text is in Romanian.

## 4. Testing

Vitest against the engine, written test-first:

- card values and trick ranking
- deck composition (24 cards, 120 points)
- legal-move generation (follow suit; free when void)
- trick winner with and without atu
- cruce detection, 20/40 valuation, once-per-suit, leading requirement
- bidding turn order, valid raises, all-pass redeal
- hand scoring for made and failed contracts, opponent `floor(pts/33)`
- match end at 11

## 5. Out of scope

Sound, hints, difficulty levels, online multiplayer, persistence between
sessions, hotseat mode.
