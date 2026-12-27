# Capy Casino — Master Game & Floor Specification

The floor directory lists each title, table program and tournament in the resort. Search by title, family or room. Choose a game to see its route, walking distance and minimum or entry price before committing to a walk. [Floor program catalog](../data/floor-programs.json) · [Calculated returns and strategy assumptions](../data/floor-returns.json)

All stakes and settlements use saved play money. The tables below describe the resort's inventory and reference odds. Each seat's Rules & Odds card gives the actual pays, rounding and measured or enumerated return for the posted program.

## Seating on the resort floor

| Station on the current floor | Player position and view |
| --- | --- |
| Blackjack and its variants, baccarat, roulette, carnival card games, Sic Bo, and Poker Room tables | Take an actual player chair. Look across the felt from that place at the rail. The same arrangement applies to the VIP tables. |
| Steppers, video slots, progressives, video poker and electronic table terminals | Take the stool at the selected cabinet, including cabinets on the far side of a bank and the high-denomination machine in the salon. Face its reels or display straight on. |
| Physical craps rail and Big Six money wheel | Players stand at these games. Reserve seated interaction for separately modeled electronic versions with stools. |
| Keno Lounge and Sportsbook and Racebook | Choose a place on the dedicated gaming booth and face that room's board. Shared broadcasts elsewhere on the floor are scenery. |
| Cashier and service windows, bar stools, security bench and the loan shark's booth | These serve other resort activities and offer no gaming seat. |

Hover feedback belongs to the selected station. Selecting it starts an approach to the chair or stool, followed by the capy's sit animation and a first-person view. **Leave**, at the lower right beneath **Menu**, returns the player to the aisle. Use Floor directory to find a program. Leave a committed wager at its station and return to finish the hand. Timed tickets settle against the active-play clock while the guest is elsewhere on the floor.

### Working stations and hot springs

Keep every player seat available. Dealers stand on the working side of the felt. Poker dealers work from the end of the table, leaving both rows of chairs accessible. The Big Six presenter and the four-person craps crew serve standing guests. Staff at the Keno and Book counters face the guest area. The cashier, Ledger office, security, Citrus Bar and VIP cage have their own staff marks.

The public cashier and VIP cashier face east into separate open bays. Keep the 5.19 m lobby opening and the 5.44 m VIP rope entry clear. The private spring occupies a separate north deck. The blackjack and slot approaches have 3.53 m between them. The station names in saves stay fixed even when the furniture moves. See the [concourse views and clearance measurements](../art/review/concourse/README.md).

Both windows can close a settled play-money run. The Directory routes a guest to the nearer window. Any outstanding decision or ticket links back to the station that owns it. The window never draws a new outcome.

The Big Cheese walks from his original lamp-lit Citrus Bar booth to his VIP booth through the public portals. The VIP cigar tables provide rests for the whales’ cigars. In the two public springs and the private VIP spring, selecting the water settles the player into the basin and frames the nose-up pose from the deck. Leave restores the walking camera at that spring’s exit.

### What appears at a table seat

The upper bar shows the public cards, results or ticket that the guest can see. The lower bar shows legal actions, chip controls, and stake, gross return and net result. A saved decision returns with the same committed cards when the guest revisits. The dealer keeps hidden cards face down until their reveal.

| Station | Upper readout | Guest controls |
| --- | --- | --- |
| Blackjack and carnival tables | Player hands, dealer upcard, exposed totals and side wagers | Choose a legal play for the posted rule and hand |
| Baccarat and its linked terminal | Player and Banker and their shared draw number | Wager before the draw closes |
| Poker Room | Guest's cards, public board, pots, stacks and fees | Buy in, bet, draw, fold, or order complimentary citrus tea |
| Roulette, Big Six, craps and Sic Bo | Drawn pocket, segment or visible dice and point | Choose a wager and spin or roll |
| Reels and draw poker | Active title, payline or five-card hand, meter and awards | Pull the mechanical lever or spin, or choose holds and draw |
| Keno and the book | Marked ticket, current broadcast, posted prices and closing time | Choose numbers or a market and buy a ticket |

Cabinets retain their bezels and boards retain the public event when a guest leaves. Opening Rules & Odds displays the full paytable. [Table-game design language](../README.md#table-game-design-language)

---

## Former shift locations

Reserve the cage-to-pit route, main pit, slot floor, front drive, Yuzu Onsen Spa, back of house, hotel tower, and the staff corridor with Ms. Ledger’s office and service doors for future resort interactions. Labor opens from the HUD. Its eight illustrated workplaces appear inside the arcade modals. [Labor design](../README.md#labor-spec)

## 1. Main Table Games (Pit Floor)
Operated by live dealers in burgundy vests across the central gaming pit.

| Game | Variants | Table Minimums | House Edge (Approx.) | Capy Casino Details |
| :--- | :--- | :--- | :--- | :--- |
| **Blackjack** | 6-Deck Shoe (3:2), Single-Deck Pitch, Spanish 21, Free Bet | $5 – $100 | 0.40% – 1.05% | Includes optional *Yuzu Pair* side bet. |
| **Baccarat** | Punto Banco (Mini/Midi), EZ Baccarat (No Commission) | $10 – $200 | 1.06% (Banker)<br>1.24% (Player) | Bamboo-styled roadmap scoreboards. |
| **Roulette** | European (Single-Zero), American (Double-Zero), Rapid Auto | $5 – $50 | 2.70% (Euro)<br>5.26% (Amer) | Mahogany wheels with golden capybara turret. |
| **Craps** | Standard Craps, Crapless Craps, Bubble Craps | $5 – $25 | 1.36% – 1.41% *(standard craps)*<br>5.38% *(crapless pass line)* | Translucent amber dice with capybara ace stamp. |
| **Three Card Poker** | Ante/Play, Pair Plus, 6-Card Bonus | $5 – $25 | 3.37% (Ante/Play) | Fast-paced casual pit staple. |
| **Ultimate Texas Hold'em** | Heads-Up vs. Dealer + Trips Bonus | $5 – $25 | 2.19% (of the ante) | High-engagement house-banked poker. |
| **Pai Gow Poker** | Face-Up Pai Gow Poker | $10 – $50 | 1.46% (standard), 1.81% (face-up) | High-push, relaxed-pace gameplay. |
| **Mississippi Stud / Let It Ride** | Standard Paytables + Progressive | $5 – $25 | 3.51% – 4.91% | Social community-card stud tables. |

---

## 2. Slots & Electronic Gaming Machines (EGMs)
Accounting for ~70% of total floor footprint, categorized by denomination and volatility.

| Machine Category | Denomination / Min Bet | House Edge (Hold %) | Floor Features & Themes |
| :--- | :--- | :--- | :--- |
| **Classic 3-Reel Steppers** | $1.00 – $25.00 | 3.00% – 5.00% | Physical spinning reels; *Golden Yuzu 7s* and classic bars. |
| **Modern Video Slots** | $0.01 – $1.00 ($0.50 min bet) | 6.00% – 10.00% | 5/6-reel cabinets: *Hot Springs Jackpot*, *Hydrochoerus Gold*. |
| **Linked Progressives** | $0.01 – $5.00 | 7.00% – 11.00% | Shared overhead meter (*Grand Capybara Mega-Jackpot*). |
| **Video Poker** | $0.25 – $5.00 | 0.46% – 2.00% | *Jacks or Better* (9/6), *Deuces Wild*, *Bonus Poker*. |
| **Electronic Table Games (ETGs)** | $1.00 – $5.00 | 1.06% – 5.26% | Stadium terminals linked to live dealer roulette/baccarat. |

---

## 3. Dedicated Poker Room
Player-vs-player room operating on standard pot rake or time collections rather than house edge.

* **Cash Games:**
  * **No-Limit Texas Hold'em:** $1/$2, $2/$5, $5/$10 blinds (10% rake capped at $5).
  * **Pot-Limit Omaha (PLO / PLO8):** $1/$2, $2/$5 blinds (10% rake capped at $5).
  * **Mixed Games (H.O.R.S.E. / 8-Game):** $4/$8 to $20/$40 limit ($6/half-hour time drop).
* **Tournaments:**
  * Daily Noon & Evening Turbos ($60 – $120 buy-in).
  * Weekly Deepstack Freezeout ($250 buy-in).
  * Monthly *Capybara Classic* Main Event ($600 buy-in).
  * The resort calendar follows active play. Daily events start at noon and 18:00, the weekly event on day seven at noon and the monthly event on day thirty at 18:00. Starting a future advertised event reserves its number immediately. Sit-and-gos start on demand.
* **Promotions:** Bad Beat Jackpot, Hourly High-Hand bonuses, complimentary citrus tea service.

---

## 4. High-Limit Salon (*The Hot Spring VIP Lounge*)
Private velvet-rope gaming salon featuring elevated limits, favorable player rules, and dedicated hosts.

| Game | Table Minimums | Table Maximums | House Edge (Approx.) | Salon Rules & Perks |
| :--- | :--- | :--- | :--- | :--- |
| **Midi-Baccarat** | $100 | $25,000 | 1.06% (Banker) | Card squeezing/peeling allowed; *Salon Privé* option. |
| **High-Limit Blackjack** | $100 | $10,000 | 0.28% – 0.40% | 2-Deck & 6-Deck; Dealer stands on Soft 17 (S17); Surrender allowed. |
| **Single-Zero Roulette** | $25 (Inside) | $5,000 | 1.35% – 2.70% | *La Partage* rule active on even-money bets. |
| **High-Denom Slots** | $5.00 | $100.00 / spin | 2.50% – 4.50% | Private cashier cage and lounge seating. |

---

## 5. Specialty, Keno & Sportsbook
Supporting resort amenities to round out the full casino ecosystem.

| Offering | Minimum Bet | House Edge (Hold %) | Overview |
| :--- | :--- | :--- | :--- |
| **Capy Sportsbook & Racebook** | $5 (Kiosk)<br>$10 (Window) | 4.50% – 5.00% *(Standard -110)* | Wall-to-wall LED odds boards, live in-play wagering, and simulcast racing. |
| **Keno Lounge** | $1.00 | 25.00% – 29.00% | Continuous 20-number draws broadcast floor-wide and in dining venues. |
| **Big Six Money Wheel** | $1.00 | 11.11% – 24.07% | High-visibility entrance centerpiece; top payout 40:1 on *Capybara Crown*. |
| **Sic Bo** | $5.00 | 2.78% *(Big/Small)* | Three-dice illuminated table adjacent to the Baccarat pit. |
