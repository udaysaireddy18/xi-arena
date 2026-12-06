# XI ARENA

**Pick Your Squad. Build Your XI. Rule The Arena.**

A fully interactive IPL Dream Playing XI creator built with React 19, TypeScript, Vite 7, Tailwind CSS 4, React Three Fiber, GSAP, Framer Motion, Recharts and Lucide React.

The app has two primary destinations: **Franchises** (squad, XI, tactics, analysis, stadium reveal, poster and Advanced Lab) and **Auction** (live rooms with friends or a solo draft against AI franchises).

The bundled dataset is a **verified IPL 2025 season dataset** — not live data. Squad membership, nationality, styles and salaries come from Wikipedia's 2025 franchise season squad tables (which cite ESPNcricinfo). Playing roles come from archived ESPNcricinfo squad pages. Only the published top-five season run and wicket totals are included; every other statistical field is intentionally left as `—` rather than estimated. Official logos are not bundled: team marks are text monograms. 92 players — including every marquee lot — use freely licensed Wikimedia Commons photos with visible credit, license and source links across squad cards, player profiles, XI, tactics, results and auction lots; photos may be from a different match or year than IPL 2025 and are never presented as official broadcast footage. Players without a verified free photo use clearly-labelled generated artwork or initials.

---

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production bundle
npm run typecheck
npm run preview  # preview the production bundle
```

---

## Deploy

GitHub Pages deployment is automated by `.github/workflows/deploy.yml` on every push to `main`.

- Live site: **https://arena11.udaysaireddy.dev/** (custom Pages domain)
- Build output: `dist/`, published with `actions/deploy-pages`
- `vite.config.ts` uses `base: '/'` because the Pages site is served from the custom-domain root

---

## File placement by phase

| Phase | Feature | Files |
| --- | --- | --- |
| 1 | Foundation & design system | `index.html`, `vite.config.ts`, `tsconfig.*.json`, `package.json`, `src/main.tsx`, `src/App.tsx`, `src/styles.css`, `src/types.ts`, `src/vite-env.d.ts` |
| 2 | Data layer & state | `src/data/ipl2025.json`, `src/data/index.ts`, `src/state/ArenaContext.tsx`, `src/lib/{storage,validation,analysis,share,poster,utils}.ts` |
| 3 | Franchise selection & squad explorer | `src/pages/TeamSelection.tsx`, `src/pages/SquadExplorer.tsx`, `src/components/{ui,Navigation,PlayerCard,PlayerProfileModal,ComparisonDashboard}.tsx` |
| 4 | Playing XI builder | `src/pages/PlayingXIBuilder.tsx` |
| 5 | Tactical builder | `src/pages/TacticalBuilder.tsx` |
| 6 | Team analysis | `src/pages/TeamAnalyzer.tsx`, `src/lib/analysis.ts` |
| 7–8 | 3D stadium & cinematic reveal | `src/three/StadiumElements.tsx`, `src/three/StadiumScene.tsx`, `src/pages/StadiumReveal.tsx`, `src/lib/portrait.ts`, `src/components/PortraitCanvas.tsx` |
| 9 | Share / persistence | `src/lib/share.ts`, `src/state/ArenaContext.tsx` |
| 10 | Poster generator | `src/lib/poster.ts`, `src/pages/PosterGenerator.tsx` |
| 11 | Advanced lab | `src/pages/AdvancedLab.tsx` (Dream XI vs Dream XI, saved teams, data management) |
| 12 | Auction arena | `src/pages/AuctionArena.tsx`, `src/components/AuctionRoom.tsx` (solo vs AI), `src/components/MultiplayerAuction.tsx` (friends), `src/components/AuctionShowcase.tsx` (mode picker, lot hero, marquee reveal), `src/lib/auctionRoom.ts` (room engine, modes, retention and MQTT topics), `src/data/playerPhotos.json`, `public/player-photos/`, `scripts/fetch-player-photos.mjs` (licensed photo manifest) |

`src/App.tsx` is the stage router and error boundary. `src/components/ui.tsx` holds reusable panels, modals, badges, meters, toasts and empty/error states.

---

## Auction modes

### Play with friends

1. Open **Auction → Play with friends**, enter a display name and choose a franchise.
2. Choose **Mega auction** or **Mini auction**, then create the room. Share the six-character code or the copyable invite link.
3. Friends open the site on their own phone or laptop, join with the code, pick an unused franchise and wait in the lobby.
4. The host starts the auction and controls the hammer. Everyone can bid from their own device.
5. Every lot shows a role card, styles, base price and the verified season totals that exist for that player. Big-name lots open with a short animated spotlight reel that anyone can skip.

- **Mega auction** — every squad starts at zero players and the complete IPL 2025 priced pool is available.
- **Mini auction** — a transparent simulator rule retains each franchise's four highest-priced active players, deducts their salaries from its purse and removes them from the pool. This is an app rule, not an official retention list.
- 2–10 teams, one IPL franchise each, ₹120 Cr purse per team.
- 25-player squads, maximum 8 overseas players and a minimum-price reserve for a legal 11-player squad.
- Lot base prices are capped at **₹2.00 Cr**. Every accepted bid restarts the full lot countdown, so the hammer falls only after a complete countdown passes without another bid.
- Live bid log, purse and squad panels, role-balance grades and a final room table.
- Room state is owned by the host's tab and relayed over the free public `wss://broker.emqx.io:8084/mqtt` MQTT broker. No account, server or payment is required.
- Room codes are shared secrets on a public broker: share them privately. Closing the host tab ends the room.

### Solo vs AI

The same mega/mini rules run locally against AI franchises, with pass/simulate controls and no network connection.

Lot base prices are derived from the published 2025 salary field in the bundled dataset and capped at ₹2.00 Cr; the uncapped salary is still used as market value for AI bids and mini-auction retention. The auction is a simulation, not the official IPL auction.

### Marquee spotlights

Marquee lots use a generated motion-graphics spotlight and, where a freely licensed photo is bundled, the real photo with visible attribution — never copyrighted broadcast clips. The spotlight is presentation-only: the marquee list is curated for drama and does not claim to match the official auction order or rankings. Users can skip the reel by clicking, tapping, pressing `Esc`/`Enter`/`Space`, or by enabling `prefers-reduced-motion`. Unavailable season totals stay blank instead of being estimated.

---

## Selection rules enforced

- Exactly **11** players
- Maximum **4** overseas players
- At least **1** wicketkeeper
- At least **3** bowlers and **3** batters (wicketkeepers count as batters)
- At least **1** all-rounder
- Captain and vice-captain must be distinct players from the selected XI
- No duplicates, instant remove/replace, undo and reset
- Withdrawn players cannot be selected

---

## Data sources

- Wikipedia — 2025 IPL franchise season squad tables (membership, nationality, batting/bowling styles, salary, overseas/withdrawn/replacement notes)
- ESPNcricinfo — IPL 2025 series squads, archived via Wayback Machine (playing roles and pace/spin classification)
- Wikipedia — 2025 Indian Premier League, Statistics and awards (top-five runs and wickets)
- Wikimedia Commons - freely licensed player photos (CC BY, CC BY-SA, CC0, public domain or GODL-India), downloaded by `scripts/fetch-player-photos.mjs`. Every photo shows an attribution badge and the full author, license and source link on the player profile, lot hero and spotlight. The full list is in `public/player-photos/ATTRIBUTION.md`. Photos are illustrative and may not be from IPL 2025.

Retrieved 2026-11-29. See the **Data integrity** panel on the franchise page or the **Data management** tab in the Advanced Lab for source links and the full disclaimer.

To add a future season, replace `src/data/ipl2025.json` with a file following the same schema and update the import in `src/data/index.ts`. Never add players, photos or statistics without a verified source and season label.

To refresh or extend the player photos, run `node scripts/fetch-player-photos.mjs`. The script starts with hand-checked exact Commons titles, then discovers additional players through English Wikipedia and Wikidata, accepting only people whose Wikidata occupation is cricketer and whose Commons license is free. It downloads 480px thumbnails and writes `src/data/playerPhotos.json` with attribution. Add uncertain players as curated entries only after checking the exact file; never scrape arbitrary search results or copyrighted IPL broadcast images.

---

## Accessibility & fallbacks

- Keyboard: `Esc` closes modals; buttons and inputs are focusable with visible focus states.
- Motion: `prefers-reduced-motion` disables animations and forces the 2D reveal fallback.
- WebGL: the reveal detects WebGL support and falls back to an accessible 2D stadium with the same sequence, animated stylized portraits, player names and fireworks.
- Loading state: shown while the 3D reveal chunk loads.
- Empty states: shown when no franchise, no XI, no search results or no saved teams exist.
- Error state: stage-level error boundary plus toast notifications for rule violations and invalid share links.

---

## Verification performed

- `npm run typecheck` — clean
- `npm run build` — production bundle succeeds (3D and chart chunks split via `manualChunks`)
- Dataset validation — 253 verified player records across 10 franchises, no duplicate IDs, every franchise has enough active batters, bowlers, all-rounders and wicketkeepers to form a legal XI
- Auction simulation — 2-team, 5-team and 10-team rooms keep every franchise within the ₹120 Cr purse, 25-player squad and 8-overseas limits while building legal, role-balanced squads
- Auction modes — engine checks confirm mega starts every squad at zero with the full 227-player priced pool, mini retains four players per franchise, deducts salaries and excludes retained players; marquee lots get the longer reveal clock
- Base prices and clock — engine checks confirm every lot opens at no more than ₹2.00 Cr while AI valuations and mini retention keep the uncapped salary as market value; each accepted bid resets the full countdown, the lot survives past its original expiry when a new bid lands, and it closes only after a complete countdown without another bid
- Multiplayer rooms — room engine checks for join/leave, host-only controls, bids, purse reserve, overseas limits and lot settlement
- Live transport — two MQTT clients completed a join → start → bid → sell flow over `wss://broker.emqx.io:8084/mqtt`
- Browser smoke tests — two separate Chrome clients created and joined a room, started a mega auction, bid, sold a lot and rendered the result; solo mini and mega auctions rendered the new lot hero, and the marquee spotlight was captured in both solo and multiplayer with no runtime exceptions
- Player photos - 92 locally bundled Wikimedia Commons images load across squad cards, player profiles, XI, tactics, results, auction lots and the marquee spotlight with author, license and source attribution; players without a free photo fall back to initials or generated artwork
- Live deployment (2026-12-05) - production bundle on `arena11.udaysaireddy.dev` served all 13 sampled Mumbai Indians squad photos and the profile photo with attribution in headless Chrome on desktop and mobile widths, with no runtime errors
- Tailwind v4 important-modifier syntax verified in the generated CSS
