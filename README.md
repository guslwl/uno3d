# UNO 3D

**Live:** Play at [https://uno.guslwl.dev](https://uno.guslwl.dev)

A 3D multiplayer web card game inspired by classic UNO, built with React, React Three Fiber (Three.js), PeerJS (WebRTC), Zustand, and TypeScript.

## Features

- **Simple P2P Lobby Flow:** Enter your name, click **Create Lobby** to get a 6-character code and shareable invite link (`#join=CODE`), or **Join** via code/link.
- **Host-Authoritative Rules:** All game state and card validation run on the host's browser; each player only receives their own hand and public table state.
- **2–8 Players & Reconnect:** Refreshing a tab or briefly disconnecting preserves your seat and hand via a per-tab `sessionStorage` token.
- **3D Table & Procedural Assets:** Stylized low-poly meadow atmosphere, animated 3D cards with procedural canvas textures, and procedural Web Audio music & sound effects (no external image or audio assets).
- **Theme System:** Environments, tables, and card backs live behind a modular `Theme` interface.

## Getting Started

```bash
npm install
npm run dev
```

### Testing Multiplayer Locally

Open the dev server URL in **two different browser tabs or windows**. Because player identity and session state are stored in `sessionStorage`, each tab acts as an independent player while still surviving page refreshes.

## Scripts

- `npm run dev` — Start Vite dev server
- `npm run typecheck` — Run TypeScript type checking (`tsc --noEmit`)
- `npm test` — Run unit tests (`rules.test.ts` and `hostCore.test.ts`)
- `npm run build` — Typecheck and build static bundle into `dist/`
- `npm run preview` — Preview the production build locally

## Deploying as a Static Site

`vite.config.ts` uses `base: './'` and hash-based invite links (`#join=CODE`), so `npm run build` produces a self-contained static `dist/` folder that works on Netlify, Vercel, GitHub Pages, or any static host.

### Deployment (GitHub Pages)

Pushing to `master` deploys automatically through GitHub Actions (`.github/workflows/deploy.yml`) to GitHub Pages, and the custom domain is set by `public/CNAME`.

## Optional: Self-Hosted PeerServer & TURN

By default, PeerJS uses its free public cloud signaling server. For local offline testing or dedicated hosting, you can run your own PeerServer:

```bash
npx peerjs --port 9000 --path /uno
```

Then configure `.env.local` (or hosting environment variables):

```env
VITE_PEER_HOST=localhost
VITE_PEER_PORT=9000
VITE_PEER_PATH=/uno
VITE_PEER_SECURE=false
```

Strict corporate/mobile NATs may also require a TURN relay:

```env
VITE_TURN_URL=turn:your-turn-server:3478
VITE_TURN_USER=username
VITE_TURN_PASS=password
```

## House Rules (host-configurable in lobby)

In the lobby before starting a match, the host can configure optional house rules (remembered in `localStorage` for future lobbies and preserved on rematch):

- **Draw Mode (`Draw N cards` / `Draw until playable`):** Either draw 1–5 cards per Draw action (play one of the newly drawn playable cards or pass), or draw one card at a time until a playable card is found (with the option to still pass).
- **0 Rule:** Playing a `0` rotates every player's hand to the next seat in the current play direction (unless the `0` wins the game).
- **7 Rule:** Playing a `7` lets you choose another player to swap hands with (unless the `7` wins the game).
- **9 Rule:** Playing a `9` pauses the game for all active players, including the player who played it. The last to click the button automatically draws two cards. If the `9` was someone's last card, they win only if their hand is still empty after the challenge.
- **Turn Timer:** Optional, with a default of 30 seconds when enabled and a range of 1–300 seconds. The active player hears a beep each second for the final five seconds. If the timer expires, they draw two extra cards and their turn ends. Outstanding draw penalties still apply. The timer pauses during a 9 Rule challenge.
- **Stack +2 / +4:** Playing `+2` or `Wild +4` adds to a pending draw penalty and passes the turn to the next player without skipping them yet. The next player may stack any matching `+2` (same color or on another `+2`) or `Wild +4`, or choose to take the accumulated penalty cards and lose their turn.

*(Classic v1 scope still applies: starting discard card is always a number card, no Wild +4 bluff/challenge step, and single-round play.)*

The draw pile recycles discards while keeping the top card in place. If there are no discards to recycle, the game shuffles in another copy of the selected deck.

## Adding a Custom Atmosphere Theme

1. Create a folder `src/themes/<theme-id>/` and implement the `Theme` interface from [src/themes/types.ts](src/themes/types.ts):
   - `Environment`: sky, lighting, fog, floor, and surrounding 3D props
   - `Table`: 3D table mesh whose top surface sits at `y = 0`
   - `drawCardBack(ctx, w, h)`: draws the card back onto a 2D canvas
   - `uiAccent`: accent color hex string
2. Register your theme in [src/themes/index.ts](src/themes/index.ts).
