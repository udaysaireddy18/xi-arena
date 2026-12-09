# XI ARENA

**Pick Your Squad. Build Your XI. Rule The Arena.**

A fully interactive IPL Dream Playing XI creator built with React 19, TypeScript, Vite 7, Tailwind CSS 4, React Three Fiber, GSAP, Framer Motion, Recharts and Lucide React.

The app has two primary destinations: **Franchises** (squad, XI, tactics, analysis, stadium reveal, poster and Advanced Lab) and **Auction** (live rooms with friends or a solo draft against AI franchises).

The bundled dataset is a **verified IPL 2025 season dataset** — not live data. Squad membership, nationality, styles and salaries come from Wikipedia's 2025 franchise season squad tables (which cite ESPNcricinfo). Playing roles come from archived ESPNcricinfo squad pages. Only the published top-five season run and wicket totals are included; every other statistical field is intentionally left as `—` rather than estimated. Official logos are not bundled: team marks are text monograms. 92 IPL 2025 player records and a further 86 IPL 2027 players use freely licensed Wikimedia Commons photos with visible credit, license and source links across squad cards, player profiles, XI, tactics, results and auction lots; photos may be from a different match or year than the auction season and are never presented as official broadcast footage. Players without a verified free photo use clearly-labelled generated artwork or initials.

A second, separately labelled **IPL 2027 Mini Auction 2026** dataset lives in `src/data/ipl2027.json`. It contains the published IPL 2027 retention lists and the 282-player auction shortlist, with source and season labels shown in the app. It is used only by the Mini Auction 2026 mode; the 2025 dataset and all franchise/XI pages are unchanged.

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
| 2 | Data layer & state | `src/data/ipl2025.json`, `src/data/ipl2027.json`, `src/data/index.ts`, `src/data/ipl2027.ts`, `src/state/ArenaContext.tsx`, `src/lib/{storage,validation,analysis,share,poster,utils}.ts` |
| 3 | Franchise selection & squad explorer | `src/pages/TeamSelection.tsx`, `src/pages/SquadExplorer.tsx`, `src/components/{ui,Navigation,PlayerCard,PlayerProfileModal,ComparisonDashboard}.tsx` |
| 4 | Playing XI builder | `src/pages/PlayingXIBuilder.tsx` |
| 5 | Tactical builder | `src/pages/TacticalBuilder.tsx` |
| 6 | Team analysis | `src/pages/TeamAnalyzer.tsx`, `src/lib/analysis.ts` |
| 7–8 | 3D stadium & cinematic reveal | `src/three/StadiumElements.tsx`, `src/three/StadiumScene.tsx`, `src/pages/StadiumReveal.tsx`, `src/lib/portrait.ts`, `src/components/PortraitCanvas.tsx` |
| 9 | Share / persistence | `src/lib/share.ts`, `src/state/ArenaContext.tsx` |
| 10 | Poster generator | `src/lib/poster.ts`, `src/pages/PosterGenerator.tsx` |
| 11 | Advanced lab | `src/pages/AdvancedLab.tsx` (Dream XI vs Dream XI, saved teams, data management) |
| 12 | Auction arena | `src/pages/AuctionArena.tsx`, `src/components/AuctionRoom.tsx` (solo vs AI), `src/components/MultiplayerAuction.tsx` (friends), `src/components/AuctionShowcase.tsx` (mode picker, retention preview, sources, lot hero, marquee reveal), `src/lib/auctionRoom.ts` (room engine, modes, retention and MQTT topics), `src/lib/sfx.ts` (synthesised auction sound effects), `src/data/ipl2027.{json,ts}`, `scripts/build-ipl2027.mjs` (IPL 2027 dataset build), `src/data/playerPhotos.json`, `src/data/playerPhotosByName.json`, `public/player-photos/`, `scripts/fetch-player-photos.mjs` and `scripts/fetch-player-photos-2027.mjs` (licensed photo manifests) |

`src/App.tsx` is the stage router and error boundary. `src/components/ui.tsx` holds reusable panels, modals, badges, meters, toasts and empty/error states.

---

## Auction modes

### Play with friends

1. Open **Auction → Play with friends**, enter a display name and choose a franchise.
2. Choose **Mega auction**, **Mini auction** or **Mini Auction 2026**, then create the room. The retention preview shows exactly which players your franchise starts with. Share the six-character code or the copyable invite link.
3. Friends open the site on their own phone or laptop, join with the code, pick an unused franchise and wait in the lobby.
4. The host starts the auction and controls the hammer. Everyone can bid from their own device.
5. Every lot shows a role card, styles, base price and the verified season totals that exist for that player; for IPL 2027 no match totals exist yet, so none are invented. Big-name lots open with a short animated spotlight reel that anyone can skip.

- **Mega auction** — every squad starts at zero players and the complete IPL 2025 priced pool is available.
- **Mini auction** — a transparent simulator rule retains each franchise's four highest-priced active 2025 players, deducts their salaries from its purse and removes them from the pool. This is an app rule, not an official retention list.
- **Mini Auction 2026** — each franchise starts from its real, published IPL 2027 retained squad at the published retention salary, then bids on the published 282-player shortlist at the published reserve prices. Lots are offered in the published set-wise order (set 1 through set 39, list order inside each set) with no shuffle. No retention decision is invented by the app.
- 2–10 teams, one IPL franchise each. Mega and Mini use a ₹120 Cr purse; Mini Auction 2026 uses the published ₹130 Cr purse.
- 25-player squads, maximum 8 overseas players and a minimum-price reserve for a legal 11-player squad.
- Lot base prices are capped at **₹2.00 Cr**. Every accepted bid restarts the full lot countdown, so the hammer falls only after a complete countdown passes without another bid.
- Live bid log, purse and squad panels, role-balance grades and a final room table.
- Room state is owned by the host's tab and relayed over the free public `wss://broker.emqx.io:8084/mqtt` MQTT broker. No account, server or payment is required.
- Room codes are shared secrets on a public broker: share them privately. Closing the host tab ends the room.

### Solo vs AI

The same mega/mini/Mini Auction 2026 rules run locally against AI franchises, with pass/simulate controls and no network connection.

- Every lot shows a live countdown. Each accepted bid restarts the full countdown; the hammer falls only after a complete countdown without another bid.
- Bidding steps upward in real auction increments (₹5 L below ₹1 Cr, ₹10 L below ₹5 Cr, ₹20 L below ₹10 Cr, ₹25 L above). A rival AI franchise opens the lot, counters your bid after a short beat, and the "live bid" panel pulses on every increase.
- A marquee spotlight pauses the lot clock; the countdown starts in full when the spotlight is dismissed.

Lot base prices are the published reserve price in Mini Auction 2026, and the published 2025 salary field capped at ₹2.00 Cr in Mega and Mini; the uncapped salary is still used as market value for AI bids and legacy retention. The auction is a simulation, not the official IPL auction.

### Mini Auction 2026 data

- **Season and event:** IPL 2027 player auction, held **16 December 2026 in Goa**. This data was retrieved on **2026-12-08**; the season had not been played, so no 2027 match statistics are shown or estimated.
- **Retentions:** the bundled tables contain **183** retained players across the ten franchises. Wikipedia's raw tables currently list 183, so the app states the bundled count rather than repeating the 184 figure reported in some previews. Per-team counts: CSK 19, DC 16, GT 22, KKR 17, LSG 18, MI 16, PBKS 18, RR 19, RCB 20, SRH 18.
- **Shortlist:** the published **282-player** auction list, including **74 overseas** players. The eight reserve-price brackets match the published breakdown: 25 at ₹2 Cr, 7 at ₹1.5 Cr, 2 at ₹1.25 Cr, 16 at ₹1 Cr, 26 at ₹75 L, 6 at ₹50 L, 4 at ₹40 L and 196 at ₹30 L.
- **Roles:** shortlist roles use the published specialism column. Retained-player roles use the verified 2025 profiles where the player appears there (151 players); the remaining 32 are classified from the published IPL 2027 team-squad sections or player profiles. The JSON records the role source for every retained player.
- **Transfers:** franchise affiliation comes from the 2027 retention lists, not the 2025 dataset. Traded players therefore appear under their 2027 team.
- **Generated file:** `src/data/ipl2027.json` is produced by `scripts/build-ipl2027.mjs`, which fetches the sources, normalises spelling variants, validates 183/282 counts and checks every reserve-price bracket before writing. The JSON also records the retrieval date and source URLs.

### Marquee spotlights

Marquee lots use a generated motion-graphics spotlight and, where a freely licensed photo is bundled, the real photo with visible attribution — never copyrighted broadcast clips. The spotlight is presentation-only; the ₹2 Cr reserve bracket that triggers it is published data, and Mini Auction 2026 lots themselves follow the published set-wise order. Users can skip the reel by clicking, tapping, pressing `Esc`/`Enter`/`Space`, or by enabling `prefers-reduced-motion`. Unavailable season totals stay blank instead of being estimated.

### Auction sound design

`src/lib/sfx.ts` synthesises every auction sound live with the Web Audio API, so there are no audio files to license or download. The cues cover lot open, paddle clack on each accepted bid, an "outbid" sting when a rival takes your lead, the auctioneer's going-once/going-twice bells, a gavel and crowd swell for a sold lot, a muted sting for unsold, a cinematic riser for the marquee spotlight, a fanfare when you win a lot, and a soft crowd bed while lots are running. The header speaker button mutes or unmutes everything and exposes a volume slider; the setting is stored in `localStorage`. Browsers require a user gesture before audio can start, so the context unlocks on the first click or keypress (or when starting/joining an auction) without a permission prompt.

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
- Wikipedia — [List of 2027 Indian Premier League personnel changes](https://en.wikipedia.org/wiki/List_of_2027_Indian_Premier_League_personnel_changes) (IPL 2027 retention lists, nationality and retention salary)
- Times of India — [IPL 2027 auction: complete list of players, set-wise breakdown and base prices](https://timesofindia.indiatimes.com/sports/cricket/ipl/top-stories/ipl-2027-auction-complete-list-of-players-set-wise-breakdown-and-base-prices/articleshow/136425711.cms) (282-row table with specialism and reserve price)
- ETV Bharat — [IPL 2027 mini auction: complete 282-player list and base prices](https://www.etvbharat.com/en/sports/ipl-2027-mini-auction-full-players-list-and-their-base-prices-enn26120401571) (4 December 2026)
- Financial Express — [IPL auction 2027 full player list and base-price brackets](https://www.financialexpress.com/sports/ipl-auction-2027-full-player-list-base-price/4403205/) (7 December 2026)
- Wikimedia Commons - freely licensed player photos (CC BY, CC BY-SA, CC0, public domain or GODL-India), downloaded by `scripts/fetch-player-photos.mjs` (IPL 2025 ids) and `scripts/fetch-player-photos-2027.mjs` (IPL 2027 name-keyed portraits). Every photo shows an attribution badge and the full author, license and source link on the player profile, lot hero and spotlight. The full lists are in `public/player-photos/ATTRIBUTION.md` and `public/player-photos/ATTRIBUTION-2027.md`. Photos are illustrative and may not be from the current season.

IPL 2025 data retrieved 2026-11-29. IPL 2027 retention and shortlist data retrieved 2026-12-08. See the **Data integrity** panel on the franchise page or the **Data management** tab in the Advanced Lab for source links and the full disclaimer.

To add a future season, either replace `src/data/ipl2025.json` with a file following the same schema and update the import in `src/data/index.ts`, or add a separately labelled auction dataset like `src/data/ipl2027.json` with its own typed adapter. Never add players, photos or statistics without a verified source and season label.

To refresh or extend the player photos, run `node scripts/fetch-player-photos.mjs` (IPL 2025 ids) or `node scripts/fetch-player-photos-2027.mjs` (IPL 2027 players, keyed by name). Both scripts discover players through English Wikipedia and Wikidata, accept only people whose Wikidata occupation is cricketer, require the Commons file name to contain the player's surname, and only download free licenses. The 2027 script has a dry-run mode that prints every candidate before anything is downloaded: `node scripts/fetch-player-photos-2027.mjs` then `node scripts/fetch-player-photos-2027.mjs --write`. Add uncertain players as curated entries only after checking the exact file; never scrape arbitrary search results or copyrighted IPL broadcast images.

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
- Auction simulation — 2-team, 5-team and 10-team rooms keep every franchise within the ₹120 Cr (₹130 Cr for Mini Auction 2026) purse, 25-player squad and 8-overseas limits while building legal, role-balanced squads
- Auction modes — engine checks confirm mega starts every squad at zero with the full 227-player priced pool, legacy mini retains four players per franchise, deducts salaries and excludes retained players; marquee lots get the longer reveal clock
- Mini Auction 2026 — the generated dataset validates at **183 retained players** across 10 franchises and **282 shortlist players** (74 overseas), every published reserve-price bracket matches (25/7/2/16/26/6/4/196), and each retained id is unique. Engine checks confirm SRH starts at 18 players and ₹40.15 Cr, CSK at 19 players and ₹30.05 Cr, the auction pool contains exactly 282 players, and the first lot is the published set 1 / list 1 player (₹2 Cr bracket)
- Mini Auction 2026 browser smoke test — solo setup renders the published retained squad and source links, starts on a real shortlist lot, accepts a bid, and updates the squad and purse with no runtime errors
- Base prices and clock — engine checks confirm every lot opens at no more than ₹2.00 Cr while AI valuations and mini retention keep the uncapped salary as market value; each accepted bid resets the full countdown, the lot survives past its original expiry when a new bid lands, and it closes only after a complete countdown without another bid
- Multiplayer rooms — room engine checks for join/leave, host-only controls, bids, purse reserve, overseas limits and lot settlement
- Live transport — two MQTT clients completed a join → start → bid → countdown-close flow over `wss://broker.emqx.io:8084/mqtt`
- Browser smoke tests — two separate Chrome clients created and joined a room, started a mega auction, bid, sold a lot and rendered the result; solo mini and mega auctions rendered the new lot hero, and the marquee spotlight was captured in both solo and multiplayer with no runtime exceptions
- Player photos - 92 locally bundled Wikimedia Commons images for the IPL 2025 dataset plus 86 name-keyed portraits for the IPL 2027 retained/shortlist players load across squad cards, player profiles, XI, tactics, results, auction lots and the marquee spotlight with author, license and source attribution; 2027 ids resolve through the name-keyed manifest, and players without a free photo fall back to labelled generated artwork
- Solo auction clock and increments - browser checks confirmed the countdown is visible on every lot, a rival opens the lot, each accepted bid raises the price by one increment step and resets the clock to the full lot duration, the marquee spotlight pauses the clock and restarts it in full on dismissal, and the lot closed to the leader only after a complete countdown
- Auction sound - browser checks confirm the header speaker toggle appears, persists its mute/volume choice in `localStorage`, and that starting a lot, accepting a bid and the countdown cues trigger Web Audio oscillators/buffer sources without runtime errors
- Live deployment (2026-12-05) - production bundle on `arena11.udaysaireddy.dev` served all 13 sampled Mumbai Indians squad photos and the profile photo with attribution in headless Chrome on desktop and mobile widths, with no runtime errors
- Tailwind v4 important-modifier syntax verified in the generated CSS
