# Capy Casino

**A low-poly capybara casino roguelike for the browser.** Name your capybara, carry 100,000 CB$ onto the floor of a luxury resort casino, and see how long you can stay calm.

You play one capybara with one life. Every table and slot machine plays by real casino rules at real odds. Find an edge and the house notices: count cards, scout slot machines or play any angle, and security capybaras surround you and walk you to time out. Run low and you can work a shift, or borrow from the Big Cheese, the loan shark in the lounge bar. Owe him too much and his enforcers start dealing you in. Lose three poker challenges to them in a row and the *Capy Gazette* prints your name.

> **Status:** pre-production
>
> **Playtest build:** <https://creditunionfruitfly.github.io/capycasino/> (latest `main`, live from M0 onward)
>
> **Repository:** <https://github.com/creditunionfruitfly/capycasino>
>
> **Engine:** Tuxedo Cafe's TypeScript engine on three.js `WebGLRenderer` (WebGL 2), with a per-vertex lighting path
>
> **Platforms:** desktop browsers (mouse, WASD) and phones and tablets in landscape (touch)
>
> **Look:** low-poly capybaras in a fully modeled resort casino, lit per vertex by point lights over baked shadows
>
> **Score:** ritzy casino jazz and lounge with tropical bossa, played live from MIDI
>
> **Currency:** CB$ (CapyBara Bucks), play money that is never sold, cashed out or traded
>
> **Built with:** OpenAI Codex on ChatGPT Pro, across two weekly usage allowances

Capy Casino is the first game in a line of capybara games.

## Contents

- [The game](#the-game)
- [The cast](#the-cast)
- [Platforms and tiers](#platforms-and-tiers)
- [Technical decisions](#technical-decisions)
- [Architecture](#architecture)
- [Floor and games spec](#floor-and-games-spec)
- [Heat spec](#heat-spec)
- [Debt spec](#debt-spec)
- [Labor spec](#labor-spec)
- [Camera and controls spec](#camera-and-controls-spec)
- [Rendering spec](#rendering-spec)
- [Animation spec](#animation-spec)
- [Audio and music spec](#audio-and-music-spec)
- [UI spec](#ui-spec)
- [Asset pipeline spec](#asset-pipeline-spec)
- [Performance budgets](#performance-budgets)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Playtest builds and CI/CD](#playtest-builds-and-cicd)
- [Milestones and Codex budget](#milestones-and-codex-budget)
- [Working with agents](#working-with-agents)
- [References](#references)
- [Legal](#legal)

## The game

**Starting a run.** Name your capybara (up to 16 characters, or roll a random name), pick a fur shade, a hat, an outfit and an accessory (sunglasses, a monocle, a yuzu balanced on your head, or a small bird riding along, all purely cosmetic), and walk in under the porte-cochère with 100,000 CB$. A run is one life. It ends when you cash out at the cage or on the kill screen, and it can be saved and resumed in between. Every run has a seed, shown on the name screen; `?seed=daily` gives everyone the same casino for the day.

**The run loop.**

1. Walk the floor in third person. Watch the tables, the slot banks, the crowd and the staff.
2. Sit at a table or a machine. The camera drops into first person and the betting rail appears.
3. Play. Every game uses real rules and shows its true odds on its Rules & Odds card.
4. Play an edge (count cards, scout must-hit-by slots, edge-sort, use a flashed hole card) and Heat rises. At 100, guards surround you and you serve a time out.
5. Low on CB$? Work a labor shift for a fixed wage, or borrow 10,000 CB$ from the Big Cheese, once an hour.
6. Owe too much and enforcers come looking. Beat them at heads-up poker to walk away.
7. Visit either cashier when you want to end a run. Finish any open bets first. Your score is your CB$ minus what you owe.

**Cashing out.** Walk to the public cage or VIP window, tap the teller, or choose **Walk to nearest cashier** in the Directory. The cashier pauses the play clock. If you have a hand, working bet or scheduled draw, follow the link back to its station. Finish the decision or let the draw run on the floor. Cashing out of a poker table ends that table session only.

Review the balance, outstanding debt and net score. **Cancel** takes you back to the floor. **Confirm cash-out** closes this play-money run and saves your best local score. The *Capy Gazette* records the time played, seed and final totals. Reloading returns to that edition. **Start a new game** keeps your settings and best score, even when the next run uses the same daily seed. The cashier deducts the unpaid ledger balance from your score, even when the result is negative. Paying down the loan reduces cash and debt equally.

**Other ending.** Lose three straight challenges to enforcers and the *Capy Gazette* runs a different front page. One challenge can span several hands.

**Pillars.**

- **A real casino with honest odds:** real rules and real house edges, and losses never dressed up as wins.
- **The house watches back:** advantage play works, and the pit is good at spotting it.
- **Capybara calm:** the most unflappable animal in the world, in the most stressful building.
- **Low-poly luxury:** few triangles, rich light.
- **Runs everywhere:** a laptop browser or a phone held sideways.

The research behind these choices (Gouraud shading, casino math, advantage play, capybara behavior, ratings) is in the [knowledge sheet](#references).

## The cast

Seed roster; tune freely in `data/cast.json`. The dealer concept sheet in `art/concepts/` fixes the look: upright, faceted capybaras in crisp uniforms.

| Character | Role | Look | Signature moves | Voice |
| --- | --- | --- | --- | --- |
| You | The player | Your fur shade, hat and outfit | Chip shuffle in the paw, fist pump, slump, cash-in at the cage | Chip shuffle |
| Clover, Basil, Fennel, Sorrel, Truffle and Tansy | Dealers: blackjack, roulette, craps, VIP baccarat, carnival games, and the wheel and keno | The concept sheet: red-and-white striped visor, burgundy vest with gold buttons and a *Capy Casino* badge, white shirt, sleeve garters, black bow tie | Shoe deal, pitch, chip cutting, roulette spin, stick work, baccarat squeeze, clearing hands at every rotation | Card and shoe foley |
| Mrs. Tusk and Mr. Marlowe | Pit bosses, day and night | Charcoal suit, gold name bar, earpiece | Slow patrol with paws behind the back, the long stare, the beckon | Distinct rhythmic voices |
| Boulder, Brick, Gravel and Pebble | Security guards | Black blazers, radios, heavy build | Heavy in-step walk, the surround, the escort with a paw on your shoulder | Radio chime |
| Officer Doze | The time-out room's guard | Uniform, newspaper | Reads, nods off, points at the door | Newspaper rustle |
| Primrose | Casino host | Gold-trimmed jacket | Moves backed-off players along with a smile | Greeting cue |
| Spritz, Fizz and Lime | Cocktail servers | Trays, bow ties, a yuzu garnish on everything | Tray glide, swerve, tray spin | Tray and glass foley |
| Penny | Cashier | Green visor behind brass bars | Counting, stamping, sliding chip racks | Chip clicks |
| Ms. Ledger | Staff office, keeps the resort’s work records | Cardigan and clipboard | Clipboard tap, stamping a time card | Stamp and paper foley |
| The Baroness and Admiral Reed | VIP whales | A fur stole and a cigarillo; a blazer and a cigar | Cigar puff, smoke ring, ash tap, chip toss to the dealer | Room ambience |
| The Big Cheese | Loan shark with booths in the Citrus Bar and VIP lounge | Grey double-breasted suit, pinky ring, the biggest capybara in the building | Counting bills, coin flip, the slow beckon, the envelope slide | Low, measured syllables |
| Knuckles, Pinstripe, Mudslide, Lefty and The Accountant | Enforcers | Fedoras and two-tone shoes, each in a signature suit | Swagger, pillar lean, path block, and each one's tell | A distinct voice for each |
| Regulars, tour groups and onsen guests | NPC gamblers and guests | Loud shirts, sun hats, matching tour caps, bathrobes | Cheer, groan, high-five, lever pull, soak with a yuzu on the head | Crowd ambience |

**Working floor.** Clover starts at blackjack, Basil at roulette, Fennel on the craps stick, Sorrel at VIP baccarat, Truffle at the carnival tables and Tansy at Big Six. Tansy also works Keno. Supporting dealers and relief crews cover each live table and staffed counter. Craps has a stick dealer, two base dealers and a box person. A guest can watch a relief dealer approach, show empty paws and take over before the outgoing dealer steps away. About one post changes hands every five minutes of active resort time. A pause stops the schedule.

The Big Cheese spends about twenty active minutes in each booth and walks between them through the two room entrances. The Baroness and Admiral Reed have a cigarillo and a cigar in the VIP lounge, with ashtrays on the tables. Staff actions on the public floor include greeting, scanning and preparing. Open the [cast rehearsal](https://creditunionfruitfly.github.io/capycasino/?lookdev=cast) to inspect a station or actor. Choose a repertoire and action, then use **Replay** to watch the sequence or **Hold contact** to inspect a grip. The handoff and booth controls advance the rehearsal clock independently of the saved run. Card, dice and wheel rehearsals use neutral props. Future game engines will supply their seeded result before the animation begins.

Mrs. Tusk, Mr. Marlowe, the five enforcers and the Big Cheese offer conversations at their current floor positions. Approach and choose **Talk** or press T. Pick a topic, chat, open the Directory or say goodbye from the pie menu. The arrow keys focus a wedge and Enter selects it. Tap the dialogue cloud to finish a line or press Escape to leave. Conversation pauses the floor. Choose **Ledger** at the Big Cheese’s occupied booth to review the terms before you borrow or repay.

**NPC gamblers.** Each one has a bankroll, a favorite game or machine family, a session length, a bet style and a superstition or two. They walk in small groups of three to eight, a nod to the social groups real capybaras live in, sit down, play by the same rules engines you do, tip, cheer, groan and leave. Because they really play, must-hit-by meters really climb while you watch, which is what makes slot scouting possible.

## Platforms and tiers

| Setting | Desktop high | Desktop default | Phone | Low phone |
| --- | --- | --- | --- | --- |
| Render scale | 100% | Dynamic, 85–100% | Dynamic, 70–90% | 60–75% |
| Anti-aliasing | MSAA 4× | MSAA 4× | FXAA | FXAA |
| Point lights per vertex | 8 | 8 | 4 | 4 |
| Shadow-mapped key light over your table | On | On | Off (contact decals) | Off (contact decals) |
| Skinned capybaras near you | 24 | 16 | 10 | 6 |
| Crowd capybaras (vertex animation textures) | 200 | 150 | 80 | 40 |
| Neon glow | Bloom | Bloom | Glow cards | Glow cards |
| Zone reflection cubemaps | 256² | 256² | 128² | Off (tinted) |
| Frame target | 60 fps or higher | 60 fps | 60 fps | 30 fps |
| MIDI polyphony | 64 voices | 64 | 32 | 24 |

- **Tier choice at boot:** probe WebGL 2, MSAA support, `deviceMemory` (Chromium only) and `hardwareConcurrency`, then run a 2-second benchmark of the light-test room and pick the highest tier that holds its frame target. Dynamic resolution keeps it there. Players can override the tier in Settings.
- **Phones must be landscape.** After the first tap, request fullscreen and call `screen.orientation.lock('landscape')` where supported. Safari supports locking only on mobile, only in fullscreen, and not during iPad multitasking, so every platform also pauses and shows a "rotate your device" overlay in portrait.
- WebGL 2 is required. Browsers without it get a friendly "unsupported" page.

## Technical decisions

Each decision comes from the research knowledge sheet. Changing one needs an ADR in `docs/decisions/`.

| # | Area | Decision | Why |
| --- | --- | --- | --- |
| D1 | Starting point | Clone the tuxedocafe M0 baseline (commit `bf99bd6`, history kept) into this repo and rename it; no fork link | The same toolchain, CI/CD and conventions from day one, and a shared ancestor so fixes can be cherry-picked between the games |
| D2 | Renderer | three.js `WebGLRenderer` (WebGL 2), pinned at r186 | `GouraudMaterial` is hand-written GLSL, and the three.js manual says `WebGPURenderer` can't run `ShaderMaterial` or `onBeforeCompile` GLSL |
| D3 | Language and build | TypeScript (strict), Vite, plain DOM for UI | Small, fast, few dependencies |
| D4 | Loop and clock | Simulation at a fixed 30 Hz with interpolation; one play-time clock, 1:1 with play and paused with the game, drives loans, juice, time outs and NPC schedules | Reproducible runs; time outs can't be dodged by closing the tab |
| D5 | Randomness | Seeded sfc32 with a named fork per table, machine, NPC, battle and luck roll; `?seed=` and `?seed=daily` | A shuffle never depends on what else happened that frame; replays and daily runs |
| D6 | Game rules | One pure TypeScript rules engine per game in `src/games/`, with no three.js or DOM; targets in `data/games.json` | Testable math; the 3D table only animates what the engine decided |
| D7 | Math checks | Exact enumeration where the math is closed; seeded Monte Carlo elsewhere: 1 million rounds per game in `npm run check`, 20 million nightly in `math.yml`, failing outside four standard errors of the target | Honest odds stay honest through every change |
| D8 | Shading | `GouraudMaterial`: diffuse light from the N nearest point lights, computed in the vertex shader (8 on desktop, 4 on phones); flat normals on characters | The PS2-era faceted glow the look calls for, cheap on phones |
| D9 | Lighting | Lightmaps on the second UV set for large surfaces, baked vertex colors on props, a light-probe grid for anything that moves, contact-shadow decals, and one shadow-mapped key light over your table on desktop | Baked shadows carry the casino; dynamic light only where things move |
| D10 | Materials | Per-pixel terms only where they pay: felt sheen, Fresnel cubemap metals, neon cores with bloom or glow cards, two-pass glass | Luxury without per-pixel lighting everywhere |
| D11 | Characters | One upright capybara rig of about 50 bones; LODs of about 2,500, 1,200 and 400 triangles; vertex colors from a palette atlas instead of painted textures | A full floor of capybaras on a phone |
| D12 | Crowds | Vertex animation textures beyond the near radius; animation updates at 15 Hz beyond 12 m | Hundreds of capybaras for the cost of a few draw calls |
| D13 | Camera | A third-person follow camera with collision on the floor; first-person seat cameras at tables and machines, with a 0.6-second dolly between them | The brief: third person to roam, first person to play |
| D14 | Input | Pointer Events for mouse and touch, WASD and a virtual stick, tap-to-walk, DOM betting rails over the 3D view | One input model for every device |
| D15 | NPCs | Utility AI for gamblers (bankroll, favorite game, session length, bet style), patrol graphs for staff, navmesh steering | A living floor, and real slot traffic to scout |
| D16 | Heat | A rule-based detector over rolling windows of the player's actions, with every number in `data/heat.json`; it can never change odds | Readable, tunable and fair |
| D17 | Debt and battles | A debt ledger in the simulation; poker battles as a 2D scene on their own rules engine (heads-up hold'em, with Nerve as hit points) | Tension without real-world stakes |
| D18 | Labor | 2D minigames on Canvas 2D with sprite atlases; no second game engine | Small download, one code path |
| D19 | Economy | Every number in `data/*.json`; `npm run sim:economy` replays thousands of runs to tune wages, loans and time-out costs | Balance without code changes |
| D20 | Music | MIDI cues played live by spessasynth_lib through a custom SF3 bank, with layers driven by Heat and debt; Opus renders as a fallback | Tiny downloads and an adaptive score |
| D21 | Assets | glTF (`.glb`) with KTX2 (Basis) textures and meshopt compression | Small downloads, GPU-native textures |
| D22 | Saves | IndexedDB `capycasino-<channel>` with a localStorage fallback, all calls in try/catch; a run save plus a meta save for high scores and settings | Private browsing can block storage |
| D23 | Hosting | GitHub Pages at `creditunionfruitfly.github.io/capycasino`, deployed by GitHub Actions on every merge to `main`, with frozen milestone snapshots | Always-live playtest builds; see [Playtest builds and CI/CD](#playtest-builds-and-cicd) |
| D24 | Build process | Codex on Pro, routed by task to the cheapest capable model, against a two-week allowance plan | See [Milestones and Codex budget](#milestones-and-codex-budget) |
| D25 | Play money only | CB$ is never sold, granted for ads, cashed out or transferred; no gambling ads; no links to real casinos | See [Legal](#legal) |

## Architecture

```mermaid
flowchart LR
  IN["Input<br/>pointer, touch, keys"] --> CAM["Camera and interaction<br/>follow camera, seats, prompts"]
  CAM --> SIM["Simulation, fixed 30 Hz<br/>rules engines, NPCs, Heat, debt, clock, saves"]
  SIM --> AN["Animation<br/>mixers, IK, crowds"]
  AN --> RD["Renderer<br/>GouraudMaterial, lightmaps, materials, post"]
  SIM -->|"events"| UI["DOM UI<br/>HUD, betting rails, Rules and Odds cards"]
  SIM -->|"events"| TWO["2D layer<br/>labor shifts, poker battles"]
  SIM -->|"events"| AU["Audio<br/>MIDI layers, effects, voices"]
  DATA[("Data and assets<br/>JSON, glb, KTX2, SF3, MIDI")] --> SIM
  DATA --> RD
  DATA --> AU
```

- **Engines decide, scenes perform.** A rules engine draws every card, spin and roll from its RNG fork before anything moves. The dealer then deals the card the engine chose, and the roulette ball and dice are steered by animation to land on the result already drawn. Physics never decides an outcome.
- The DOM UI, the 2D layer and audio never touch the 3D scene; they react to events (`game:result`, `heat:change`, `debt:due`, `enforcer:approach`, `clock:hour`, `labor:rank` and so on).
- Systems talk through a typed event bus and plain data components. There is no general-purpose ECS framework.
- The floor loads in zones. The main pit, cage and lobby load first; the slot floor, onsen and lounge bar stream in behind them; the VIP lounge loads when you approach the velvet rope.

## Floor and games spec

The owner's *Master Game & Floor Specification* (`docs/floor-spec.md`) sets the games, variants and limits. This section holds what the code needs from it, with the house edges checked against the Wizard of Odds and the Las Vegas Advisor (sources in the knowledge sheet).

**Zones**

| Zone | What is there | Light and mood |
| --- | --- | --- |
| Main pit | Blackjack, baccarat, roulette, craps and the carnival games | Warm pools of light over each table, darker aisles |
| Slot floor (about 70% of the footprint) | Steppers, video slots, linked progressives, video poker | Machine glow under the neon *Grand Capybara Mega-Jackpot* meter |
| Poker room | Hold'em cash games and sit-and-gos against NPCs | Even, brighter light for reading cards |
| The Hot Spring VIP Lounge | High-limit salon behind a velvet rope, cigar-smoking whales | Low amber light, brass, steam from a private onsen pool |
| Sportsbook and racebook | LED odds walls, capybara swim racing on simulcast | Cool screen light |
| Keno lounge, Big Six and Sic Bo | The money wheel at the entrance, keno boards everywhere | Bulb chasers, gas-neon signs |
| Yuzu Onsen Spa and the Grazing Garden | Hot spring pools with floating yuzu, a grass-and-watermelon buffet, a lily-pond bar | Steam, lanterns, the calmest light in the building |
| Cashier cage | Chips for CB$, cash-outs, loan repayments | Bright, behind brass bars |
| Security and the time-out room | The eye in the sky; the bench where caught players wait | Fluorescent, deliberately unglamorous |
| The loan shark’s booths | A lamp-lit corner in the Citrus Bar and a private booth in the VIP lounge | Warm brass, restrained cigar smoke |
| Staff corridor | Ms. Ledger's office and the service doors, reserved for future resort use | Plain service lighting |

**VIP access.** The velvet rope opens at a current balance of **250,000 CB$**, or with an invitation from Primrose after a **single net win of at least 50,000 CB$**. The invitation lasts for the run. Only a settled guest win qualifies. A returning stake, wages and borrowed money do not earn an invitation. If your balance dips below the threshold without an invitation, finish any reserved wager and leave. New bets, the private spring, VIP cage and the Big Cheese’s VIP booth require admission.

**Hot springs.** Select either public spring or the private VIP spring to soak. An exterior camera faces the guest across the water, with the nose, eyes and ears visible above the surface. Steam rises from the pool. Leave returns the guest to the deck and restores their walking camera.

**The view from a seat.** At a dealer-led table the player's eyes are just above the rail. The felt, cards, chips, dice and wheel occupy the same 3D space as the other seats. Frame the dealer across the table and let players look up to 60° to either side toward their neighbors. Keep any breathing sway gentle and honor reduced motion. Future games should make a deal readable from the dealer's paw to the landing spot and a dice throw readable from release through bounces to rest. The rules engine draws the outcome first. Physics and dealer animations present that result with believable contact, weight and timing.

At slots, video poker and electronic table terminals, the player faces their own cabinet head-on. The bezel stays in view around the reels or screen. For video displays, use a restrained arcade CRT glow and keep artwork readable at Phone resolution. Mechanical steppers retain physical reels. A terminal may open a focused modal HUD for dense selections or text, with focus returning to the same seat on dismissal. The current electronic table terminals demonstrate the two-bar interface using baccarat.

**Games.** Targets for `data/games.json`. Limits are seed values in CB$; the floor spec's limits replace them where they differ. Several carnival games carry trademarked names, so the game shows a working display name until names are cleared (see [Legal](#legal)).

| Game | Rules in the game | Target house edge | Seed limits | Display name (working) | Milestone |
| --- | --- | --- | --- | --- | --- |
| Blackjack | 6 decks, dealer stands on soft 17, double any two, double after split, split to four hands, blackjack pays 3 to 2 | 0.43% | 25–5,000 | Blackjack | M1 |
| Roulette, single zero | 37 pockets | 2.70% | 10–5,000 | Roulette | M1 |
| Video slots and steppers | Virtual reel strips; return to player (RTP) of 88% to 96% per machine | 4% to 12% | 1–500 a spin | Original themes | M2 |
| Must-hit-by progressive | Meters that must hit by a posted ceiling | Set by RTP | 1–100 a spin | Lily Pad Link | M2 |
| Persistence slot | A yuzu meter that carries over between players | Set by RTP | 1–100 a spin | Yuzu Collector | M2 |
| Video poker | Jacks or Better, full pay (9/6) | 0.46% | 5–500 a hand | Jacks or Better | M2 |
| Roulette, double zero | 38 pockets; the 0-00-1-2-3 bet is 7.89% | 5.26% | 10–5,000 | Roulette | M5 |
| Roulette, la partage | Single zero; half of an even-money bet comes back on zero | 1.35% on even-money bets | 500–50,000 (VIP) | Roulette | M5 |
| Craps | Pass, don't pass, come, odds, place bets | 1.41% pass, 1.36% don't pass | 10–5,000 | Craps | M5 |
| Crapless craps | 2, 3, 11 and 12 become points; no don't pass bet | 5.38% on the come-out | 10–5,000 | Crapless Craps | M5 |
| Baccarat | 8 decks, 5% commission, tie pays 8 to 1 | 1.06% banker, 1.24% player, 14.36% tie | 25–10,000; 500–50,000 (VIP) | Baccarat | M5 |
| EZ Baccarat | No commission; a banker win with three cards totaling 7 pushes | To verify | 25–10,000 | Lily Pad Baccarat | M5 |
| Spanish 21 | Dealer hits or stands on soft 17, by table | 0.76% or 0.40% | 25–5,000 | Yuzu 21 | M5 |
| Free Bet Blackjack | Per the floor spec | To verify | 25–5,000 | Free Soak Blackjack | M5 |
| Three Card Poker | Ante and play, Pair Plus side bet | 3.37%; Pair Plus 7.28% | 10–1,000 ante | Tri-Paw Poker | M5 |
| Ultimate Texas Hold'em | Ante, blind and play | 2.19% of the ante | 10–1,000 ante | Hot Spring Hold'em | M5 |
| Let It Ride | Three bets, two can be pulled back | 3.51% | 10–1,000 | Let It Soak | M5 |
| Mississippi Stud | Standard pay table | 4.91% | 10–1,000 ante | Pantanal Stud | M5 |
| Pai Gow Poker | 5% commission | 1.46% | 25–5,000 | Pai Gow Poker | M5 |
| Face Up Pai Gow Poker | No commission; the dealer's hand is dealt face up | 1.81% | 25–5,000 | Open Pai Gow | M5 |
| Casino War | Go to war on ties | 2.88% | 10–1,000 | Capy War | M5 |
| Big Six | The 54-stop wheel below | 11.11% to 24.07% | 1–1,000 a spot | The Money Wheel | M6 |
| Sic Bo | Big and small plus the full layout | 2.78% on big and small | 10–2,000 | Sic Bo | M6 |
| Keno | 80 numbers, 20 drawn; pay tables for 1 to 10 spots | 25% to 29% | 1–1,000 a ticket | Keno | M6 |
| Sportsbook and racebook | Capybara swim racing and fictional leagues; both sides at −110 | 4.55% on a balanced book | 10–10,000 | The Lily Pond Book | M6 |
| Poker room | Hold'em against NPCs; the house takes a rake set in data | Rake only | Blinds from 1/2 to 25/50 | Poker Room | M6 |

**Corrections to the floor spec.** Fix these four before `docs/floor-spec.md` is committed:

1. **Crapless craps** is listed at 1.36% to 1.41%, the standard-craps figures. Its pass line is 5.38% on the come-out, and it has no don't pass bet.
2. **Face Up Pai Gow Poker** is listed up to 2.84%. The Wizard gives 1.81% under one house way (another site lists 1.60%); no source supports 2.84%.
3. **Keno** is listed at 20% to 25%. The Wizard's range is 25% to 29%.
4. **Ultimate Texas Hold'em** is listed at 2.18%. The figure is 2.19% of the ante.

Free Bet Blackjack, EZ Baccarat, full-pay Deuces Wild and 8/5 Bonus Poker had no verified figure. The Engine Engineer computes their edges from the rules with `tools/math/` before their data is locked.

**Rules & Odds cards.** Every game has one, a tap away from its seat. It shows the rules, the full pay table, the house edge (and element of risk where it differs), and one plain sentence such as "With perfect basic strategy you lose about 43 CB$ for every 10,000 CB$ you bet here." Machines show their RTP and hit frequency. Card text is generated from `data/games.json`, so the card and the math can't drift apart.

**Dealing and shuffles.** Blackjack deals from a 6-deck shoe with the cut card at 75% penetration. The pit's countermeasures change that per table as Heat rises (see [Heat spec](#heat-spec)). Every shuffle is a Fisher–Yates shuffle on the table's RNG fork; the shuffle animation is cosmetic.

**Slots.**

- **Families:** 3-reel steppers with one line, 5-reel video slots with 20 lines and a free-spin bonus, the *Lily Pad Link* must-hit-by bank (a minor meter that must hit by 2,500 CB$ and a major by 25,000), the *Yuzu Collector* persistence machines (15 yuzus trigger the bonus; the count stays with the machine, not the player), and the *Grand Capybara Mega-Jackpot*, a floor-wide progressive that resets at 100,000 CB$.
- **Outcomes:** each reel stop is drawn on its own from a weighted virtual strip on the machine's RNG fork, so no near-miss is ever engineered. The reels then spin to the drawn stops.
- **Honest celebration:** sound and light scale with the net result, never the gross payout. A payout below the bet plays a quiet tick (see [Audio and music spec](#audio-and-music-spec)).
- **Original themes only:** *Yuzu Fever*, *Hot Spring Riches*, *Watermelon Sevens*, *Lily Pad Link*, *Yuzu Collector* and more, all in the casino's palette.

**Big Six (The Money Wheel).** 54 stops: 24 marked 1 (pays 1 to 1), 15 marked 2, 7 marked 5, 4 marked 10, 2 marked 20, and two logo stops, the *Capybara Crown* and the *Golden Yuzu*, each paying 40 to 1. Those are the Las Vegas wheel's edges: 11.11%, 16.67%, 22.22%, 18.52%, 22.22% and 24.07% per logo.

**Sportsbook and racebook.** No real sports and no real data. Capybara swim races run on the simulcast every five minutes of play time; the *Lily Pad Water Polo League* and the *Grass Bowl* run fictional seasons. Lines come from each swimmer's or team's simulated strength, both sides of a game are priced at −110, and results come from the sportsbook's RNG fork.

**Keno.** A draw every three minutes of play time, shown on boards across the floor. Pay tables for 1 to 10 spots live in data, each between 25% and 29%.

**Poker room.** Cash games and sit-and-gos against NPCs, who share the enforcers' hand evaluator but play for real chips. Winning at poker draws no Heat, since you beat other players, not the house.

**Comps.** Servers bring free drinks while you play (each restores 5 Nerve). The host offers buffet plates and onsen passes worth 20% of your theoretical loss (house edge times total wagered). Comps stop at Heat 50.

**Yuzu Night.** The yuzu bath is a Japanese winter-solstice custom, and Izu Shaboten Zoo has given its capybaras a hot bath since 1982, now with yuzu floating in it. So around the real winter solstice (read from the device's date), the resort decorates in yuzu, the onsen pools fill with floating fruit, and *Yuzu Fever* slots run a themed free-spin feature at the same RTP.

## Heat spec

Heat measures how much the house suspects you of advantage play. It runs from 0 to 100. The [pit rules](data/heat.json) and [count indices](data/heat-indices.json) set its thresholds. It can never change a game's odds.

**Checking Heat in play.** Select the eye next to your name. It shows your score, the last six reports and the rules for the current seat. The eye opens as attention rises. On the floor it gives a general guide. At a game it offers actions such as **Tip dealer**, **Inspect meters** or **Turn a card** when available. A tip costs 1 CB$ and lowers Heat by 2, at most once every five minutes of play.

| Where you play | What the pit can see |
| --- | --- |
| House games and ticket counters | A settled receipt returning at least 20× the total amount committed, including additions and side bets, gets one independent 2% luck roll. A hit adds 25. Tickets count at settlement even if you have walked away. Reloading cannot roll again. |
| Blackjack, Yuzu 21, Free Soak, baccarat and Capy War | Public faces in a physical shoe count once across hands, splits, nearby guests and linked screens. The pit compares the last 40 opening stakes with the true count using Spearman rank correlation and average ranks for ties. It can see when you watch a hot shoe or leave a cold one. |
| Blackjack and its variants | The pit compares your actual choice with [the indices](data/heat-indices.json) for that variant. The dealer offers insurance before peeking under an ace. |
| Tri-Paw, Hot Spring Hold’em, closed Pai Gow, both stud games and blackjack variants | A careless dealer can expose a reserved card. **Read flash** shows that card. The following play draws Heat. In stud, it is the first shared card. A face-up hand offers no hidden card to read. |
| Salon Midi Baccarat and Salon Privé | The leaf on a turned back marks the first Player card as 0–5 or 6–9 baccarat points. Each request counts. It never replaces the card. |
| Slot banks and progressives | The host tracks walks past the same bank, explicit meter checks and quick entries after an actual NPC departure. Inspecting the stud progressive also counts. |
| Poker room | Pots and tournament awards are exempt. A house ticket can still draw attention. Complimentary tea resumes below 50. |

At 25 the dealer calls “Checks play” if you at least double your stake at the same table. Short shoes keep enough cards to finish every split. At 50, joining or raising requires a fresh shoe. An already reserved shared draw finishes first. At 75, agree to the stated stake or leave. You can finish a hand already on the felt. At 100, the game saves the order with the triggering event. In the room choose **Pause** or wait out the sentence. The optional skip shows the price and resulting balance before you confirm. Both exits return you to the west hall.

For a fresh playtest use `?flags=heat&heat=75` or `?flags=heat&heat=100`. These starting scores apply only to new runs. Loading an existing guest preserves the saved Heat, history and any time out.

**Signals**

| Signal | How the game detects it | Heat |
| --- | --- | --- |
| Bet follows the count | The engine keeps a Hi-Lo true count for every shoe. Over your last 40 hands, the rank correlation between your bet and the true count is 0.4 or more, with a bet spread of 4 to 1 or more | +3 per hand while true |
| Index plays | A departure from basic strategy that a count index justifies at the current true count (list in data), such as insurance at +3 or standing on 16 against a 10 above 0 | +4 each |
| Wonging | Watching two or more rounds within 2 m of a table without betting, then sitting at a true count of +2 or more, or leaving within two rounds of it dropping to −1 | +8 |
| Table hopping | Three tables in ten minutes | +5 |
| Slot scouting | Three passes along the same bank in ten minutes, or inspecting a progressive or persistence meter | +4 per pass |
| The swoop | Sitting at a must-hit-by machine within 5% of its ceiling, or a persistence machine at 80% full, within 60 seconds of its NPC player leaving | +15 |
| Edge sorting | Asking the VIP baccarat dealer to turn a card, which exposes the deck's asymmetric back pattern | +10 per request |
| Hole-carding | Acting on a card that a careless dealer flashed; careless dealers flash a hole card on about 5% of hands | +10 |
| Luck | Any win of 20 times the bet or more has a 2% chance to draw the eye | +25 |

You can count however you like, in your head or on paper. The detector only sees what the pit sees: your bets, your plays and where you walk. A player who varies bets at random shows no trend, which is exactly what real surveillance looks for.

**The ladder**

| Heat | What happens |
| --- | --- |
| 25, noticed | The pit boss drifts over, head turning to follow you; the dealer calls "checks play" when your bet jumps; penetration at your table drops from 75% to 65% |
| 50, watched | The dealer shuffles whenever you raise; no mid-shoe entry for you; comps stop |
| 75, backed off | The pit boss asks you to flat-bet or leave the game; at slots, Primrose moves you along |
| 100, surrounded | A radio chimes, two to four guards and the pit boss close in, and they escort you to time out |

**Cooling off.** Heat falls one point per minute of play without signals, three times faster in the onsen. Tipping a dealer takes off 2 (at most once every five minutes), and five minutes at a game with no advantage path (plain slots, keno, Big Six) takes off 3.

**The surround.** One radio chimes. Two to four guards walk to a ring 1.2 m around you, the pit boss steps in front and beckons, and your controls lock. The camera cuts to a grainy security-camera angle for the escort, then to a wide shot of the time-out room.

**Time out.** The first time out lasts 5 minutes; each later one in the same run adds 5 (5, 10, 15 and so on). Paying 1,000 CB$ skips it at any point, if you have it. The timer runs on the play-time clock, so it pauses with the game. The room holds the only clock in the building, a bench, CCTV monitors showing the floor live, and Officer Doze with his paper. On release, Heat drops to 25 and he points you to the door.

```json
{
  "thresholds": { "noticed": 25, "watched": 50, "backedOff": 75, "surround": 100 },
  "cooling": { "perMinute": 1, "onsenMultiplier": 3, "tip": 2, "tipCost": 1, "tipEveryMinutes": 5, "plainGameMinutes": 5, "plainGame": 3 },
  "signals": {
    "betTracksCount": { "window": 40, "minCorrelation": 0.4, "minSpread": 4, "heat": 3 },
    "indexPlay": { "heat": 4 },
    "wonging": { "watchRounds": 2, "radiusM": 2, "sitAtTrueCount": 2, "leaveAtTrueCount": -1, "leaveRounds": 2, "heat": 8 },
    "tableHopping": { "tables": 3, "minutes": 10, "heat": 5 },
    "slotScouting": { "passes": 3, "minutes": 10, "heatPerPass": 4, "passM": 2.5, "aisleM": 1.6 },
    "swoop": { "ceilingWithin": 0.05, "persistenceFull": 0.8, "secondsAfterLeave": 60, "heat": 15 },
    "edgeSortRequest": { "heat": 10 },
    "holeCard": { "flashChance": 0.05, "heat": 10 },
    "luck": { "minMultiple": 20, "chance": 0.02, "heat": 25 }
  },
  "countermeasures": { "checksRaise": 2, "noticedPenetration": 0.65, "basePenetration": 0.75 },
  "plainGames": [
    "video-slots-and-steppers", "video-poker", "keno", "big-six", "sic-bo",
    "roulette-single-zero", "roulette-double-zero", "roulette-la-partage",
    "craps", "crapless-craps", "sportsbook-and-racebook", "face-up-pai-gow-poker"
  ],
  "blackjackGames": ["blackjack", "spanish-21", "free-bet-blackjack"],
  "reelGames": ["video-slots-and-steppers", "must-hit-by-progressive", "persistence-slot"],
  "carelessDealers": ["clover", "staff-03", "staff-16", "truffle", "staff-07", "staff-08", "staff-09", "staff-11"],
  "traffic": {
    "watchSeats": [
      {"station":"table--4.5_2.4","seat":1},{"station":"table--7.15_-18.4","seat":1},
      {"station":"table--12_-15.25","seat":1},{"station":"table-13.97_6.5","seat":1}
    ],
    "machineSessionSeconds": 120, "vacancySeconds": 75
  },
  "scene": {
    "ringMetres": 1.2, "minGuards": 2, "maxGuards": 4,
    "surroundTicks": 150, "escortTicks": 150, "releaseTicks": 72,
    "exitX": -9.5, "exitZ": 17.28
  },
  "timeOut": { "firstMinutes": 5, "stepMinutes": 5, "skipCost": 1000, "heatAfter": 25 }
}
```

## Debt spec

**The Big Cheese.** He spends about 20 minutes of active play under the lamp at Citrus Bar, then walks to the Hot Spring VIP Lounge for his next sitting. Anyone can do business at Citrus. Only admitted guests can reach his VIP booth. He closes the book to stand up, walk and settle into the other seat. His enforcers keep their appointments wherever he is.

**Find him.** Open **Ledger** under your player card. Choose **Big Cheese** to walk to his current booth, or approach him and choose **Talk → Ledger**. If he’s in VIP and you can’t get in, the ledger shows the time until he sits down at Citrus. The **Public cage** accepts payments throughout the rotation. The directions in your notebook never issue a loan.

**Borrow or repay.** Check the terms at the booth, then choose **Borrow**. One envelope adds 10,000 CB$ to your balance and records 11,000 CB$ owed. At the cage or his occupied booth, enter a payment to the cent or choose **Max**, then **Pay**. Every spot, fee, interest charge and payment stays in the ledger. Interest compounds on the unpaid total every hour from the first outstanding spot. A top-up or partial payment keeps that clock running. Clearing the balance starts a clean page for the next loan.

| Rule | Value in `data/debt.json` |
| --- | --- |
| A spot | You receive 10,000 CB$ and owe 11,000 (10% vig up front), at most once per hour of play |
| Juice | 5% of the unpaid balance at every further hour |
| In the red | Owing 50,000 CB$ or more, or any balance unpaid for three hours |
| Repaying | At his booth or the cashier cage, any amount, any time |
| Getting clear | Pay below 50,000 CB$ before three hours, or pay in full once the balance is three hours old |

**Pressure.** Once a balance is three hours old, even a few unpaid cents can put you in the red. The higher tiers add opponents and give greater weight to their specialists. Reaching a new tier can bring a visit forward. Going below every trigger cancels a pending visit. Winning a challenge gives you 15 minutes free of that particular enforcer. Other enforcers can still visit.

| Outstanding balance or age | Time to next visit in active minutes | Eligible enforcers |
| --- | --- | --- |
| 50,000 CB$ or any amount unpaid for three hours | 8–15 | Mudslide and Pinstripe |
| 100,000 CB$ | 8–12 | Add Knuckles and Lefty |
| 200,000 CB$ | 8–11 | Add The Accountant |

**At the table.** A visitor waits behind your chair while you finish a hand. Already-due tickets settle first. The crew waits outside the staff corridor and time-out room, and until the current shift or security encounter is over. Leaving a seat or reloading won’t cancel a summons. A collection, the notebook and the cashier all pause the play clock.

| Enforcer | Nerve | Style | Tell |
| --- | --- | --- | --- |
| Mudslide | 60 | Patient; calls nearly everything | Sips his drink before a call |
| Pinstripe | 80 | Smooth and aggressive; bluffs often | Straightens his tie when bluffing |
| Knuckles | 100 | Big raises, rarely bluffs | Cracks his knuckles on a strong hand |
| Lefty | 110 | Sleight of paw; may palm a card once per fight | A sleeve twitch just before he palms |
| The Accountant | 140 | Tight and mathematical; reads your bet sizes | Taps his calculator when he holds the best hand |

Tells are right about 80% of the time, so reading them pays without solving the fight.

**The poker battle.** A 2D turn-based duel in heads-up Texas Hold'em, dealt from a fresh deck each hand on the battle's RNG fork.

- **Nerve** is hit points. Yours tops out at 100 and does not regenerate on its own: soaking in the onsen restores 10 a minute, a Grazing Garden plate restores 25 for 300 CB$, and a free drink restores 5. Nerve carries over between fights.
- **Each hand** both sides ante 2 Nerve. Each street (preflop, flop, turn, river) is one turn.
- **Actions:** Raise (stake 10 or 20 more Nerve), Call, Check when there is nothing to call, Bluff, or Fold.
- **Bluff** is a raise of 20 with a chance to force a fold: 0.35 plus your Poker Face minus his Read, plus 0.25 with a cigar, kept between 0.05 and 0.85. If he doesn't fold, the raise stands.
- **Fold** costs only what you staked this hand.
- **Showdown:** the loser takes the whole pot as damage, plus a bonus for the winning hand: +5 for two pair, +10 for three of a kind, +15 for a straight, +20 for a flush, +30 for a full house, +50 for four of a kind and +80 for a straight flush. A tie splits the pot and nobody takes damage.
- **Items,** each once per fight: a yuzu spritzer restores 20 Nerve, a cigar adds 0.25 to the next bluff, and a lucky yuzu cancels one hand bonus. They are bought at the lounge bar or earned as comps.
- **Poker Face** starts at 0 and rises by 0.05 with each battle won, up to 0.25. Enforcer Read runs from 0 to 0.3 by tier.
- **Lefty's palm:** the sleeve twitch shows first. Press *Call it* when he has palmed a card and he forfeits the hand and takes 20 damage; call it wrongly and you take 10.
- **Enforcer AI:** each decision estimates hand strength from 200 random run-outs, then applies the enforcer's aggression, bluff rate and calling threshold from `data/cast.json`.

**Playing a challenge.** Tap the action rail, or use **C** to check or call, **1** or **2** to raise 10 or 20, **B** to bluff and **F** to fold. Against Lefty, use **I** or **Call it** on the street where you see the twitch. A twitch can be a bluff. **Items** and **Rules** open the pocket and guide. The optional **Hand strength helper** samples 200 possible outcomes from your own cards and the visible board. Take as long as you like. Reloading restores the current decision.

**Between visits.** The notebook shows Nerve, losses, Poker Face and who has backed off. After a loss, choose **Walk to free spring** or open **Ledger → Public spring**. The walk costs nothing, even with an empty wallet. Stay in the water to recover 10 Nerve per minute. It takes 2 Nerve to ante. For a quicker refill, visit **Grazing Garden** for a plate or **Citrus Bar** for an item. The bar sells a yuzu spritzer for 200 CB$, a cigar for 150 and a lucky yuzu for 250. Carry one of each. Eligible guests can also spend comp credit. A complimentary drink at a settled hand restores up to five Nerve, at most once per five active minutes. The poker room also offers its own citrus tea. Heat of 50 or higher puts comps on hold.

**Playtest.** On a fresh run, `?flags=debt,battle,vip&owe=200000` opens a ledger at the highest tier without crediting the guest’s cash. It uses the regular schedule. The test amount never replaces an existing book. For a repeatable economy comparison, run `npm run sim:economy -- --runs 5000`. The [simulator](tools/engine/economy-sim.ts) follows seven scripted strategies on matched seeds and checks cash, debt, comp credit, wagers and saved results. See the [5,000-run comparison](docs/tasks/M3-1.md#economy-baseline).

**Winning and losing.** Win and you walk away. Your losing streak resets and that enforcer stays away for 15 minutes. Lose and he collects 10% of your CB$ (at least 1,000, or everything if you hold less) toward the vig; it doesn't reduce what you owe. An ashtray on the HUD holds one cigar stub per straight loss.

**The kill screen.** The third straight loss ends the run. The frame freezes for half a second and fades to sepia. A calm lily pond fills the screen with a bowler hat floating on it, then the *Capy Gazette* spins in with the headline **"[NAME] SLEEPS WITH THE KOI"**. The run summary follows: hands played, biggest win, time outs served, debt owed, and the enforcer who dealt the last hand. The music is solo piano and one sad trombone. No weapons, injuries or bodies are ever shown.

```json
{
  "spot": { "amount": 10000, "vig": 0.10, "everyMinutes": 60 },
  "juice": { "rate": 0.05, "everyMinutes": 60 },
  "inTheRed": { "owedAtLeast": 50000, "unpaidMinutes": 180 },
  "enforcers": { "everyMinutes": [8, 15], "cooldownAfterWinMinutes": 15, "tiers": { "50000": ["mudslide", "pinstripe"], "100000": ["knuckles", "lefty"], "200000": ["accountant"] } },
  "battle": { "ante": 2, "raises": [10, 20], "bluffBase": 0.35, "bluffRange": [0.05, 0.85], "tellAccuracy": 0.8 },
  "battleLoss": { "share": 0.10, "minimum": 1000 },
  "killScreen": { "straightLosses": 3 }
}
```

## Labor spec

A small **Labor** button below the left player HUD opens a centered arcade board. A newly named capy can browse all eight gigs from the floor or a seat, at any balance. Choose a tile and press **Play** or select the same tile again. Read the controls, choose **Assist** if you like, then press **Start shift**. Browsing is free. Closing the board returns you to your original spot or seat.

| Gig | What the capy does |
| --- | --- |
| [Griddle Stack](docs/labor-griddle-stack.md) · Fast food | Read the order ticket and catch each burger layer on the bun. |
| [Bento by Bike](docs/labor-bento-by-bike.md) · Food delivery | Steer a lunch courier through the cycle lane and stop at the matching doorstep. |
| [Mop Sweep](docs/labor-mop-sweep.md) · Janitorial | Chase a juice spill across the tiles with one broad mop stroke. |
| [Stem Trim](docs/labor-stem-trim.md) · Floristry | Watch the ribbon mark and snip a bouquet stem to length. |
| [Parcel Post](docs/labor-parcel-post.md) · Postal sorting | Read a parcel’s stamp and send it down the chute with the matching symbol. |
| [Sock Hop](docs/labor-sock-hop.md) · Laundry | Pick out a sock’s patterned mate and peg the pair together. |
| [Shelf Shuffle](docs/labor-shelf-shuffle.md) · Bookselling | Find the gap in a numbered shelf and slide the returned book home. |
| [Seedling Squad](docs/labor-seedling-squad.md) · Plant nursery | Water a seedling and lift the spout when its gauge reaches the marked band. |

**Shift options.** Before a shift, choose **Options** for 100%, 125% or 150% text. Left-handed controls move Pause and the bike bell to the left while preserving the order of the lanes. These choices apply to all eight gigs during this visit. Seedling Squad also lets you tap once to start watering and again to stop. The [shift gallery](art/review/labor/README.md) shows the controls and finished stages.

**Playing a shift.** Each gig plays inside its own modal with an original Canvas 2D stage, props and capybara work sprites. A shift lasts 120 seconds of play time. Twelve ten-second rounds each give a short verb prompt, a few seconds to act, and a readable result before the next prompt. Later rounds vary the work order within that gig. Sprite poses run at 12 fps over the fixed 30 Hz simulation. Each gig supports touch and keyboard, gives visual cues for sounds, and offers an assist at full wage. Reduced motion keeps targets and timing cues legible.

**Work limit.** Complete up to **10 gigs** back to back across the whole Labor board. Each finished two-minute shift counts once, including when you repeat the same gig. The tenth pays its usual wage and starts a **one-hour cooldown** before another shift can begin. Taking a full hour of active play between gigs also clears a partial streak. Switching jobs, closing the board or reloading preserves the count. You can browse every tile throughout the break. An unfinished shift or a visit to the board uses no allowance.

Choose a job to see your completed shift count. The board shows how much of the break remains. The cooldown follows the resort play clock and pauses in the Labor picker, in menus, or while the game is closed. Return to the floor to advance it. The limit and duration live in `data/jobs.json`.

**Wages.** Each round has two visible scoring goals, worth one mark each. At the end of the shift, take the whole percentage of marks earned out of 24 and apply the thresholds in `data/jobs.json`. Pay once for the completed shift. A single round, a preview or an abandoned shift pays nothing. All eight gigs use the same table and are open from the outset.

| Rank | Minimum score | Wage per completed shift |
| --- | ---: | ---: |
| S | 95% | 1,000 CB$ |
| A | 85% | 750 CB$ |
| B | 70% | 500 CB$ |
| C | 50% | 300 CB$ |
| D | 0% | 150 CB$ |

A perfect shift pays for one time-out skip. Ten perfect shifts earn 10,000 CB$ in 20 minutes of work, followed by the one-hour break. Shift rank depends on the work performed. Heat, debt, stakes and luck play no part. The shared wage and rank data apply equally when assists are on.

**Pause and return.** Use **Pause** or Escape to stop the shift. Backgrounding the game or turning a phone upright also pauses it. Resume in landscape or choose **Abandon shift** to return unpaid. Live tickets can mature while you work. The stage keeps your seat and blocks floor movement and table shortcuts. After your wage saves, choose **Work again** or **Back to board**. If saving fails, retry before leaving to keep the earned wage.

**Resort continuity.** The HUD opens the arcade from any station. The main pit, slot floor, front drive, Yuzu Onsen Spa, back of house, hotel tower and staff corridor with Ms. Ledger’s office remain available for resort play. Enforcers wait until you finish the shift and return to the floor.

## Camera and controls spec

- **On the floor (third person):** a follow camera 3.2 m behind and 1.7 m above the player, looking over the shoulder, spring-damped. Collision with walls, pillars and slot banks pulls it in. Mouse drag or the right side of a touch screen orbits it; walking re-centers it behind you.
- **Moving:** WASD moves relative to the camera. The left and right arrow keys turn the view, and up and down tilt it. Hold Shift to trot. On touch, a virtual stick under the left thumb, tap-to-walk on the floor, and a double tap to trot.
- **Directory.** Search by game, family or room. The map previews the walking route, distance and location of the selected game. The Directory keeps a saved wager or receipt tied to the correct station. On trips of at least 8 m, your capy can trot on long straight sections and slow down for turns and seats. Reduce motion keeps a walk. Steer manually to cancel the approach.
- **Postcard.** While roaming, press P or open Menu and select Postcard. Play pauses. Drag or use the arrows to frame the room, adjust Zoom and choose whether your capy appears. Save PNG downloads the view without controls. Reset restores the original framing. Done, P or Escape returns to the floor.
- **Interacting:** within 1.5 m of a seat, machine, character, booth or door, a prompt bubble appears. Press E or Enter, or tap the bubble.
- **Choosing a seat.** Hover over a game with a chair or stool to give that station a slight, steady glow. Click or tap the station to take a seat. At a bank, each cabinet has its own stool and highlight. In the Keno Lounge and Sportsbook, select the gaming booth to face the board. A camera drag keeps its usual look control. The nearby interaction also supports E or Enter.
- **Sitting down.** The capy approaches the seat, turns to face the game and lowers into the chair. An eased 0.6-second camera move carries the view from behind the capy to seated eye height. At a physical table the felt fills the foreground. At a cabinet the player's own screen or reels face the camera. Reduced motion uses a direct camera cut.
- **Leaving.** While seated, **Leave** sits in the bottom-right corner, on the same side as **Menu**. Leave or Escape returns the player to the aisle and restores the third-person camera and walking controls. The seating interaction places no bet and starts no round.
- **Table controls.** Use touch, pointer or keyboard. Number keys select the visible chip denominations in order. H, S and D select Hit, Stand and Double when available.
- **Scripted moments:** the surround switches to the security-camera angle for the escort; the time-out room is a fixed wide shot; enforcer approaches frame the enforcer over your shoulder before the battle screen.
- **Phones:** landscape only, with the orientation guard from [Platforms and tiers](#platforms-and-tiers). Every control has a touch target of at least 44 by 44 CSS pixels.

## Rendering spec

**Ultra · Path tracing** is a single checkbox in Menu or Controls & access on
a supported desktop. It starts off and remembers your choice on this device
for the current save channel. The camera renders the full scene. Secondary
rays trace the static rooms for area-light shadows, two diffuse bounces and
glossy highlights. Moving guests appear in screen-space marble reflections.
The image refines in place and adapts to slower frames. Turning Ultra off
releases its graphics resources. See [the rendering decision](docs/decisions/0003-resort-ultra.md).

Standard and Ultra on desktop share the additional faceted chandelier drops,
ceiling coffers, fluted columns, arch and brass capy crest, compass inlay,
and the detail on gaming furniture. The detail pack and path-tracing pipeline
stay off Phone and Low. Every tier gets the woven carpet and contact shadows.

- **`GouraudMaterial`:** a `ShaderMaterial` that includes three.js's skinning, morph and fog chunks. The vertex shader loops over the N light uniforms (8 on desktop, 4 on phones) and sums Lambert diffuse with a smooth falloff to each light's range. The fragment shader multiplies albedo (a vertex color or the palette atlas) by baked light (a lightmap texel or the probe ambient) plus the interpolated vertex light, then adds the material's per-pixel term. There is no per-pixel specular: Gouraud smears highlights across low-poly faces, so shine comes from the material terms instead.
- **Choosing lights:** each frame the CPU ranks the point lights near every moving object by intensity over distance squared and uploads the top N. A light that drops out of the top N fades over 0.25 seconds instead of popping. Static scenery never uses this path; its light is baked.
- **Flat facets:** characters are non-indexed meshes with face normals, so the concept sheet's facets read under every light. The environment may use smooth normals on curved props such as columns and chip edges.
- **Baked light:** Blender (Cycles) bakes every fixture. Floors, walls and felts get a lightmap on the second UV set (2048² per zone on desktop, 1024² on phones, KTX2 with RGBM encoding so highlights brighter than 1.0 survive). Props get baked vertex colors. A light-probe grid at 2 m spacing gives every mover its ambient light, so a capybara walking from a neon aisle into the onsen picks up the right color.
- **Shadows:** contact-shadow decals under every character, driven by the foot bones, on every tier. Desktop tiers add one shadow-mapped key light (1024², PCF) over the table where you sit.
- **Materials:**

| Material | Look | Per-pixel term | Phone fallback |
| --- | --- | --- | --- |
| Table felt | Soft green nap, brighter at grazing angles, printed layout | Rim-weighted sheen, tiling fiber noise, layout decal, baked darkening under chip stacks | Sheen kept, noise at half resolution |
| Brass, gold, chrome | Rails, chip trays, the roulette turret, slot trim | Reflection of the zone's baked cubemap, weighted by Fresnel; brushed brass adds a streak texture | 128² cubemaps |
| Gas neon | Tubes on walls and signs | A white-hot core fading to the gas or phosphor color at the edges, plus bloom; power-on stutter and slight flicker | A camera-facing glow card instead of bloom |
| Glass and crystal | Slot glass, chandelier drops, amber dice | Back faces first, tinted, then front faces with reflection; additive sparkle on crystal | No sparkle |
| Marble | The lobby and the VIP lounge floor | A faint cubemap reflection | Reflection off |
| Casino carpet | Yuzu, lily pads and capybara silhouettes in a 1.35 m repeat | Woven borders, rosettes and fiber relief | Same pattern in the smaller atlas |
| Chips and cards | Clay chips with edge inserts and a capybara inlay; one card atlas | Instanced stacks; a four-color deck option | Same |
| Water and steam | Onsen pools with floating yuzu | Vertex waves, cubemap reflection, steam billboards | Fewer steam cards |

- **Neon, as real signs work:** pure neon glows reddish-orange; other colors come from argon and mercury lighting a phosphor coating inside the tube. Model the electrode caps and wall standoffs, give each sign a real gas or phosphor color, and keep flicker off under reduced motion.
- **Smoke:** cigar smoke is soft flipbook billboards that rise and curl, with an occasional smoke ring; haze gathers slowly in the VIP lounge and the loan shark's booth.
- **Post:** bloom on desktop tiers, a warm grading LUT per zone, a light vignette, FXAA on phones.
- **Atmosphere:** warm distance haze, slow ceiling fans that flicker the light under them, bulb chasers on signs, and scripted jackpot moments that sweep colored light across the slot floor. Time outs drop the room to fluorescent white. Reduced motion turns off flicker, light sweeps and camera sway, and no effect ever flashes the whole screen.

## Animation spec

- **Skeleton:** root, hips, three spine joints, neck, head, jaw, two joints per ear, eyes, a tail stub, arms ending in four-fingered hands, and legs ending in three-toed feet, about 50 bones in all. Real capybaras have four toes on the front feet and three on the back, slightly webbed, with eyes, ears and nostrils high on the head; the rig keeps that, standing upright. Four weights per vertex.
- **Face blendshapes:** blink, smile, sneer, cheek puff, whisker twitch, ear flatten, eyes half-closed (onsen bliss) and cigar clench.
- **Stack, in order each frame:** locomotion blend (idle, walk, trot, turns, starts and stops), full-body actions, additive layers (breathing, ears, blinks, cigar puffs), look-at, two-bone IK (feet on stairs and onsen steps; paws to chips, cards, levers and cigars), then springs (ears, cheeks, tie tails).
- **Look-at with meaning:** from Heat 25 the pit boss's head tracks you; enforcers lock eyes when they approach; dealers glance up when you push out a big bet.
- **Locomotion:** walk at about 0.8 m/s and trot at about 1.6 m/s, authored in place with `extras.authoredSpeed`. The default is a short-legged, hip-swinging waddle; each role changes stride, arm swing and posture.

| Role | Walk | Signature idles and actions |
| --- | --- | --- |
| Player | Relaxed waddle; a trot when an enforcer is near | Chip shuffle in the paw, phone check, yawn, sit at a table or slot |
| Dealers | Brisk and upright | Shoe deal, pitch, burn, chip cutting and color-up, sweep, roulette spin and ball launch, stick push, baccarat squeeze, clearing hands |
| Pit bosses | Slow patrol, paws behind the back | Arms crossed, earpiece touch, the long stare, the beckon |
| Guards | Heavy, in step | The surround, the shoulder escort, the door point |
| Cocktail servers | Tray-balanced glide | Serve, swerve around players, tray spin |
| VIP whales | Slow strut, cigar first | Cigar puff, smoke ring, ash tap, chip toss |
| The Big Cheese and enforcers | Swagger | Pillar lean, coin flip, knuckle crack, path block, envelope hand-off |
| Tourists and regulars | Amble, stop to gawk | Cheer, groan, slump, high-five, lever pull |
| Onsen guests | Wade, float | Soak with eyes half-closed, a yuzu balanced on the head, a bird landing on the back |

- **Clip list (about 100 for first playable):**
  - **Shared (16):** idle, walk, trot, turn left and right, start, stop, sit on stool, stand from stool, seated idle, lean on rail, stairs up and down, wade in, float, climb out and shake off water.
  - **Player (16):** chip shuffle, phone check, yawn, small win, big win, groan, slump, tip the dealer, cash in at the cage, eat watermelon, soak, paws up at the surround, escorted walk, bench sit, stretch on release, put on uniform.
  - **Dealers (20):** shoe deal, single-deck pitch, burn card, peek for blackjack, flip hole card, chip cut and stack, color-up, pay out, sweep, riffle, strip, box the deck, roulette spin and ball launch, place the dolly, clear the layout, stick push and pull, baccarat squeeze, wheel spin, keno draw, clearing hands, tap out and step in.
  - **Pit bosses (6):** patrol, arms crossed, earpiece touch, stare, beckon, clipboard note.
  - **Guards (5):** in-step walk, step into the ring, radio signal, shoulder escort, door point.
  - **Servers (5):** tray glide, take an order, serve, swerve, tray spin.
  - **Whales (6):** strut, cigar puff, smoke ring, ash tap, chip toss, bored yawn.
  - **The Big Cheese (6):** booth sit, count bills, coin flip, cigar puff, slow beckon, envelope slide.
  - **Enforcers (10):** swagger, pillar lean, path block, knuckle crack, tie straighten, drink sip, sleeve twitch, calculator tap, gloat, sulk.
  - **Crowd (10):** amble, gawk, cheer, groan, high-five, lever pull, button slap, ticket out, chat, soak with a yuzu on the head.
- **Clearing hands:** dealers show both empty paws, fingers spread, turning them to show palms and backs, whenever they enter or leave a game, as casino regulations such as Ohio's require of real dealers.
- **Capybara calm:** idles are slow: long blinks, ear flicks, nose twitches, chewing. Small birds land on calm NPCs in the garden and the onsen; the bird is a tiny separate rig with three clips (land, hop, fly off).
- **Crowds:** beyond the near radius, capybaras switch to vertex animation textures: eight loops (walk, idle, cheer, groan, lever pull, seated idle, soak, chat) baked into textures from the 400-triangle LOD and drawn instanced. Animation and IK update at 15 Hz beyond 12 m.
- **2D sprites:** the labor minigames and poker battles use sprite sheets in the 3D look: flat color blocks, three tones per surface, 12 frames a second. Battle sheets need idle, think, bet, bluff, fold, hit, knockout and victory for the player and each enforcer, plus each enforcer's tell; every job needs its uniform walk, work and celebrate frames.
- **Authoring:** keyframed in Blender at 30 fps. Clips are named `capy.<role>.<category>.<name>` (for example `capy.dealer.deal.pitch`). Every role shares the skeleton; outfits and props are separate skinned meshes and attachments.

## Audio and music spec

**The room.** The ear should know where you are with your eyes closed: chiming slots, clacking chips, a band down the hall, water and birdsong by the onsen, and a guard’s radio chime when you've pushed too far.

**The slot chorus.** The legend that every slot machine plays in C is half true: IGT has said its original sounds "were centered in the key of C", and that this went away with themed content. Capy Casino keeps the legend on purpose. Idle slot chimes sit in C major pentatonic, each machine family has its own three-to-five-note motif in C, and the score favors keys that blend with it (C, F, G, A minor, D minor).

**Honest celebrations.** In a University of Waterloo study, 96 gamblers misremembered "losses disguised as wins" (payouts smaller than the bet, played with winning sounds) as wins, more so with the sound on. So celebration follows the net result, never the gross payout:

| Net result of the spin or hand | Sound |
| --- | --- |
| A loss, including a payout below the bet | A soft tick; the credit meter rolls silently |
| Break even | One bell |
| Up to 5 times the bet | A short chime run |
| 5 to 50 times | Bell tree, a vibraphone arpeggio, a coin cascade |
| Over 50 times, or a jackpot | The band's fanfare, a sweep of colored light, a crowd cheer |

**The score.** Ritzy, upbeat casino jazz and lounge, warmed with tropical and bossa colors. The tropical lounge sound descends from 1950s exotica: vibraphone instead of strings, bird calls, conga, bongos, gongs, boo bams and bell tree. Capy Casino borrows the instruments and the birdsong and leaves out the genre's faux-tribal chants and "savage" imagery. Every melody is original; prompts and briefs never name real composers, records or songs.

| Cue | Style | Lead colors | Tempo |
| --- | --- | --- | --- |
| Name your capybara (menu) | Lounge waltz | Vibraphone, brushed snare, upright bass | 96 |
| Main pit | Swinging small-band jazz | Muted trumpet, piano, upright bass, brushes | 132 to 150 |
| Slot floor | Bright bossa with exotica color | Vibraphone, nylon guitar, bell tree, shaker | 120 to 128 |
| Poker room | Cool jazz | Tenor sax, piano trio | 100 to 112 |
| Hot Spring VIP Lounge | Late-night lounge | Electric piano, flugelhorn, soft strings | 84 to 96 |
| Onsen and Grazing Garden | Slow bossa nova | Nylon guitar, flute, birdsong, water | 76 to 88 |
| Sportsbook | Big-band shout | Full brass, hand claps | 160 |
| The loan shark's booth | Smoky noir | Baritone sax, double bass, finger snaps | 72 |
| Time-out room | Elevator bossa through one small speaker | Thin organ, a cheap rhythm box | 100 |
| Poker battle | Mambo-jazz fight theme | Bongos, timbales, brass stabs, piano montuno | 180 |
| Labor shifts | One loop per gig plus 22 captioned work effects across the board | By job | 110 to 140 |
| Kill screen | Solo piano and one sad trombone | | Free time |
| Cash out | A short big-band button | Full band | 140 |

**Adaptive layers** (in `audio/cues.json`). Zone themes cross-fade on the next bar. Heat and debt add layers on top:

- **Heat 25:** muted-trumpet stabs and a tighter hi-hat.
- **Heat 50:** the harmony slides to the parallel minor.
- **Heat 75:** a walking-bass tension figure and 6% more tempo.
- **The surround:** a brass sting on the downbeat, then the band cuts out to fluorescent hum.
- **In the red:** the enforcers' baritone-sax motif creeps into every zone theme and grows louder as one draws near.
- **Stingers:** win tiers, blackjack, jackpot, battle start, battle won, battle lost, time-out release and cash-out, each quantized to the beat.

**Runtime.** spessasynth_lib (Apache-2.0) plays the MIDI through a custom SF3 bank of 12 MB at most (MuseScore General, MIT, is the development fallback). MIDI files are type 1, at most 16 channels, with loop markers and peak polyphony within the tier caps. CI renders every cue to an Opus loop plus an AAC copy for devices where the live synth struggles. The `AudioContext` starts on the first user gesture.

**Foley (Composer).** Chips: clay clacks, stacking, cutting, a riffle in the paw. Cards: the shoe slide, a pitch across the felt, a flip, a baccarat squeeze. Roulette: the ball launch, its orbit, the rattle through the frets, the drop. Craps: dice off the back wall, the stick. Big Six: the leather clapper ticking past the pegs. Keno: the ball blower. Slots: reel spin, stop clunks, the bill acceptor's whir, the ticket printer. The cage: the bill counter and the stamp. The onsen: water, steam and a bamboo water fountain. The lounge: ice, shakers and glass clinks. Cigars: the lighter, the draw and the exhale. Plus room tone per zone, chairs, doors, an elevator chime and a wordless PA chime.

**Mix.** Buses for music, effects, voices, ambience and UI, with sliders for each and a mono option. Music ducks a little under voices and stingers. Sounds follow their source through a `PannerNode` (HRTF on desktop, equal-power on phones). Every important sound has a caption, such as "[radio chimes]" or "[enforcer approaching]".

### Generated speech and interaction sounds

Composer synthesizes original nonverbal syllables for each speaker. The authored dialogue in `data/conversations.json` and the voice profiles in `audio/dialogue.json` share speaker IDs with the cast. Each phrase uses that character’s pitch, rhythm and articulation. A common schedule times the visible text and sound, including punctuation and breath pauses.

Voices have their own volume control and gently duck the music. Skipping, changing topic or leaving stops the previous phrase immediately. The written line remains available with audio muted, blocked or still loading. Reduced motion reveals it immediately. Screen readers receive the complete line once. Use an original, illustrated cream cloud at the bottom of the screen with a speaker nameplate and live text.

Rebuild the voice banks with `python3 tools/audio/make-dialogue.py` and the casino and interaction foley with `python3 tools/audio/make-station-foley.py`. Use the Effects bus for chip placement, menu selection and physical contacts. Validate assets, cues, captions and provenance with `npm run audio:check` and audition the speakers in the development listen room.

## UI spec

- **Style: Deco lounge.** Art Deco geometry (sunbursts, stepped frames, fan motifs) in brass on burgundy and felt green, with cream type and mahogany panels. Neon is saved for alerts: the Heat eye, an enforcer's approach, a jackpot.
- **Palette** (sampled from the dealer concept sheet, plus brass for the UI): Burgundy `#8F2932`, Deep burgundy `#4D1D1E`, Felt `#496A46`, Felt lit `#7C9561`, Mahogany `#5D3024`, Cream `#F5ECDA`, Fur `#CA9762`, Charcoal `#28221A`, Brass `#C8A050`.
- **Type:** an open-license (OFL) geometric display face for headings and numbers, and Noto Sans (OFL) for body text.
- **Layout:** on phones in landscape, the CB$ balance and debt tab sit in the left gutter and the Heat eye, Nerve and menu in the right, leaving the center to the 3D view. On desktop the same panels sit in the corners. At a seat, the betting rail runs along the bottom edge.
- **Elements:**
  - **Name your capybara:** name field (16 characters), random-name button, fur shade, hat, outfit and accessory pickers, the run seed and a daily-seed toggle.
  - **CB$ balance:** a brass chip-stack counter that rolls down as readily as up.
  - **The Heat eye:** closed below 25, half open at 25, open at 50, wide at 75, red at 100. Its shape changes at each step, not only its color. Settings can show Heat as a number.
  - **The debt tab:** what you owe, the next juice and spot timers, and the ashtray of straight losses.
  - **At a table seat.** Two rectangular bars sit below the felt or terminal display, with **Leave** at the lower right on the Menu side. The table, its pieces and the dealer's hands stay the focal point. Future playable games add a net-result banner, hand history and Rules & Odds.
  - **The cage.** Review open bets, pay the ledger or close a run and see the *Capy Gazette*.
  - **The ledger:** the Big Cheese's black notebook, listing every spot, the vig and the juice.
  - **Poker battle:** both Nerve bars, the community cards, action buttons, items, *Call it* during Lefty's fights, and an optional hand-strength helper.
  - **Labor.** Open the illustrated gig selector below the left HUD. Each tile opens a control card and its own 2D shift. Completing the shift earns a rank stamp and wage.
  - **Run summary and the *Capy Gazette*:** at cash-out and on the kill screen.
  - **Settings:** tier, volumes, controls, accessibility, reality check, and About with the build stamp and a feedback link.
- **Reality check:** every 60 minutes of play (on by default, adjustable or off), a card shows time played and the session's net result, with Continue and Cash out.
- **Accessibility:** captions for every important sound; reduced motion (no flicker, light sweeps or camera sway); a four-color deck; Heat as a number; hold-to-toggle options; a left-handed layout; text at 100% to 150%; labor assists; poker battles with no timers; labels on every DOM control for screen readers.

### Table-game design language

**Physical tables and poker.** Choose a chip on the rail, then click or tap a betting spot. Repeated taps add chips. Tap a placed denomination to remove one chip of that value. Removing the last chip cancels the draft. A draft spends nothing and draws nothing. Deal, Roll, Spin or Buy in locks the wager. Leave discards only uncommitted chips. Committed rounds resume at the same seat.

Each spot must meet its own limits. Compatible positions share one draw, one reservation and one net result. The posted maximum applies across main positions. The preview includes required matching stakes and side wagers. Craps carries working contracts and lets the guest add chips before the next roll, with odds capped at the underlying stake.

**Electronic tables.** Stadium Baccarat, Stadium Roulette, Rapid Roulette and Bubble Craps retain editable numeric stakes. Reel slots and ticket games keep their existing controls. Video poker uses denomination chips.

**Hands.** Show miniature cards grouped by player, dealer, Banker or board. Highlight the active split hand. Keep hidden cards face down. Cards themselves control holds, discards and the low hand in Pai Gow. Show only the available decisions and a compact stake, gross and net receipt. Keep four-color suits, keyboard and screen-reader controls, 44 × 44 CSS pixel touch targets and Leave available.

**Cabinets.** Preload branded marquees and still screens for all eleven reel titles and three video poker titles before guests walk onto the floor. Show idle mechanical strips at rest or a representative video screen. Live play takes over when ready. The idle image never advances an RNG, changes a meter or signals a payout.

## Asset pipeline spec

- **Format and axes:** glTF 2.0 binary, meters, +Y up, assets face +Z. Characters pivot at the floor between the feet; props pivot at their contact point.
- **Naming:** `capy_<role>_lod<0-2>.glb` on the shared rig; outfits as separate skinned meshes, `outfit_<name>.glb`; props as `prop_<name>.glb`; zones as `env_<zone>.glb`; clips as `capy.<role>.<category>.<name>`.
- **Budgets:** capybaras at about 2,500, 1,200 and 400 triangles; outfits at 800 or fewer; a table with its props at 6,000; a slot machine at 2,500; each zone at 120,000; at most 250,000 visible at once on phones.
- **Color:** characters and most props take vertex colors from one shared 256² palette atlas (`art/palette.json`, seeded from the concept sheet); there are no painted body textures.
- **Textures:** lightmaps at 2048² per zone on desktop and 1024² on phones (KTX2 UASTC, RGBM); felt fiber noise at 256², tiling; the card atlas at 2048² on desktop and 1024² on phones; zone cubemaps at 256². Neon signs are tube meshes, not textures.
- **Optimization:** `gltf-transform` (weld, dedup, prune, quantize, meshopt, KTX2), then the Khronos glTF-Validator with zero errors allowed.
- **Test pages (behind flags):** `/?lookdev=<asset>` renders any asset under the game's lights; `/?listen=<cue>` auditions any music cue; `/?table=<game>` seats you straight at a game; `/?heat=<n>` and `/?owe=<CB$>` start a run already hot or in debt.
- **Provenance:** every asset carries a `<asset>.prov.yaml` sidecar (source, tool, date, license, author role). CI rejects missing sidecars and licenses outside `tools/provenance/allowlist.yaml` (for example `original`, `CC0-1.0`, and `OFL-1.1`).

## Performance budgets

| Budget | Desktop | Phone |
| --- | --- | --- |
| Frame time | 16.7 ms (60 fps) | 16.7 ms; 33.3 ms on low phones |
| Draw calls | ≤ 250 | ≤ 120 |
| Point lights per vertex | 8 | 4 |
| Visible triangles | ≤ 600,000 | ≤ 250,000 |
| Rules engines, NPC AI and Heat per frame | ≤ 1 ms | ≤ 2 ms |
| Tab memory | ≤ 1 GB | ≤ 500 MB |
| First playable download (pit, cage, lobby) | ≤ 25 MB | ≤ 25 MB |
| Each later zone pack | ≤ 10 MB | ≤ 10 MB |
| SoundFont bank | ≤ 12 MB | ≤ 12 MB |

The full-polygon resort and low-poly characters share the visible-scene budgets above. Allowances are per rendered frame across all visible zones.

| Allocation | Desktop draws | Phone draws | Desktop triangles | Phone triangles |
| --- | ---: | ---: | ---: | ---: |
| Architecture, fixtures and gaming furniture | 160 | 80 | 440,000 | 200,000 |
| Characters and effects | 90 | 40 | 160,000 | 50,000 |

See [ADR 0002](docs/decisions/0002-full-poly-floor.md) for the measured route and rendering conditions. Chips, cards, slot machines and crowd capybaras are instanced; a full table of chips is one draw call.

## Repository layout

```text
capycasino/
├── README.md               # this spec
├── AGENTS.md               # agent roles and rules (loaded by Codex every run; keep it small)
├── index.html              # page shell: canvas, HUD, noindex (Engine Engineer)
├── package.json            # pinned dependencies and the npm scripts below
├── vite.config.ts          # base path, appType mpa, build-stamp and asset-hash plugins
├── tsconfig.json           # strict TypeScript; also eslint, vitest and playwright configs
├── docs/
│   ├── knowledge-sheet.md  # research export: lighting, casino math, heat, capybaras, sources
│   ├── floor-spec.md       # the owner's Master Game & Floor Specification, corrected
│   ├── budget.md           # Codex spend per task
│   ├── decisions/          # ADRs (0001 records the copy from tuxedocafe)
│   └── tasks/              # one file per milestone task, written by the Master
├── src/                    # TypeScript engine and game (Engine Engineer)
│   ├── core/               # loop, play-time clock, event bus, seeded RNG and forks, tiers
│   ├── input/              # pointer, touch, keys, orientation guard
│   ├── camera/             # follow camera, seat cameras, security-camera view
│   ├── render/             # GouraudMaterial, light ranking, lightmaps, probes, materials, post
│   ├── anim/               # mixers, IK, springs, crowd vertex animation textures
│   ├── games/              # one rules engine per game: no three.js, no DOM
│   ├── floor/              # zones, seats, machines, NPC gamblers and staff AI
│   ├── heat/               # detector, ladder, surround, time out
│   ├── debt/               # ledger, loan shark, enforcer schedule
│   ├── battle/             # poker battle rules, enforcer AI and the 2D scene
│   ├── labor/              # job minigames on Canvas 2D
│   ├── audio/              # spessasynth integration, cue layers, effects and voices
│   ├── ui/                 # DOM HUD, rails, Rules & Odds, cage, settings
│   └── save/               # IndexedDB and fallback
├── data/                   # games.json, heat.json, debt.json, jobs.json, cast.json, economy.json, flags.json (Master)
├── art/                    # Blender sources, concepts, palette, rig, clips, bakes, sprites (Artist; Git LFS)
├── audio/                  # MIDI cues, SF3 bank sources, foley, cues.json (Composer)
│   └── dialogue.json       # speaker timbres, syllables and timing
├── public/assets/          # built, engine-ready output of the pipelines (Git LFS)
├── tools/
│   ├── engine/             # Vite plugins, economy simulation
│   ├── math/               # house-edge enumeration and Monte Carlo runners
│   ├── art/                # asset build (npm run assets)
│   ├── audio/              # audio checks and renders (npm run audio:check)
│   └── provenance/         # sidecar checker and license allowlist
├── tests/                  # unit/, math/, sim/ and e2e/ (Playwright, local and live)
├── .nvmrc                  # Node LTS version, shared by local machines and CI
└── .github/                # workflows, site-assembly and template scripts, PR and playtest templates
```

## Getting started

These commands exist from milestone M0. Install Git LFS first: `art/` and `public/assets/` live in it, and every LFS download counts against the owner's monthly LFS bandwidth, so clone without LFS content and fetch only the paths you work on.

```bash
GIT_LFS_SKIP_SMUDGE=1 git clone https://github.com/creditunionfruitfly/capycasino.git && cd capycasino
git config lfs.fetchinclude "public/assets/**"   # artists add the art/ paths they edit
git lfs pull
npm ci
npm run dev           # Vite dev server at http://localhost:5173/capycasino/
npm run build         # production bundle
npm run preview       # serve the build at http://localhost:4173/capycasino/, as Pages does
npm run check         # typecheck, lint, unit, simulation and math tests, asset and provenance checks
npm run math          # house-edge tests alone (MATH_ROUNDS, default 1,000,000 per game)
npm run math:nightly  # the nightly run: 20,000,000 rounds per game
npm run test:e2e      # Playwright smoke test with screenshots
npm run test:live     # the same smoke test against the live Pages build
npm run assets        # art/ -> public/assets/ (needs Blender, KTX-Software)
npm run audio:check   # validate MIDI cues, the SoundFont and generated speech and interaction foley
npm run sim:economy   # replay runs against data/*.json: loans, labor, time outs, comps
```

Agents may set `MATH_ROUNDS=100000` locally to keep `npm run check` quick; CI never lowers it.

## Playtest builds and CI/CD

From M0 to launch, <https://creditunionfruitfly.github.io/capycasino/> always serves a playable build of `main`, so playtesting never pauses. Each finished milestone stays frozen beside it.

| Path | Serves | Updated by |
| --- | --- | --- |
| `/capycasino/` | The latest `main` | Every merge (`pages.yml`) |
| `/capycasino/m<n>/` | That milestone's exit build, frozen | Its newest `v0.<n>.x` tag (`release.yml`) |
| `/capycasino/builds.json` | Every live build with its version, commit and date | Every deploy |

The workflows come from the tuxedocafe baseline with `tuxedocafe` replaced by `capycasino`; only `math.yml` is new. Actions are pinned to commit SHAs, and Dependabot updates them.

**Pipeline**

1. **Pull request** (`ci.yml`): `npm run check` (including 1 million rounds of math per game) and `npm run audio:check`, then a production build under a decoy base, `/capycasino/base-check/`, the Git LFS pointer guard and the Playwright smoke test against `npm run preview`. The decoy catches a hard-coded `/` or `/capycasino/` before it can break a snapshot. Merging requires this check.
2. **Merge to `main`** (`pages.yml`): the same checks and smoke test under `/capycasino/`, then the milestone snapshots are added, `actions/deploy-pages` deploys, and `npm run test:live` runs on the live URL. The live test first waits, for up to 5 minutes, until `version.json` reports the new commit, because the CDN can lag.
3. **Milestone exit:** the Master tags `v0.<n>.0`. `release.yml` (with `contents: write` and `actions: write`) sets `VITE_BASE=/capycasino/m<n>/` and `VITE_CHANNEL=m<n>` for the whole job, builds and smoke-tests that commit, and attaches `site-m<n>.zip` to the GitHub Release. It then runs `gh workflow run pages.yml --ref main`, since a dispatch is one of the few runs `GITHUB_TOKEN` can start. A fix to a snapshot ships as `v0.<n>.1`. The next milestone starts once the snapshot is live.
4. **Nightly math** (`math.yml`, below): 20 million rounds per game and 5,000 economy runs. A failure opens an issue; it never blocks the playtest build, but the Master turns it into a task before the next milestone tag.
5. **Rollback:** start `pages.yml` with `ref` set to the last good commit, from the Actions tab or with `gh workflow run pages.yml --ref main -f ref=<sha>`, then fix forward. A failed live smoke test counts as a red `main`.

`.github/scripts/assemble-site.mjs` copies `dist/` into `_site/`, unzips the newest snapshot of each milestone into `_site/m<n>/` with `gh release download`, and writes `builds.json`. If any snapshot fails to download, the deploy fails rather than ship without it.

**Rules that keep every build playable**

- **Flags, not long-lived branches.** Unfinished features merge behind a flag in `data/flags.json`, off by default. `?flags=craps,battle` turns flags on for playtesters, and Settings → About lists them. Missing art uses placeholders and missing sounds play as silence. A milestone removes its flags when it exits.
- **Base path.** `vite.config.ts` reads `base` from `VITE_BASE` (default `/capycasino/`), so dev, preview and Pages all serve under the same path and path bugs show up locally. Builds and tests set `VITE_BASE` for the whole job, because `vite preview` reads it too. Every runtime URL comes from `import.meta.env.BASE_URL`: loaders, the KTX2 transcoder, audio worklets, the SoundFont, sounds and `version.json`. A hard-coded leading `/` fails review.
- **No client-side routes.** Pages has no rewrites, so a deep path would 404. State lives in query parameters (`?seed=`, `?table=`, `?lookdev=`, `?listen=`, `?tier=`, `?flags=`). `vite.config.ts` sets `appType: 'mpa'`, so dev and preview also 404 on unknown paths instead of quietly serving `index.html`.
- **Storage by channel.** Every Pages site on the account shares the origin `https://creditunionfruitfly.github.io`, including Tuxedo Cafe and every snapshot. Saves therefore live in IndexedDB `capycasino-<channel>` and under localStorage keys `capycasino:<channel>:…`, where the channel is `main`, `m<n>` or `dev`. Saves carry a `schemaVersion` with forward migrations, tested against a saved fixture from each milestone. A save that can't be read is kept as a backup and replaced with a fresh one, with a notice, never a crash.
- **Cache safety.** Pages sets its own cache headers. Vite fingerprints the code it bundles, but files in `public/` keep their names, so the build bakes a content hash for every file in `public/assets/` into the bundle and loaders request `<file>?v=<hash>`. On `vite:preloadError` or a failed asset load, the game saves and reloads, at most once per build. It also fetches `version.json` with `cache: 'no-store'` every 5 minutes and offers a reload when a newer build is live.
- **Build stamp and feedback.** Each build writes `version.json`: `git describe --tags --always`, the commit from `git rev-parse HEAD`, channel, build time and flags. Settings → About shows it. "Send feedback" opens the `playtest` issue form prefilled with build, channel, tier, browser, device and the run seed. Playtesters need a GitHub account, plus repository access while the repository is private.
- **Public by default.** A Pages site is public even when its repository is private, and Pages on a private repository needs a paid GitHub plan. Until launch, `index.html` carries `<meta name="robots" content="noindex">`. The client holds no secrets, tokens or debug keys, and only assets whose licenses allow public distribution ship.
- **Git LFS bandwidth.** Every LFS download counts against the owner's LFS bandwidth (10 GiB a month on GitHub Free), Actions included. CI checkouts skip LFS and pull only `public/assets/**`, cached by `actions/cache` and keyed on the LFS object list; `art/` never downloads in CI, and `math.yml` needs no LFS at all. Local and Codex clones skip LFS too. The build fails if any file in `dist/` is still an LFS pointer.
- **Smoke tests without a GPU.** GitHub's runners have no GPU, so Playwright launches Chromium with `--enable-unsafe-swiftshader` and `--use-angle=swiftshader`. The test boots the floor, fails on any console error, sits at a blackjack seat, deals one hand and saves screenshots. Those flags live only in the Playwright config.
- **Limits.** Pages caps a site at 1 GB and a deploy at 10 minutes, with a soft 100 GB of bandwidth a month. `main` plus every snapshot is budgeted at 500 MB. Pages hosts the free playtest builds only: GitHub's terms rule out running an online business on it, so the commercial release moves to its own host.

**Owner setup (once):** create `creditunionfruitfly/capycasino`; in Settings → Pages → Build and deployment, set Source to **GitHub Actions**; restrict the `github-pages` environment to `main`; protect `main` by requiring the `ci` check and up-to-date branches; and give Codex (and any other agent) access to the new repository. Don't require GitHub reviews: every agent pushes as the same account, which can't approve its own pull requests, so role sign-offs go in the pull request template instead.

**Reference `math.yml`**

```yaml
# .github/workflows/math.yml: the nightly house-edge and economy run.
# Actions are pinned to commit SHAs; Dependabot (.github/dependabot.yml) updates them.
name: math

on:
  schedule:
    - cron: '17 9 * * *' # daily at 09:17 UTC; off the hour, since scheduled runs can be delayed at the top of each hour
  workflow_dispatch:

permissions:
  contents: read
  issues: write

concurrency:
  group: math
  cancel-in-progress: true

jobs:
  math:
    runs-on: ubuntu-latest
    timeout-minutes: 90
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - run: npm run math:nightly
      - run: npm run sim:economy -- --runs 5000
      - name: Open an issue when the math is off
        if: failure()
        env:
          GH_TOKEN: ${{ github.token }}
          RUN_URL: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
        run: |
          gh issue create \
            --title "math: nightly run failed on $(date -u +%F)" \
            --body "The nightly math run failed. Log: $RUN_URL"
```

## Milestones and Codex budget

See the [Week B handoff](docs/week-b.md) for the pre-reserve completion
audit, branch register and open acceptance work.

The build spends two banked weekly Codex allowances (A and B), each split by milestone with a 20% reserve. Check `/status` daily. Every milestone exits on the live Pages build: its criteria are checked there, then the Master tags `v0.<n>.0`, which freezes it at `/capycasino/m<n>/` as the baseline the next milestone starts from.

| Milestone | Week | Share of week | Exit criteria |
| --- | --- | --- | --- |
| M0 Bootstrap | A | 5% | Repo seeded from the tuxedocafe baseline and renamed; CI/CD and `math.yml` live; the light-test room (a felt table, a brass rail, a neon sign, 12 point lights and a walking capsule) runs at 60 fps on desktop and phone with `GouraudMaterial`, live on Pages with `/m0/` frozen |
| M1 Opening night | A | 25% | Name entry and run seeds; the main pit, cage and lobby blocked out; third-person walk and seat transitions; blackjack and single-zero roulette on tested rules engines with Rules & Odds cards; CB$, cash-out and saves; placeholder capybaras on the shared rig |
| M2 Slot floor | A | 25% | Video slots, steppers, *Lily Pad Link*, *Yuzu Collector* and Jacks or Better; NPC gamblers playing real sessions; Heat with every blackjack and slot signal; the surround and the time-out room |
| M3 The Big Cheese | A | 25% | The booth, spots, vig and juice; enforcers on schedule; the 2D poker battle with tells, items and Lefty's palm; the kill screen; character dialogue |
| Reserve | A | 20% | Fixes and spill-over |
| M4 Shift work | B | 15% | Eight modal arcade gigs with two-minute shifts, ranks, wages and assists |
| M5 Full pit | B | 25% | Craps and crapless craps; baccarat and EZ Baccarat with the edge-sort deck; Spanish 21 and Free Bet; the carnival games; both Pai Gows; Casino War; double-zero and la partage roulette; the VIP lounge; every edge green nightly |
| M6 Wheels and windows | B | 20% | Big Six, Sic Bo, keno, the sportsbook and racebook with swim racing, the poker room and comps |
| M7 Last call | B | 20% | Every tier meets its budgets; accessibility settings; the final mix; ratings paperwork; release candidate |
| Reserve | B | 20% | Fixes and spill-over |

Modeling, animation and composing happen in Blender and a DAW. Codex builds and wires the pipelines that import and validate that work.

## Working with agents

[AGENTS.md](AGENTS.md) defines the four roles (**Master**, **Engine Engineer**, **Artist** and **Composer**, the same as Tuxedo Cafe), the task flow, the token-budget rules and the M0 bootstrap. Codex joins every `AGENTS.md` from the repo root down to the working folder and stops at 32 KiB, so the root file stays small and the details live here and in `docs/`.

## References

- Research knowledge sheet (private Claude doc; export it to `docs/knowledge-sheet.md`): <https://claude.ai/artifact/QFchdXiE9sAGLYWg7NuKZj>
- The owner's *Master Game & Floor Specification* (commit it as `docs/floor-spec.md`) and the dealer concept sheet (`art/concepts/`)
- Rendering: [Gouraud shading](https://en.wikipedia.org/wiki/Gouraud_shading); [three.js MeshLambertMaterial](https://threejs.org/docs/pages/MeshLambertMaterial.html); [three.js WebGPURenderer manual](https://threejs.org/manual/en/webgpurenderer); [Neon sign](https://en.wikipedia.org/wiki/Neon_sign)
- Casino math: Wizard of Odds [house edge table](https://wizardofodds.com/gambling/house-edge/), [blackjack](https://wizardofodds.com/games/blackjack/), [baccarat](https://wizardofodds.com/games/baccarat/), [roulette](https://wizardofodds.com/games/roulette/), [Mississippi Stud](https://wizardofodds.com/games/mississippi-stud/), [Face Up Pai Gow Poker](https://wizardofodds.com/games/face-up-pai-gow-poker/), [Sic Bo](https://wizardofodds.com/games/sic-bo/), [Big Six](https://wizardofodds.com/games/big-six/); Las Vegas Advisor on [crapless craps](https://www.lasvegasadvisor.com/question/crapless-craps/)
- Dealers and heat: [Ohio Adm. Code 3772-11-05, hand clearing](https://codes.ohio.gov/ohio-administrative-code/rule-3772-11-05); [Casino.org on spotting counters](https://www.casino.org/blog/how-do-casinos-spot-and-catch-card-counters/); [Card counting](https://en.wikipedia.org/wiki/Card_counting); [CDC Gaming on persistence and slot vultures](https://cdcgaming.com/commentary/frank-floor-talk-persistence-and-slot-vultures/); [Vital Vegas on vultures](https://www.casino.org/vitalvegas/?p=41698); [Loan shark](https://en.wikipedia.org/wiki/Loan_shark)
- Capybaras: [Capybara](https://en.wikipedia.org/wiki/Capybara); [Izu Shaboten Zoo](https://en.wikipedia.org/wiki/Izu_Shaboten_Zoo); [Yuzu bath](https://en.wikipedia.org/wiki/Yuzu_bath); [Spoon & Tamago on the capybara bath](https://spoon-tamago.com/capybara-hot-bath-40-year-anniversary/)
- Sound: [slot machines and the key of C](https://kiwix.lema.org/skeptics.stackexchange.com_en_all_2023-11/questions/6041/do-slot-machines-play-in-the-key-of-c); [University of Waterloo on winning sounds](https://uwaterloo.ca/news/what-does-winning-sound-you); [Exotica](https://en.wikipedia.org/wiki/Exotica); [spessasynth_core](https://cdn.jsdelivr.net/npm/spessasynth_core@4.3.5/README.md); [MuseScore General SoundFont](https://musescore.org/en/handbook/soundfonts); [WebKit bug 238546: WebM Opus in Safari](https://bugs.webkit.org/show_bug.cgi?id=238546)
- Ratings and law: [ESRB ratings guide](https://www.esrb.org/ratings-guide/); [Game Developer on Balatro's PEGI rating](https://www.gamedeveloper.com/business/balatro-s-contentious-pegi-18-rating-has-been-amended-thanks-to-mitigating-fantastical-elements-); [PC Gamer on the same](https://pcgamer.com/games/card-games/balatro-finally-escapes-its-silly-18-age-rating-pegi-promises-a-more-granular-set-of-classification-criteria-for-gambling-themed-games-in-the-future); [Google Play real-money gambling policy](https://support.google.com/googleplay/android-developer/answer/9877032); [Kater v. Churchill Downs (Justia)](https://law.justia.com/cases/federal/appellate-courts/ca9/16-35010/16-35010-2018-03-28.html)
- Platform and pipeline: [WebKit bug 257695: orientation lock](https://bugs.webkit.org/show_bug.cgi?id=257695); [Codex pricing and usage](https://learn.chatgpt.com/docs/pricing.md); [Codex AGENTS.md guide](https://learn.chatgpt.com/docs/agent-configuration/agents-md.md); GitHub Pages [limits and terms](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) and [public-site warning](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site); [GITHUB_TOKEN and dispatch](https://docs.github.com/en/actions/concepts/security/github_token); [Git LFS billing](https://docs.github.com/billing/managing-billing-for-git-large-file-storage/about-billing-for-git-large-file-storage); [Vite static deploy](https://vite.dev/guide/static-deploy)

## Legal

**Simulated gambling only.** Capy Casino is a game. No real money is wagered or won. CB$ has no cash value: it is never sold for real money, granted for watching ads, cashed out, traded, gifted, or moved between players or saves, and a store price buys the game, never chips. The game shows no gambling ads and links to no real casino or sportsbook. In *Kater v. Churchill Downs* (9th Cir. 2018), virtual chips that could be bought and moved between players were held to be a "thing of value" under Washington gambling law; these rules keep CB$ well away from that line.

**Ratings.** Expect ESRB Teen, with Simulated Gambling and Use of Tobacco, and possibly Mild Fantasy Violence and Use of Alcohol (name the lounge drinks as spritzers to avoid the last). Plan for PEGI 18 in Europe, which PEGI keeps for games that simulate casino gambling; check PEGI's current criteria before submitting.

**Game names.** Several carnival games on the floor spec (for example Three Card Poker, Ultimate Texas Hold'em, Let It Ride, Mississippi Stud, Spanish 21, Free Bet Blackjack and EZ Baccarat) are trademarked names held by casino-game companies, and some of their rules may still be patented. The game uses its own working display names, and the owner should check names and rules with counsel before commercial release. This README is not legal advice.

**Originality.** Capy Casino, its characters, art, music and writing are original. No real casinos, resorts, zoos, brands or people are depicted; the onsen and the yuzu bath are a tribute to a real capybara tradition, not a depiction of any real place. House-edge figures come from the published sources above. Composer generates the character voices and interaction sounds from original models.

**Tone.** Enforcers loom and the kill screen is a newspaper joke; no weapons, injuries or bodies are shown. Characters use synthesized syllables and readable text, with no ethnic accents or stereotypes.

If gambling stops being fun for you or someone you know, a local problem-gambling helpline can help.

Licenses: code TBD, assets TBD.
