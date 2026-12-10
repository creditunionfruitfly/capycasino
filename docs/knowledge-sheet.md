# Capy Casino: Low-Poly Lighting, Casino Math and Capybara Culture

Dec 10, 2026 · @m

Capy Casino is a third-person, low-poly casino roguelike. You name a capybara, start with CB$100,000, and work a luxury resort floor while pit bosses watch for advantage play and loan sharks circle anyone who borrows. This sheet holds the research behind the game's README and AGENTS.md.

## At a glance

![Capy Casino run loop: the floor hub, three side loops, two endings](images/run-loop.png)

The casino floor is the hub. Heat sends you to time out and back, labor and the loan shark refill a thin bankroll, and debt brings enforcers; a third straight loss to them ends the run.

| Topic | Decision |
| --- | --- |
| The player | A capybara you name, one life per run |
| Starting balance | 100,000 CB$ (CapyBara Bucks), never sold for real money |
| Camera | Third person on the floor; first person at tables and slot machines |
| Look | Low-poly capybaras in a fully modeled luxury resort casino, lit per vertex by point lights over baked shadows |
| Sound | Ritzy, upbeat casino jazz and lounge with tropical bossa, plus capybara voices |
| Engine and roles | Lifted from Tuxedo Cafe: three.js, Vite and TypeScript; Master, Engine Engineer, Artist and Composer |
| Playtest build | `creditunionfruitfly.github.io/capycasino/`, redeployed on every merge to main |

## Art direction

The dealer concept sheet sets the look: upright capybaras built from visible flat facets, in crisp uniforms, inside a fully modeled resort casino. The characters stay low-poly; the casino earns its luxury from real geometry, warm point lights and a few rich materials rather than dense textures.

![Dealer concept sheet: a low-poly capybara dealer in a striped visor and burgundy vest at a green-felt blackjack table, shown in a hero pose, from the back, as a front bust and holding a cigar](../art/concepts/capy-dealer-concept.jpg)

**What the concept sheet fixes**

- **Body:** a barrel torso, short legs, a big blunt head with small round ears, beady eyes and thin whisker lines. Fur reads as three or four brown facet tones, never as strands.
- **Dealer uniform:** a red-and-white striped visor, a burgundy vest with gold buttons and a *Capy Casino* badge, a white shirt with black sleeve garters, a black bow tie and charcoal trousers.
- **Props:** a green-felt blackjack table with a mahogany rail, chip tray, dealing shoe, cards and chips in red, green, blue, yellow and black.
- **Sheet layout:** a three-quarter hero pose, a back view, a front bust, and a bust holding a thin cigar. Every main character gets the same four views.

**Palette, sampled from the concept sheet** (median-cut colors; treat as starting values)

| Use | Hex |
| --- | --- |
| Fur, lit facet | `#CA9762` |
| Fur, mid facet | `#915E42` |
| Burgundy vest | `#8F2932` |
| Vest in shadow | `#4D1D1E` |
| Shirt and visor stripe | `#F5ECDA` |
| Felt, lit | `#7C9561` |
| Felt, shade | `#496A46` |
| Mahogany rail | `#5D3024` |
| Trousers and bow tie | `#28221A` |

**The resort floor.** Zones follow the floor specification, plus the capybara amenities and the back-of-house rooms the systems need.

| Zone | What is there | Light and mood |
| --- | --- | --- |
| Main pit | Blackjack, baccarat, roulette, craps and carnival games, dealers in burgundy vests | Warm pools over each table, darker aisles |
| Slot floor (about 70% of the footprint) | Steppers, video slots, linked progressives, video poker | Machine glow, a neon *Grand Capybara Mega-Jackpot* meter overhead |
| Poker room | Cash games and tournaments, citrus tea service | Even, brighter light for reading cards |
| The Hot Spring VIP Lounge | High-limit salon behind a velvet rope, cigar-smoking whales | Low amber light, brass, steam from a private onsen pool |
| Sportsbook and racebook | LED odds walls, capybara swim racing on simulcast | Cool screen light |
| Keno lounge, Big Six and Sic Bo | The money wheel at the entrance, keno boards everywhere | Bulb chasers, gas-neon signs |
| Yuzu Onsen Spa and lily-pond bar | Hot spring pools with floating yuzu, a grass-and-watermelon buffet | Steam, lanterns, the calmest light in the building |
| Cashier cage | Chips for CB$, loan repayments | Bright, behind bars |
| Security and the time-out room | The eye in the sky, the bench where caught players wait | Fluorescent, deliberately unglamorous |
| The loan shark's booth | A fixed corner booth in the lounge bar | Smoky, one hanging lamp |

## Lighting and shading

Light the casino the way PS2-era games did: compute lighting per vertex from the few point lights nearest each object, and multiply it over baked light that already holds the shadows. It is cheap on phones, and it gives low-poly models a soft, faceted glow.

**Why it has to be a custom shader.** Gouraud shading computes lighting at each vertex and interpolates the color across the triangle; per-pixel (Phong) shading costs more. Henri Gouraud published it in 1971 ([Wikipedia](https://en.wikipedia.org/wiki/Gouraud_shading)). three.js no longer offers it out of the box: its docs say `MeshLambertMaterial` "uses per-fragment shading" ([three.js](https://threejs.org/docs/pages/MeshLambertMaterial.html)). So the engine ships its own `GouraudMaterial`, with the lighting loop in the vertex shader and three.js's skinning chunks for the capybaras.

**The lighting model, in four layers**

1. **Baked light holds the shadows.** Blender bakes every fixture in the building. Large surfaces (floor, walls, table felts) get a lightmap on their second UV set; small props get baked vertex colors, which suit low-poly geometry and need no extra texture.
2. **Per-vertex point lights for anything that moves.** Each frame the CPU ranks the lights near each character or moving prop by intensity over distance squared and uploads the top four (phones) or eight (desktops) as uniform arrays.
3. **Probes tie movers to the baked room.** A grid of baked light probes supplies each mover's ambient term, so a capybara walking from a neon aisle into the onsen picks up the right color.
4. **Contact shadows under every character.** Soft decals driven by the feet bones; desktops can add one shadow-mapped key light over the table the player sits at.

**Flat facets, still lit.** Characters use flat (per-face) normals to match the concept sheet's facets. With Gouraud lighting on flat normals, each facet still shifts gently with point-light falloff, so the faces read as cut gems rather than paper.

**Keep highlights out of the vertex loop.** Gouraud smears specular highlights across neighboring triangles on low-poly meshes and can show Mach bands ([Wikipedia](https://en.wikipedia.org/wiki/Gouraud_shading)). So the vertex loop does diffuse only; shine comes from the per-pixel material terms in the next section.

**Atmosphere.** A warm distance haze, slow-turning ceiling fans that flicker the light under them, light chasers on signs, and scripted jackpot moments that sweep colored light across the slot floor. Big wins flash; time-outs drop the room to fluorescent white.

## Materials

A handful of materials carry the luxury. Each adds one cheap per-pixel term on top of the per-vertex light, so the room shines without per-pixel lighting everywhere.

| Material | What it should look like | How the shader fakes it | Phone fallback |
| --- | --- | --- | --- |
| Table felt | Soft green nap, brighter at grazing angles, printed betting layout | A rim-weighted sheen term (stronger where the view skims the surface), tiling fiber noise, the layout as a decal, baked darkening under chip stacks | Sheen kept, noise at half resolution |
| Brass, gold, chrome | Rails, chip trays, the roulette turret, slot trim | Reflection of a baked cubemap per zone, weighted by Fresnel; brushed brass adds a stretched streak texture | Smaller cubemaps |
| Gas neon | Glowing tubes on walls and signs | A tube mesh with a white-hot core fading to the gas color at its edges, plus bloom | A camera-facing glow card instead of bloom |
| Glass and crystal | Slot glass, chandelier drops, translucent amber dice | Back faces drawn first, tinted, then front faces with reflection; additive sparkle on crystals | No sparkle |
| Marble | The lobby and the VIP lounge floor | Baked light plus a faint cubemap reflection | Reflection off |
| Casino carpet | A busy original pattern of yuzu, lily pads and capybara silhouettes | Tiling texture under the lightmap, no shine | Same |
| Chips and cards | Clay chips with edge inserts and a capybara inlay; cards from one atlas | Instanced stacks, one atlas for every face and back | Same |
| Water and steam | Onsen pools with floating yuzu | Vertex waves, cubemap reflection, steam billboards | Fewer steam cards |

**Gas neon, as the signs really work.** Pure neon gives "a distinct reddish-orange glow". Other colors come from argon-mercury mixtures whose ultraviolet light a phosphor coating inside the tube turns into its own color, and nearly 100 phosphor colors exist ([Wikipedia](https://en.wikipedia.org/wiki/Neon_sign)). Signs are bent glass tubing, evacuated, filled with gas, fitted with an electrode at each end and sealed (same source). So model the electrode caps and the wall standoffs, give each sign a real gas or phosphor color, and add power-on stutter and slight flicker. Reduced motion turns the flicker off, and no effect ever flashes the whole screen.

**Smoke.** Cigar smoke is soft flipbook billboards that rise and curl, with an occasional smoke ring. Haze slowly gathers in the VIP lounge and the loan shark's booth.

**A detail the heat system can use.** One deck in the VIP salon has a slightly asymmetric back pattern. Players who notice can edge-sort, which is real advantage play, and the pit treats it as such.

## Characters and animation

Every capybara shares one upright rig, built on real anatomy: four toes on the front feet, three on the back, slightly webbed, with the eyes, ears and nostrils high on a blunt head ([Wikipedia](https://en.wikipedia.org/wiki/Capybara)). Uniforms, props and walk styles, not separate skeletons, make each role read at a glance.

**The rig.** About 50 bones: root, hips, three spine joints, neck, head, jaw, two per ear, eyes, a vestigial tail stub, arms ending in four-fingered hands, and legs ending in three-toed feet. Face blendshapes cover blinks, a smile, a sneer, cheek puff, whisker twitch and a cigar clench. Three LODs of roughly 2,500, 1,200 and 400 triangles keep a full floor of capybaras affordable.

**Walk cycles by role.** The default is a short-legged, hip-swinging waddle; each role then changes stride, arm swing and posture.

| Role | Walk | Signature idles and actions |
| --- | --- | --- |
| Player | Relaxed waddle; a trot when fleeing enforcers | Chip shuffle in the paw, phone check, yawn, sit at a table or slot |
| Dealers | Brisk and upright | Shoe deal, single-deck pitch, burn card, chip cutting and color-up, sweep, roulette spin with the ball launched against the wheel, craps stick push, baccarat squeeze, clearing hands |
| Pit boss | Slow patrol, paws behind the back | Arms crossed, earpiece touch, the long stare, the beckon |
| Guards | Heavy, in step | The surround, the escort with a paw on the shoulder, door point at release |
| Cocktail servers | Tray-balanced glide | Serve, swerve around players, tray spin |
| VIP whales | Slow strut, cigar first | Cigar puff, smoke ring, ash tap, chip toss to the dealer |
| The loan shark and enforcers | Swagger | Pillar lean, coin flip, knuckle crack, path block, envelope hand-off |
| Tourists and regulars | Amble, stop to gawk | Cheer, groan, slump, high-five, slot lever pull, glass tap |
| Onsen guests | Wade, float | Soak with eyes half closed, a yuzu balanced on the head, a bird landing on the back |

**Clearing hands.** Real dealers must show empty hands when entering or leaving a game and after touching their body. Ohio's rule describes it exactly: both hands out in front, "fingers of both hands spread," rotated to show palms and backs ([Ohio Adm. Code 3772-11-05](https://codes.ohio.gov/ohio-administrative-code/rule-3772-11-05)). Every dealer rotation plays it.

**Capybara calm, animated.** Real capybaras rest on land in the morning, cool off in water through the hot early afternoon and graze from late afternoon into the night; birds perch on their backs to pick off insects, and the capybaras are "generally wholly indifferent" ([Wikipedia](https://en.wikipedia.org/wiki/Capybara)). So idles are slow: long blinks, ear flicks, nose twitches, chewing, and birds that land on calm NPCs in the garden and the onsen.

**Crowds.** Nearby capybaras are skinned meshes with per-role clip sets. Distant crowds use vertex animation textures: a few looping clips baked into textures and drawn instanced, with no skeleton. Animation updates drop to 15 Hz beyond 12 m.

**2D animation.** The labor minigames and poker battles use sprite sheets drawn to match the 3D look: flat-faceted color blocks, three tones per surface. Battle sprites need idle, think, bet, bluff, fold, hit, knockout and victory frames for the player and each enforcer.

## Capybara culture

The resort's amenities come straight from what capybaras actually do: soak, swim, graze, gather and tolerate everyone. Each real behavior below becomes a place or a mechanic, so the theme does work instead of sitting on signs.

**The animal.** The capybara is the largest living rodent, 106 to 134 cm long and typically 35 to 66 kg, native to every South American country except Chile. It lives in groups of 10 to 20, sometimes up to 100, swims superbly and can hold its breath for up to five minutes. Its name comes from the Tupi for "grass-eater", and the species name *hydrochaeris* joins the Greek for "water" and "feel happy, enjoy" ([Wikipedia](https://en.wikipedia.org/wiki/Capybara)).

**The hot-spring story.** In 1982 a keeper at Izu Shaboten Zoo in Itō, cleaning the enclosure with hot water, noticed the capybaras huddling in a warm puddle; the zoo built them a hot bath and has kept the tradition every winter since, now with yuzu fruit floating in it. It was the first zoo to do so, and others followed ([Wikipedia](https://en.wikipedia.org/wiki/Izu_Shaboten_Zoo), [Spoon & Tamago](https://spoon-tamago.com/capybara-hot-bath-40-year-anniversary/)). The yuzu bath itself is a Japanese winter-solstice custom from the Edo period, believed to ward off colds and relax the mind ([Wikipedia](https://en.wikipedia.org/wiki/Yuzu_bath)).

| Real behavior | Amenity or mechanic |
| --- | --- |
| Hot-spring soaking, the yuzu bath | **Yuzu Onsen Spa:** soaking restores Nerve for poker battles and cools Heat faster |
| The winter-solstice yuzu custom | **Yuzu Night:** around the real winter solstice, yuzu decorations, extra fruit in the onsen pools and a yuzu slot feature at the same return |
| Grazing on grasses and aquatic plants | **The Grazing Garden:** a buffet of grass, corn and watermelon that restores Nerve for CB$ |
| Superb swimming | **Capy swim racing** on the racebook's simulcast, and a lily-pond lounge bar |
| Groups of 10 to 20 | Crowds move as small social groups: tour parties, regulars, a whale's entourage |
| Birds perching on calm capybaras | Birds land on calm NPCs in the garden and the onsen. A bird on your own head is a cosmetic, never an odds change |
| Barking when threatened | Guards bark once when they spot advantage play, the cue for the surround |
| Purring | Content purrs from players who are winning or soaking |

**Voices.** Capybaras communicate with barks, chirps, whistles, huffs and purrs; adults bark when threatened, and pups' whistles work as isolation calls that adults answer within seconds ([Wikipedia](https://en.wikipedia.org/wiki/Capybara), [Brazilian Journal of Biology](https://scielo.br/j/bjb/a/BQDG6LSCb7GtZ8XsybVpZjv/abstract/?lang=en)). The sound section turns these into the cast's voices.

## Floor and game math

The floor specification gives every game its variants, limits and house edge. I checked each edge against the Wizard of Odds and the Las Vegas Advisor. Most match; four need correcting before they go into `data/games.json`. The figures below assume the rules named, and the game's rule engines must reproduce them.

The Wizard defines house edge as "the ratio of the average loss to the initial bet", and element of risk as the average loss over the total money bet. They differ only on games where the player can add money mid-hand ([Wizard of Odds](https://wizardofodds.com/gambling/house-edge/)).

| Game and bet | House edge | Rules assumed | Source |
| --- | --- | --- | --- |
| Blackjack, Atlantic City rules | 0.43% | Dealer stands on soft 17, double any two, double after split, split to four hands | [Wizard](https://wizardofodds.com/games/blackjack/) |
| Blackjack, liberal Vegas rules | 0.28% | Adds resplit aces and late surrender | [Wizard](https://wizardofodds.com/gambling/house-edge/) |
| Spanish 21 | 0.40% / 0.76% | Dealer stands / hits soft 17 | [Wizard](https://wizardofodds.com/gambling/house-edge/) |
| Baccarat: banker / player / tie | 1.06% / 1.24% / 14.36% | 8 decks, 5% commission, tie pays 8 to 1 | [Wizard](https://wizardofodds.com/games/baccarat/) |
| Roulette, single zero | 2.70% | 37 pockets | [Wizard](https://wizardofodds.com/games/roulette/) |
| Roulette, single zero with la partage | 1.35% on even-money bets | Half the bet returned on zero (by arithmetic) |  |
| Roulette, double zero | 5.26% | 0-00-1-2-3 bet is 7.89% | [Wizard](https://wizardofodds.com/games/roulette/) |
| Craps: pass / don't pass | 1.41% / 1.36% | Standard rules | [Wizard](https://wizardofodds.com/gambling/house-edge/) |
| Crapless craps, pass line | 5.38% on the come-out | No don't pass; 2, 3, 11 and 12 become points | [LVA](https://www.lasvegasadvisor.com/question/crapless-craps/) |
| Three Card Poker: ante and play / Pair Plus | 3.37% / 7.28% | Element of risk 2.01% on ante and play | [Wizard](https://wizardofodds.com/gambling/house-edge/) |
| Ultimate Texas Hold'em | 2.19% of the ante | Element of risk 0.53% | [Wizard](https://wizardofodds.com/gambling/house-edge/) |
| Let It Ride | 3.51% | Element of risk 2.85% | [Wizard](https://wizardofodds.com/gambling/house-edge/) |
| Mississippi Stud | 4.91% | Standard pay table; element of risk 1.37% | [Wizard](https://wizardofodds.com/games/mississippi-stud/) |
| Pai Gow Poker | 1.46% | 5% commission | [Wizard](https://wizardofodds.com/gambling/house-edge/) |
| Face Up Pai Gow Poker | 1.81% | No commission; varies with the house way | [Wizard](https://wizardofodds.com/games/face-up-pai-gow-poker/) |
| Casino War | 2.88% | Go to war on ties | [Wizard](https://wizardofodds.com/gambling/house-edge/) |
| Sic Bo, big or small | 2.78% | Triples lose | [Wizard](https://wizardofodds.com/games/sic-bo/) |
| Big Six | 11.11% to 24.07% | Las Vegas wheel; see below | [Wizard](https://wizardofodds.com/games/big-six/) |
| Keno | 25% to 29% | Range across pay tables | [Wizard](https://wizardofodds.com/gambling/house-edge/) |
| Video poker, Jacks or Better (full pay) | 0.46% | A 99.54% return | [Wizard](https://wizardofodds.com/gambling/house-edge/) |
| Sportsbook, both sides at −110 | 4.55% | By arithmetic: risk 110 to win 100 |  |

**Corrections to the floor spec**

1. **Crapless craps** is listed at 1.36% to 1.41%, the standard-craps figures. Its pass line is 5.38% on the come-out, and it has no don't pass bet at all.
2. **Face Up Pai Gow Poker** is listed up to 2.84%. The Wizard gives 1.81% under one house way and notes another site lists 1.60%; nothing I read supports 2.84%.
3. **Keno** is listed at 20% to 25%. The Wizard's range is 25% to 29%.
4. **Ultimate Texas Hold'em** is listed at 2.18%. The figure is 2.19% of the ante.

**Still to verify:** Free Bet blackjack, EZ Baccarat, full-pay Deuces Wild and 8/5 Bonus Poker had no figure on the pages I read. The Engine Engineer computes them from the rules with the simulator before those games' data is locked.

**Big Six and the Capybara Crown.** The Las Vegas wheel has 54 stops: 24 at 1, 15 at 2, 7 at 5, 4 at 10, 2 at 20 and two logo stops that pay 40 to 1. Edges run 11.11%, 16.67%, 22.22%, 18.52%, 22.22% and 24.07% for each logo ([Wizard](https://wizardofodds.com/games/big-six/)). So the spec's 40-to-1 *Capybara Crown* is one logo stop; the other becomes the *Golden Yuzu*.

**How the math stays honest.** Each table and machine draws from its own fork of the seeded RNG, and every game has a Rules & Odds card that shows its pay table and edge. CI checks the math two ways: exact enumeration where the math is closed (roulette, Big Six, Sic Bo, craps line bets, keno), and seeded Monte Carlo elsewhere, 1 million rounds per pull request and 20 million nightly, failing outside four standard errors of the target. Slots get a return-to-player value in their data and the same nightly check.

**What to build first.** The floor is too big to build at once, so it arrives in this order:

| Milestone | Games and floor |
| --- | --- |
| M1 Opening night | Blackjack (Atlantic City rules), single-zero roulette, cashier, first-person seats |
| M2 Slot floor | Video slots, steppers, a must-hit-by progressive, Jacks or Better, NPC slot traffic |
| M5 Full pit | Craps, baccarat, Spanish 21, Three Card Poker, Ultimate Texas Hold'em, Let It Ride, Mississippi Stud, both Pai Gows, Casino War, the VIP lounge |
| M6 Wheels and windows | Big Six, Sic Bo, keno, the sportsbook and racebook, the poker room |

M3 and M4 build the debt and labor systems; the README lists every milestone.

## Heat

Advantage play is legal, but casinos may refuse it. Card counting breaks no US federal, state or local law "provided that no external card counting device or person assists the player", yet casinos "object to the practice" and may bar suspected counters. New Jersey is the exception: after Ken Uston sued, its Supreme Court ruled in 1982 that "only the New Jersey Casino Control Commission has the power to make rules to exclude skillful players" ([Wikipedia](https://en.wikipedia.org/wiki/Card_counting)). Capy Casino plays the Nevada version: the house cannot make you lose, but it can watch you, shuffle on you and walk you to time out.

**What real casinos watch for**

- **The bet spread.** A counter needs to bet about 12 to 16 times the minimum at high counts, and "this kind of bet spread will draw attention" ([Casino.org](https://www.casino.org/blog/how-do-casinos-spot-and-catch-card-counters/)).
- **Plays that only make sense with the count.** Taking insurance or standing on 16 against a 10 is one floor manager's "personal favorite tell" (same source); splitting tens, doubling soft 18 to 20 and surrendering 14 are others ([Wikipedia](https://en.wikipedia.org/wiki/Card_counting)).
- **Wonging.** "Standing behind a blackjack table and counting the cards as they are dealt", then joining only when the count is good (same source).
- **Habits.** Dropping to the minimum right after a shuffle, never tipping, leaving when the count turns negative, table hopping, and big bets only at the end of a shoe (both sources).
- **Bet-versus-count analysis.** Surveillance plots bets against the count: "If the player is not counting cards, there will be no trend" ([Wikipedia](https://en.wikipedia.org/wiki/Card_counting)).
- **Slot vultures.** "The slot vulture relies on others to do the work putting a machine into a positive state", then takes a must-hit-by jackpot that is "guaranteed to pay off at or before the posted limit" ([CDC Gaming](https://cdcgaming.com/commentary/frank-floor-talk-persistence-and-slot-vultures/)). Scouts "make dozens of passes through multiple casino a day", and in September 2024 MGM cut tournament invites and slot comps for vulture behavior ([Vital Vegas](https://www.casino.org/vitalvegas/?p=41698)).

The responses are a ladder: less deck penetration, shuffling when a player raises, no mid-shoe entry, flat betting, cancelled comps, barring, and "back rooming" ([Wikipedia](https://en.wikipedia.org/wiki/Card_counting)). The game turns the last rung into a comic time-out.

**How the game measures it.** Heat is a meter from 0 to 100. Every rule and number lives in `data/heat.json`.

| Signal | How the game detects it | Heat |
| --- | --- | --- |
| Bet follows the count | Over the last 40 hands, bet size correlates with the true count (r ≥ 0.4) and the spread is 4 to 1 or more | +3 per hand while true |
| Index plays | A departure from basic strategy that only the count justifies | +4 each |
| Wonging | Watching a shoe without betting, then sitting down at a high count, or leaving at a low one | +8 |
| Table hopping | Three tables in ten minutes | +5 |
| Slot scouting | Three passes along the same bank in ten minutes, or reading a progressive's meter | +4 per pass |
| The swoop | Sitting at a must-hit-by machine within 5% of its ceiling just after its NPC player leaves | +15 |
| Edge sorting | Asking the VIP baccarat dealer to turn cards, which exposes the asymmetric deck backs | +10 per request |
| Hole-carding | Acting on a card a careless dealer flashed | +10 |
| Luck | Any win of 20 times the bet or more has a 2% chance to draw the eye | +25 |

The NPC slot players are what make scouting possible: each has a bankroll, a session length and a favorite machine, so must-hit-by meters really do climb while you watch.

**The ladder in the game**

| Heat | What happens |
| --- | --- |
| 25, noticed | The pit boss drifts over; the dealer calls "checks play" when your bet jumps; deck penetration at your table drops |
| 50, watched | Shuffles when you raise, no mid-shoe entry for you, comps stop |
| 75, backed off | The pit boss asks you to flat-bet or leave the game; at slots, a host moves you along |
| 100, surrounded | A guard barks, two to four guards and the pit boss close in, and they escort you to time out |

**Cooling off.** Heat falls one point per minute of play without signals, three times faster in the onsen. Tipping the dealer and playing games with no advantage shave a little more, because never tipping is itself a tell.

**Time out.** The first time out lasts 5 minutes, and each later one adds 5: 5, 10, 15 and so on. Paying 1,000 CB$ skips it at any point. Time runs with play and pauses with the game, so time outs can't be dodged by closing the tab. The time-out room holds the only clock in the building, a bench, a guard reading the paper and CCTV monitors that show the floor live. On release, Heat drops to 25 and the guard points at the door.

**The rule under all of it:** Heat never changes the odds. The house can shuffle, watch and remove you, but no game ever cheats.

## Debt

Real loan sharks charged "vig" or "juice" that could be exorbitant: mob cash advances ran "10% or 20% a week" on small loans. With no courts to use, they leaned on threats, yet those threats were "rarely followed through" and the usual penalty was being cut off; an FBI study of 115 customers of one mob loan business found one who had been threatened and none who had been beaten ([Wikipedia](https://en.wikipedia.org/wiki/Loan_shark)). The game keeps that menace theatrical and implied: lots of looming, no harm shown.

**The Big Cheese.** The loan shark keeps a fixed corner booth in the lounge bar, under one hanging lamp in a haze of cigar smoke. Once per hour of play he spots you 10,000 CB$, no questions asked.

| Debt rule | Starting value in `data/debt.json` |
| --- | --- |
| Each spot | You receive 10,000 CB$ and owe 11,000 (10% vig up front) |
| Juice | 5% of the unpaid balance at every further hour |
| In the red | Owing 50,000 CB$ or more, or any balance unpaid for three hours |
| Repaying | At his booth or the cashier cage, any amount, any time |
| Getting clear | Paying below the threshold stops new enforcers; paying in full restores his trust |

**The enforcers.** While you are in the red, an enforcer finds you every 8 to 15 minutes, steps into your path and sits you down for a hand. There is no running; the only way out is to win. Names are nicknames and the voices are capybara huffs with text bubbles, so no character leans on an ethnic accent or stereotype.

| Enforcer | Style | Tell |
| --- | --- | --- |
| Knuckles | Big stacks, rarely bluffs | Cracks his knuckles on a strong hand |
| Pinstripe | Smooth and aggressive, bluffs often | Straightens his tie when bluffing |
| Mudslide | Patient; calls nearly everything | Sips his drink before a call |
| Lefty | Sleight of paw; now and then palms a card | A sleeve twitch you can call out for a bonus |
| The Accountant | Tight and mathematical; reads your bet sizes | Taps his calculator when he holds the best hand |

Tells are right about 80% of the time, so reading them pays without solving the fight.

**The poker battle.** Each fight is heads-up Texas Hold'em played as a turn-based duel. Both sides have **Nerve**, the hit points: yours tops out at 100, and enforcers carry 60 to 140 by tier. Each street is one turn.

- **Raise** stakes Nerve, the attack.
- **Call** matches it.
- **Bluff** is a raise that can force a fold; it works against your Poker Face versus his Read.
- **Fold** gives up what you staked and skips the showdown.

At showdown the loser takes the pot as damage, plus a bonus for the winning hand: +5 for two pair, +10 for three of a kind, +15 for a straight, +20 for a flush, +30 for a full house, +50 for four of a kind and +80 for a straight flush. Items work once per fight: a yuzu spritzer restores 20 Nerve, a cigar adds 25 points to the next bluff's chance, and a lucky yuzu cancels one hand bonus. Soaking in the onsen and eating at the Grazing Garden refill Nerve between fights.

**Winning and losing.** Win and you walk away: that enforcer stays off you for 15 minutes and your losing streak resets. Lose and he collects 10% of your CB$, at least 1,000, for the vig; it doesn't touch the principal. An ashtray on the HUD holds one cigar stub per straight loss.

**The kill screen.** The third straight loss ends the run. The frame freezes and fades to sepia, and the *Capy Gazette* spins in with the headline **"\[NAME\] SLEEPS WITH THE KOI"** over a calm lily pond with a bowler hat floating on it. Then comes the run summary: hands played, biggest win, time outs, debt owed, and who won the last hand. No weapons, injuries or bodies are ever shown.

## Labor

Labor is the safe road back from broke. Each job is a 2D minigame shift of about two minutes that pays a fixed wage set by how well you worked: no luck, no house edge, no Heat. Staff corridors are off the floor, so enforcers can't follow you in, though they may be waiting by the staff door when your shift ends.

| Rank on the shift | Wage |
| --- | --- |
| S | 1,000 CB$ |
| A | 750 CB$ |
| B | 500 CB$ |
| C | 300 CB$ |
| D | 150 CB$ |

The numbers are deliberate. A perfect shift buys exactly one time-out skip, and flawless work tops out near 30,000 CB$ an hour, far below what a hot table can swing. Labor rescues a run; it doesn't replace the casino. Rank thresholds per job live in `data/jobs.json`, and the economy simulator tunes them against the loan and time-out costs.

| Job | Where | The minigame | What sets the rank |
| --- | --- | --- | --- |
| Chip Runner | Cage to pit | A top-down dash carrying chip racks to tables, dodging tourists and servers | Deliveries made, racks spilled |
| Card Shuffler | Main pit | A rhythm game: riffles, strips and cuts on the beat, then boxing the deck | Timing accuracy |
| Cocktail Shift | Slot floor | Remember orders, balance the tray, deliver to the right capybara | Correct orders, spills, tips |
| Valet Dash | Front drive | Park guests' golf carts in a tight lot, then fetch them by ticket | Time and scrapes |
| Onsen Attendant | Yuzu Onsen Spa | Keep each pool at the right warmth, float yuzu, hand out towels | Guest comfort over the shift |
| Count Room | Back of house | Sort chips and bills by denomination under the cameras | Speed and accuracy |
| Slot Tech | Slot floor | Trace a jammed machine's fault, swap the part, reset the reels | Repairs and time |
| Housekeeping | Hotel tower | Make beds and tidy a suite against the clock, returning lost items | Tidiness, items returned |

**Unlocks.** Chip Runner, Cocktail Shift and Housekeeping are open from the start. Each shift ranked B or better earns a staff star, and the other five jobs unlock at 3, 6, 10, 15 and 20 stars.

**Look and feel.** The player changes into the job's uniform on the way in (the dealer's visor and vest for the shuffler, a bellhop cap for the valet), and the minigames use the 2D sprite style from the animation section. Every job has an assist setting with wider timing windows and no penalty to the wage.

## Sound and music

The ear should know where you are with your eyes closed: chiming slots, clacking chips, a band down the hall, water and birdsong by the onsen, and a guard's bark when you've pushed too far.

**The slot chorus.** The legend that slot machines all play in C is half true. IGT told a writer its original sounds "were centered in the key of C", and once theme-specific content arrived, "that went away" ([Skeptics Stack Exchange](https://kiwix.lema.org/skeptics.stackexchange.com_en_all_2023-11/questions/6041/do-slot-machines-play-in-the-key-of-c)). Capy Casino keeps the legend on purpose: idle slot chimes sit in C major pentatonic, and the score favors keys that blend with it (C, F, G, A minor, D minor).

**Honest celebrations.** A University of Waterloo study gave 96 gamblers 28 wins and 28 "losses disguised as wins", payouts smaller than the bet that still played winning sounds. The players overestimated how often they had won, and more so with the sound on ([University of Waterloo](https://uwaterloo.ca/news/what-does-winning-sound-you)). So celebration scales with the net result, never the gross payout:

| Net result of the spin or hand | Sound |
| --- | --- |
| A loss, including a payout below the bet | A soft tick; the credit meter rolls silently |
| Break even | One bell |
| Up to 5 times the bet | A short chime run |
| 5 to 50 times | Bell tree, a vibraphone arpeggio, a coin cascade |
| Over 50 times, or a jackpot | The band's fanfare, a sweep of colored light and a crowd cheer |

**Foley.** Chips: clay clacks, stacking, cutting, a riffle in the paw. Cards: the shoe slide, a pitch across the felt, a flip, a baccarat squeeze. Roulette: the ball launch, its orbit, the rattle through the frets, the drop. Craps: dice off the back wall, the stick. Big Six: the leather clapper ticking past the pegs. Keno: the ball blower. Slots: reel spin, stop clunks, the bill acceptor's whir, the ticket printer. The onsen adds water, steam and a bamboo water fountain; the lounge adds ice, shakers and glass clinks; cigars add the lighter, the draw and the exhale.

**Capybara voices.** Capybaras bark, chirp, whistle, huff and purr; adults bark when threatened, and pups whistle when separated, a call adults answer within seconds ([Wikipedia](https://en.wikipedia.org/wiki/Capybara), [Brazilian Journal of Biology](https://scielo.br/j/bjb/a/BQDG6LSCb7GtZ8XsybVpZjv/abstract/?lang=en)). Characters speak in text bubbles over these sounds, never words. The project owner generates the voice set with ElevenLabs, and the README lists the prompts and filenames.

| Call | In the game |
| --- | --- |
| Bark | The guard who starts the surround; the pit boss's warning |
| Whistle | Calling a cocktail server; a lost tourist; a dealer calling the pit |
| Chirp | Small talk in NPC groups; a dealer's "good luck" |
| Huff | The loan shark and enforcers talking; a bad beat at the table |
| Purr | Winners, onsen guests, a full Nerve bar |

**The score.** Ritzy, upbeat casino jazz and lounge, warmed with tropical and bossa colors. That tropical lounge sound has a lineage: exotica, popular in the US from the 1950s to the mid-1960s. Martin Denny's 1957 album *Exotica* named the genre, and his cover of Les Baxter's "Quiet Village" used "exotic bird calls and a vibraphone instead of strings"; conga, bongos, vibes, gongs, boo bams and bell tree were its staples ([Wikipedia](https://en.wikipedia.org/wiki/Exotica)). The score borrows the instruments and the birdsong and leaves out the genre's faux-tribal chants and "savage" imagery.

| Zone | Style | Lead colors | Tempo |
| --- | --- | --- | --- |
| Main pit | Swinging small-band jazz | Muted trumpet, piano, upright bass, brushes | 132 to 150 |
| Slot floor | Bright bossa with exotica color | Vibraphone, nylon guitar, bell tree, shaker | 120 to 128 |
| Poker room | Cool jazz | Tenor sax, piano trio | 100 to 112 |
| Hot Spring VIP Lounge | Late-night lounge | Electric piano, flugelhorn, soft strings | 84 to 96 |
| Onsen and Grazing Garden | Slow bossa nova | Nylon guitar, flute, birdsong, water | 76 to 88 |
| Sportsbook | Big-band shout | Full brass, hand claps | 160 |
| The loan shark's booth | Smoky noir | Baritone sax, double bass, finger snaps | 72 |
| Time-out room | Elevator bossa through one small speaker | Thin organ, a cheap rhythm box | 100 |
| Poker battle | Mambo-jazz fight theme | Bongos, timbales, brass stabs, piano montuno | 180 |
| Kill screen | Solo piano, one sad trombone |  | Free time |

**Adaptive layers.** The score is MIDI played through the engine's SpessaSynth player, as in Tuxedo Cafe, with zone themes that cross-fade on the next bar. Heat and debt add layers on top:

- **Heat 25:** muted-trumpet stabs, a tighter hi-hat.
- **Heat 50:** the harmony slides to the parallel minor.
- **Heat 75:** a walking-bass tension figure and 6% more tempo.
- **The surround:** a brass sting on the downbeat, then the band cuts out to fluorescent hum.
- **In the red:** the enforcers' baritone-sax motif creeps into every zone theme, louder as one draws near.

Every important sound also has a caption ("\[guard barks\]"), and the mixer offers music, effects, voices and ambience sliders plus a mono option.

## Ratings, stores and real-money lines

A casino game is judged on what it simulates and on whether its chips are worth anything. Capy Casino stays on the safe side of both by design.

**ESRB descriptors that apply** ([ESRB](https://www.esrb.org/ratings-guide/))

| Descriptor | ESRB definition | Why it applies |
| --- | --- | --- |
| Simulated Gambling | "Player can gamble without betting or wagering real cash or currency"; "typically assigned to simulations of casino-based gambling" | The whole game |
| Use of Tobacco | "The consumption of tobacco products" | Cigar-smoking whales and the loan shark |
| Use of Alcohol | "The consumption of alcoholic beverages" | Only if lounge drinks read as alcoholic; call them yuzu spritzers and it drops away |
| Fantasy Violence, possibly Mild | "Violent actions of a fantasy nature, involving human or non-human characters in situations easily distinguishable from real life"; "Mild" means "low frequency, intensity or severity" | The enforcers' menace and the implied kill screen, if the rater counts them |

The ESRB's Teen category lists simulated gambling among its typical content, so Teen is the likely rating.

**PEGI is stricter about casino simulations.** In February 2025 PEGI's complaints board moved *Balatro* from 18 to 12 because the poker roguelike had "mitigating fantastical elements". At the time PEGI said that "any teaching or glamorisation of simulated gambling automatically leads to a PEGI 18 rating", and that its new, more granular criteria would "keep 18 as an age category for games that simulate gambling typically played in casinos and betting halls" ([Game Developer](https://www.gamedeveloper.com/business/balatro-s-contentious-pegi-18-rating-has-been-amended-thanks-to-mitigating-fantastical-elements-), [PC Gamer](https://pcgamer.com/games/card-games/balatro-finally-escapes-its-silly-18-age-rating-pegi-promises-a-more-granular-set-of-classification-criteria-for-gambling-themed-games-in-the-future)). Capy Casino plays real casino games by real rules, so plan for PEGI 18 in Europe; capybaras are probably not fantastical enough. The pegi.info pages could not be read, so check the current criteria before submitting.

**Google Play** has no general ban on simulated gambling. Its policy forbids real-money wagering for prizes of real-world value outside licensed operators, bars apps with simulated gambling content from showing gambling ads, and gives "a simulated casino game that promotes or directs users to real money casinos" as a violation ([Google Play policy](https://support.google.com/googleplay/android-developer/answer/9877032)).

**Why CB$ must never be worth money.** In *Kater v. Churchill Downs* (9th Cir. 2018), Big Fish Casino's virtual chips could not be cashed in directly, but they could be bought and moved between players. The court held that chips which "extended the privilege of playing" were a "thing of value" under Washington law, making the game illegal gambling there ([Justia summary](https://law.justia.com/cases/federal/appellate-courts/ca9/16-35010/16-35010-2018-03-28.html); I read the summary, not the full opinion).

**The lines Capy Casino never crosses**

1. CB$ is never sold for real money, granted for watching ads, or bundled into a paid product. A store price buys the game, never chips.
2. CB$ can't be cashed out, traded, gifted or moved between players or saves.
3. No real-money prizes, sweepstakes or links to real casinos, sportsbooks or gambling ads.
4. Every game shows its true odds on its Rules & Odds card, and losses never celebrate.
5. Heat, luck rolls and enforcers never touch a game's odds.

These rules repeat as golden rules in AGENTS.md, so no build can ship without them.

## Engine and pipeline

Capy Casino starts from the Tuxedo Cafe M0 baseline (commit `bf99bd6`), not from scratch: the same toolchain, the same four roles, data-driven design and the always-live GitHub Pages pipeline. Most of the change is new game code on top, and the renderer changes the most.

| Area | Carried over from Tuxedo Cafe | New or changed for Capy Casino |
| --- | --- | --- |
| Toolchain | three.js `WebGLRenderer` r186, Vite 8, strict TypeScript 6, ESLint, Vitest, Playwright | Same pins |
| Simulation | Fixed 30 Hz step, seeded sfc32 RNG with forks, typed event bus, `data/*.json` | One RNG fork per table, machine, NPC and luck roll; a play-time clock for loans and time outs |
| Rendering | Lightmaps on the second UV set, light probes, contact-shadow decals, tier probe, dynamic resolution | `GouraudMaterial` with per-vertex point lights; felt, metal and neon terms; crowds as vertex animation textures. Fur shells and outlines are dropped |
| Camera and input | Pointer Events, touch, WASD, landscape guard | A third-person follow camera; first-person seat transitions at tables and slots |
| Game systems | Cat AI, chores and perks (dropped) | A rules engine per game, Heat, debt and enforcers, poker battles, labor minigames, NPC gamblers |
| Audio | SpessaSynth MIDI on an SF3 bank with Opus fallbacks; owner-supplied ElevenLabs effects | Adaptive layers driven by Heat and debt; the capybara voice set |
| Pipeline | `ci.yml`, `pages.yml`, `release.yml`, site assembly, `version.json`, flags, channel storage, SHA-pinned actions, Git LFS rules | Base `/capycasino/`, storage `capycasino-<channel>`, decoy base `/capycasino/base-check/`, and a nightly `math.yml` |
| Roles | Master, Engine Engineer, Artist, Composer; Codex on Pro | Same four; the Master also owns the game-math data |

![Capy Casino playtest pipeline: merges, milestone tags and the nightly math run](images/playtest-pipeline.png)

Pull requests and merges work exactly as in Tuxedo Cafe; the nightly lane is new. A math failure never blocks the playtest build, but it opens an issue that the Master turns into a task before the next milestone tag.

**A line of capybara games.** Capy Casino is the first of several. When the second game starts, the shared parts (`src/core`, the Gouraud renderer, the build tools and the workflows) move into one shared package, so a fix lands once for every game.

## Sources

Every page this sheet cites, read in December 2026. The dealer concept sheet is the project owner's own art.

**Rendering and look**

- [Gouraud shading](https://en.wikipedia.org/wiki/Gouraud_shading), Wikipedia
- [MeshLambertMaterial](https://threejs.org/docs/pages/MeshLambertMaterial.html), three.js docs
- [Neon sign](https://en.wikipedia.org/wiki/Neon_sign), Wikipedia
- [Rule 3772-11-05, dealer hand clearing](https://codes.ohio.gov/ohio-administrative-code/rule-3772-11-05), Ohio Administrative Code

**Capybaras**

- [Capybara](https://en.wikipedia.org/wiki/Capybara), Wikipedia
- [Izu Shaboten Zoo](https://en.wikipedia.org/wiki/Izu_Shaboten_Zoo) and [Yuzu bath](https://en.wikipedia.org/wiki/Yuzu_bath), Wikipedia
- [Capybara hot bath, 40th anniversary](https://spoon-tamago.com/capybara-hot-bath-40-year-anniversary/), Spoon & Tamago
- [The effects of unrelated offspring whistle calls on capybaras](https://scielo.br/j/bjb/a/BQDG6LSCb7GtZ8XsybVpZjv/abstract/?lang=en), Brazilian Journal of Biology (abstract)

**Casino math**

- Wizard of Odds: [house edge table](https://wizardofodds.com/gambling/house-edge/), [blackjack](https://wizardofodds.com/games/blackjack/), [baccarat](https://wizardofodds.com/games/baccarat/), [roulette](https://wizardofodds.com/games/roulette/), [Mississippi Stud](https://wizardofodds.com/games/mississippi-stud/), [Face Up Pai Gow Poker](https://wizardofodds.com/games/face-up-pai-gow-poker/), [Sic Bo](https://wizardofodds.com/games/sic-bo/), [Big Six](https://wizardofodds.com/games/big-six/)
- [Crapless craps](https://www.lasvegasadvisor.com/question/crapless-craps/), Las Vegas Advisor

**Advantage play and heat**

- [How do casinos spot and catch card counters?](https://www.casino.org/blog/how-do-casinos-spot-and-catch-card-counters/), Casino.org
- [Card counting](https://en.wikipedia.org/wiki/Card_counting), Wikipedia
- [Persistence and slot vultures](https://cdcgaming.com/commentary/frank-floor-talk-persistence-and-slot-vultures/), CDC Gaming
- [Casinos are cracking down on slot vultures](https://www.casino.org/vitalvegas/?p=41698), Vital Vegas

**Debt**

- [Loan shark](https://en.wikipedia.org/wiki/Loan_shark), Wikipedia

**Sound and music**

- [Do slot machines play in the key of C?](https://kiwix.lema.org/skeptics.stackexchange.com_en_all_2023-11/questions/6041/do-slot-machines-play-in-the-key-of-c), Skeptics Stack Exchange (archived copy)
- [What does winning sound like to you?](https://uwaterloo.ca/news/what-does-winning-sound-you), University of Waterloo
- [Exotica](https://en.wikipedia.org/wiki/Exotica), Wikipedia

**Ratings, stores and law**

- [Ratings guide](https://www.esrb.org/ratings-guide/), ESRB
- [Balatro's PEGI 18 rating amended](https://www.gamedeveloper.com/business/balatro-s-contentious-pegi-18-rating-has-been-amended-thanks-to-mitigating-fantastical-elements-), Game Developer
- [Balatro escapes its 18 rating](https://pcgamer.com/games/card-games/balatro-finally-escapes-its-silly-18-age-rating-pegi-promises-a-more-granular-set-of-classification-criteria-for-gambling-themed-games-in-the-future), PC Gamer
- [Real-money gambling, games and contests](https://support.google.com/googleplay/android-developer/answer/9877032), Google Play policy
- [Kater v. Churchill Downs, No. 16-35010](https://law.justia.com/cases/federal/appellate-courts/ca9/16-35010/16-35010-2018-03-28.html), Justia summary
