# Echo: Game Design Document
Working title. Source idea: echo-context.md (revised 2026-12-28). Stack: Phaser 4.3 + TypeScript + Vite, GitHub Pages, desktop and phone browsers.

## One-liner
Every time you catch a star, a ghost of that run joins the arena; touch any past version of yourself and you die. Round N is cleared by catching a star with N of your ghosts chasing you.

## Player experience
Every few seconds the player darts for the star, weaves between ghosts that replay their own old dashes over and over, and picks a route that leaves room for the ghost they are recording right now. A death is always readable (the ghost was solid), and a retry takes under 1 second. Progress is saved per round, every clear earns 1 to 3 stars and coins, coins buy shields and cosmetics, and the Daily gives everyone the same endless run once a day with a streak, which is the reason to come back tomorrow.

## Core loop
- **Controls:** touch: a finger on (or near) the player's ghost drags it, copying the finger's motion like a mouse drag, on either half of the screen. Anywhere else on the joystick's half (the left; the right with "Joystick on right") a floating joystick appears under the thumb, its base following a thumb that slides past the rim; its push sets the speed up to the cap (a small dead zone). A faint resting stick in that half's bottom corner shows where it lives. A touch on the other half, away from the ghost, does nothing: the power button sits there. Mouse: relative drag anywhere. Arrows/WASD move at the cap. Lifting stops the dot. Only the first steering finger counts; a press on a button is not a move.
- **Rounds and loops:** a *loop* lasts from its start until you catch its spark (at most 480 ticks, 8 s) and leaves one ghost. A *round* is a level: round N starts from 0 (dot at (0, 0), no ghosts) and is cleared by catching the spark of the loop with its goal of ghosts, so it takes goal + 1 catches. Goals (`goalFor`): 1 to 5 in rounds 1 to 5, then slowly more, up to 25 at round 50 and no higher (6 in round 9, 10 in 17, 15 in 28, 20 in 39). The player and the ghosts share a radius by the goal (`radiusFor`, GOAL_RADII): very big (700) with 1 echo, 400 at 10, 345 at 15, 306 at 20, 278 at 25. A ghost hits only when the bodies overlap: closer than 85 % of the two radii (HIT_PERCENT); the daily and Endless keep radius 370. Each round has its own sparks and its own field background.
- **Goal each loop:** catch this loop's spark within 480 ticks, and never touch a solid ghost.
- **Fail state:** touching a solid ghost, or 480 ticks passing without the spark. A death retries the same round from 0 ghosts, unless the player spends a shield to revive on the spot (keeping every ghost).
- **Score:** rounds keep their best stars (1 cleared, 2 cleared without a shield, 3 also within par spark ticks). Spark ticks: the sum over completed loops of the tick index (0 to 479) at which the spark was collected; lower is faster. The daily scores catches (loops survived).
- **Exact rules (all in `src/logic/`, pure TypeScript, no Phaser):**
  - Fixed 60 ticks per second, independent of frame rate. A loop is ticks 0 to at most 479; it ends on the tick its spark is picked up.
  - Integer positions; fields fit a wide box, +-17 000 units across and +-10 000 down around (0, 0), about the shape of a sideways phone, and the screen fits the box. Each field is data: a polygon, or a corridor (every point within some distance of a line; the oval is a corridor round a short line). The shape changes by round: oval, rect, blob, hexagon, diamond, snake, cross, ripple, serpentine, then again (`fieldFor` in src/logic/fields.ts); boss rounds have their own. Blob and ripple have wavy edges; snake (an S-wave) and serpentine (three lanes joined by U-bends) are winding corridors, where a spark is at most 32 000 units' walk along the corridor from the last one. The wiggly shapes are integer tables made once by scripts/gen-fields.mjs. A round's run starts with the dot at the field's start (the middle); between loops the dot keeps its position.
  - Each tick: (1) apply the capped input vector, (2) keep the dot's center a dot radius inside the field (a blocked move slides along the edge: the longest of the axis and diagonal parts that fits), (3) record the position, (4) check ghosts, (5) check the spark: a pickup ends the loop (or clears the round, if the loop has the round's goal of N ghosts), (6) a tick 479 without the spark is a death.
  - The spark of loop N exists only during loop N. Pickup when distance² ≤ (dot radius + spark radius)². The next loop's spark is not shown.
  - When loop N ends, its recorded positions (ticks 0 to the pickup tick, length L) become ghost N, which appears at its path's start on the next tick. Ghosts live in run time (ticks since the run began; it never resets): a ghost of age a shows frame m of its path, m = a mod 2(L - 1), taken back from the end once past it (forward, then back, and again). A catch never sends a ghost back, and no ghost ever jumps.
  - A ghost is harmless (drawn faded) during the first 20 ticks after it appears, and for 20 frames on both sides of a revive teleport in its path; solid otherwise. Death when distance² < (dot radius + ghost radius)² with any solid ghost. Ghost collision is checked before the spark.
  - Sparks come from the round seed alone (`roundSeed(seed, round)`, so a retry sees the same sparks): center at least 1 200 inside the field's edge, at least 6 500 from the previous spark (loop 1: from the start).
  - **Revive:** only while dead. The dot moves to the safest point of a fixed candidate grid at least 1 200 inside the field's edge (the one whose nearest ghost over the next 60 ticks is farthest; ties to the lowest index), then 90 grace ticks follow in which ghosts cannot kill. After a ghost death the loop goes on at the next tick; after a missed spark (or a death on tick 479) the loop clock restarts at tick 0 and the current path is cleared. Each revive's tick is recorded for replays.
  - A run is seed + input log (one capped vector per tick). Replays and a future server re-simulate the same log. Rules use only integer `+ - * /`, `Math.floor`/`Math.trunc`, `Math.sqrt` and 32-bit integer ops; never `Math.random`, `Math.sin` or `Math.cos`.

## MVP features (at most 5)
1. **Core loop:** circular arena, relative drag + keyboard control, mandatory spark per loop, ghosts replaying past loops, rounds cleared by surviving their goal of ghosts, death retries the round, deterministic tick simulation.
2. **Progress and economy:** every round saved with its best stars, coins per clear, shields (free every 5 rounds, or bought) that revive on the spot, round select to replay any cleared round.
3. **Game feel:** generated sounds, star-burst particles, "Quick!" and "Close!" pops, timer ring, hit-stop, shake and vibration on death.
4. **Daily challenge:** one scored endless run a day on the UTC daily seed, no shields, a day streak; unscored practice on the same seed.
5. **Cosmetics:** player colours and hats bought with coins or unlocked by total stars.

## Phones play sideways
- On a touch phone held upright, Play pauses and a "Rotate your phone" cover shows; turned sideways the cover goes and Resume carries on (Resume is refused while upright). The Menu works either way; a desktop window of any shape is never covered. The installed app (manifest) opens in landscape.
- Short screens (a phone sideways in a browser, its bars showing): the end-of-round banner moves up until its buttons fit above the bottom edge, up to the top band's free middle. Under 360 px tall it is compact too: a smaller title, its lines joined into one. Under 480 px tall, Watch replay goes in the top right corner (where the pause button is during play), so the row of buttons stays centred.
- The menu on wide screens under 440 px tall: a smaller title that slides left to clear the Profile and Settings buttons (dropping its two ghosts, then shrinking, when there isn't room), and the button stack shrinks until its last row (Missions, Badges, ?) fits above the bottom edge.
- Settings shows the build's version (its commit) in the bottom corner. A tab left open checks for a new release when it comes back into view and every 5 minutes; a newer one reloads the page, never mid-round.

## Watch replay
- After a death (once any shield offer is answered) and on a round-clear banner, "Watch replay" plays the attempt again at 2x: the rules are deterministic, so a fresh run from the same seed and options is fed the recorded inputs, revives and power uses. No sounds but the catches, no rewards, stats or missions. A tap or a key ends it; it holds 0.9 s on the end. From a death it returns to the choice (killer still ringed); from a clear it returns to the clear banner with its stars.

## Boss rounds
- Every 10th round is a boss round with one twist, in turn (src/logic/boss.ts): 10, 40, 70: the star drifts (32 units a tick, bouncing off the walls; on the oval); 20, 50, 80: the walls close in (a deadly red band grows from the edge from 1 s into each loop to 2,600 units by its end; stars sit inside its last line; on the rect); 30, 60, 90: rush (echoes replay 1.5x faster; on the cross). Boss rounds keep these fields whatever the cycle.
- From round 40 the cycle has two more twists (BOSS_ORDER drift, shrink, rush, dark, reverse; each on its own field: oval, rect, cross, blob, hexagon). **Lights out** (round 40, 90, ...): the field is dark but for a soft light 6 500 units round the player; far echoes still show faintly, and the star and the coin always show. It changes nothing in the rules. **Reverse** (round 50, 100, ...): each echo starts where its loop's star was caught and walks the path backwards (then forwards, ping-pong); it stays harmless for 40 ticks instead of 20 (REVERSE_PHASE_IN_TICKS), and the next-echo ring sits on the star.
- The intro says "Round N · Boss!" and the twist; beating it pays double coins ("Boss round N beaten!"). A death by the walls reads "The walls closed in" and counts in the stats. Revive grace also holds off the walls.

## Field hazards
- Placed by hand per shape (src/logic/hazards.ts): pads from round 7 (each pushes one way, 165 units a tick, picked per round and pad from 8 directions and drawn as sliding arrows: more than top speed, so walking against one is pushed back slowly and running with it reaches 250; the hunter is carried too), mud from round 13 (x0.5), a portal pair from round 19 (step in, come out of the twin; walk off it before it works again). The winding fields are long to walk, so they have portals from their first round, in Endless too: the snake one pair end to end, the serpentine three (end to end, and the middle lane to the top and to the bottom lane), each pair its own colour. Spinning bars from round 25 on the open fields (not the snake, serpentine or cross): a bar 2 600 each way from its pivot and 300 thick turns once every 10 s (an integer cos/sin table in fieldTables.ts, no trigonometry in the rules). It pushes the player out of its way, never kills, and leaves the ghosts and the hunter alone; Endless keeps bars on Hard only. Coins are kept out of a bar's sweep. **Ice** from round 31 and **wind** from round 37, on the same open fields: on ice you keep 3/4 of your last move each tick (`iceMove`), so you slide a little and stop within about 400 units; wind adds a soft push of 55 a tick one of eight ways (`windPush`), capped at top speed, so walking against it always works and it carries you when you stand still. Neither kills; the ghosts and the hunter ignore both. The first time a field has one, a one-time hint points at it (below). The daily's field gets the hazards of its field round (7 and 8 have pads).
- Echoes replay through them as recorded. The hunter is sped up and slowed too, but walks past portals. A portal jump makes the replaying echo harmless around it, like a revive's. Stars are kept clear of portals so they can always be reached.

## Superpowers
- 5 catches in a row (POWER_STREAK; any speed, without dying) earn a power, picked by the run's seed (the same in every replay); a death, so a revive, ends the streak. One is held at a time; the streak only builds while none is held. The button shows the streak as pips and "★ k/5".
- Rounds 1 to 4 (goal under 5) leave powers out (no button, no start charge) until the player has cleared a round from 5 on (`powersShown`); then early rounds show them too. The daily always shows them.
- It waits on a button (bottom middle in portrait, right side in landscape; Space on a keyboard) until the player uses it; only one runs at a time.
- **Freeze** (3 s): every ghost, the hunter too, stands still; the timer keeps running. **Ghost walk** (3 s): ghosts pass through you. **Slow-mo** (5 s): ghosts move every other tick. **Magnet** (5 s): the star is caught from 3 times as far.
- **Dash** (0.5 s): you move at 2.2x top speed the way you steer, or the way you last went. **Decoy** (3 s): the hunter chases a blinking copy of you left where you used it. Never a power charge's start power. New powers go at the end of POWERS, so old replays keep their meaning.
- Shop, Powers tab: each power has 3 upgrade levels (60, 120, 200 coins) adding 0.6 s (freeze, ghost walk, decoy), 1 s (slow-mo, magnet) or 1/6 s (dash) each. A power charge (50 coins, hold 3) makes a round attempt start holding a random power; the charge is spent only when that power is used. Upgrades and charges apply to rounds only: the daily is the same for everyone.
- Rules: ghosts live on "ghost time", run time minus the ticks a freeze or slow-mo held them, so replays, ages, phase-in and the hunter all pause together and carry on without a jump. Power uses are kept as input indexes, like revives, so a run replays exactly.

## Stats
- The save keeps lifetime counters (stars caught, Quick! catches, Close! calls, clears, deaths by echo, by the hunter and by time, shields and each power used, play time, dailies played) and bests (most echoes at once, most stars in one run, longest daily streak). Play batches them and saves at a clear, a death, a pause and on leaving. The Menu's Stats button (under Settings) lists them, in two columns on short wide screens. Reset progress clears them.
- Menu panels taller than the screen (a phone held sideways) are shrunk around the middle to fit.

## Field coins
- A coin waits on the field until it is picked up (catching a star does not move it); the loop after a pickup brings a new one. Each new coin is placed by src/logic/coins.ts `placeCoin` (its own seed stream, so the stars never move): 2 500 to 7 000 from the star, 2 000 from where the loop starts, off hazards and the edge, a short walk from the star. Optional: a small detour for 2 coins (FIELD_COIN_VALUE), paid with the pops when the attempt ends; practice pays nothing. None on the closing-walls boss.
- **Collect-all bonus:** a round cleared with every coin it placed picked up (none left on the field, at least one taken: `allCoinsCollected`) pays COLLECT_ALL_BONUS (10) more, shown on the clear banner as "All coins! +10" and counted in the stats (`allCoinRounds`). Rounds only.
- Rounds, the daily and Endless have them (`RunOptions.fieldCoins`); they replay with the run. Counted in the stats (`fieldCoins`).

## Race your best
- The daily's best try of the day (the scored one, or a practice try that catches more) is saved as its inputs and power uses (`save.race`, src/logic/race.ts: 3 characters an input). Another day's is replaced by the next try.
- Every later try that day replays it beside you as a gold ghost: harmless, a tick for each of yours, fading out where it died. The HUD reads "Catches N · best M ▲/▼" (its catches at the same tick); beating it says so on the end banner.

## Sharing the daily
- After a scored daily ends, the choice adds a Share button. It shares (the phone's share sheet, else the clipboard with a "Copied!" pop) a short text: "Echo daily · 29 Dec 2026", the catches, the streak and powers used, one square per catch (green under the Quick! time, yellow under 4 s, orange slower) ending in 💀 (echo), 👹 (hunter) or ⏰ (time), and the game's link. Same seed for everyone, so friends can try the same day.

## Badges
- 20 badges (src/logic/achievements.ts), each earned once when its number reaches its target, paying 5 to 60 coins with a "Badge: name! +N" pop: stars caught (1, 100, 1,000), 25 Quick!, 50 Close!, rounds 5, 10 and 20 cleared, 3 stars on 10 rounds, 10 and 20 echoes at once, 25 stars in one run, a daily played, a 7-day daily streak, 20 stars in a daily, 1 and 25 powers used, every power used, a shield used, an hour played.
- Checked whenever stats are saved and when a daily ends. The Menu's Badges button (beside Missions) shows k / 31 and opens a paged list with progress bars. Later badges: Deep echo (round 30), Echo legend (round 50), Star collector (all 30 stars of a chapter), Coin hunter (50 field coins), Spotless (10 rounds with every field coin), Boss buster (a boss round), Twist master (5 boss rounds: unlocks the Party echo skin), Echo stylist (3 echo skins owned), Week warrior (10 stars in a weekly try).

## Daily missions
- Three a UTC day, picked from 8 by the day (the same for everyone): catch 15 stars, 5 Close! pops, 4 Quick! catches, clear 3 rounds, a 3-star clear, a clear on round 5+ without a shield, play the daily, 10 s alive with a hunter out. 15 to 30 coins each, paid the moment it completes ("Mission done!" pop). Every mode counts, practice too. The Menu's Missions button shows k / 3 and opens a panel with progress bars and the time to new missions.

## Start on the first move
- Every fresh run (each round attempt, the daily and practice) waits after its intro: nothing ticks, the timer included, until the first move. A "Move to start" bubble with an arrow to the star shows meanwhile. A shield revive and a resume from pause go on at once. The pause banner reminds the round's goal (with the echoes so far), the 2- and 3-star times and the best stars; a boss round adds its twist on wide screens. Endless shows the catches and the best; the daily says Menu ends the try.

## First-time hints
- Once per save (`seen` in the save): round 1's clock waits for the first move under "Hold anywhere and steer, or use the arrows, to catch the star" with an arrow to the star; after the first catch a bubble over the echo says it replays your last run; when a hunter first moves, a bubble over it says it hunts you.
- New things, once each, a moment after a run's first move: the first pad, mud or portal on a field ("Pads push you the way their arrows point", "Mud slows you down", "Step in a portal to come out of its twin"), pointed at the nearest one; else the first winding path ("A winding path: the star may be round the bend"). One per run start (`fieldHint`). The Shop's powers tab explains upgrades and charges on the first visit.

## Danger glow
- An echo that can hurt you glows red as it comes close: a soft halo and ring under it, from 190 % of the hit distance (centre to centre) to full at the hit (`dangerLevel` in src/logic/feel.ts). Only solid echoes glow, and only while you steer. In the colour-blind palette it is vermilion; with reduced motion it doesn't flicker.

## The hunter
- From 5 ghosts on the field, one of the first 5 (picked by the run seed, the same for the rest of the run) stops replaying and hunts the player: each tick it steps straight toward the dot (on a winding corridor, along the corridor's line when it cannot see the dot).
- When picked it stops where it is, waits there for the 20 phase-in ticks (harmless), then hunts. It keeps its position through catches.
- Speed: 60 % of the player's speed with 5-9 ghosts, 70 % with 10-14, 80 % from 15.
- A dashed ring marks where the next echo will appear (the start of this loop's path); there is none when that echo will be the hunter, or in the goal loop. The killer of a death is reported (`death.ghost`): it gets a red ring and its whole path flashes for 1.6 s; the title says "Caught by the hunter" when it was the hunter. While playing, faint dots show where each replaying ghost will be over the next second (every 6 ticks); the hunter has none. The hunter is drawn dark over a pulsing red ring, and a "Hunter!" pop marks its first move in a run.

## Progress and economy (numbers in config.ts)
- **Stars:** by time (`starsFor`, `starTimes`): 1 for a clear, 2 for spark ticks <= 1.5x par, 3 for <= par, where par is 240 x (goal + 1) (4 s per catch). Using a shield caps it at 1. A round keeps its best. The clear banner shows your time, and above each star what it takes ("Clear", "< 18.0 s", "< 12.0 s"), earned ones in gold.
- **Intro:** just "Round N" (0.9 s), unless it is a boss round: its twist and the double coins (1.4 s). Anything else new is a one-time hint. Goals, the hunter and the like are explained once by the tutorial tips instead.
- **Coins:** first clear of round N gives 10 + 2N, a replay clear 3; each newly earned star 5; each "Quick!" catch (under 90 ticks) and each "Close!" near miss 1. **Catch combo:** Quick! catches in a row build a combo (`nextCombo`; a slower catch or a death ends it): from the 2nd, each pays 1 more than the last, up to +4 (`comboBonus`), shown in the pop as "Combo x3 +2". Practice pays none. The best combo is a stat. Daily: 1 per catch + 5 x min(streak, 7).
- **Shields:** a free one on the first clear of rounds 5, 10, 15...; 60 coins in the shop; at most 9 held; not usable in the daily.
- **Saved** in localStorage key `echo.v1`; corrupt data gives a fresh save and never an error.

## Modes and screens
- **Boot:** draws textures in code, goes to Menu.
- **Menu:** title, "Play: Round N" (the next uncleared round), Rounds (the round select, one chapter of 10 rounds a page, 2 rows of 5: a header with the chapter's stars out of 30; earning all 30 pays 100 coins once, saved in `save.chapters`, paid on the clear that completes it or, for older saves, when the round select opens; the first clear of a chapter's last round (10, 20, ...) shows a celebration over the clear banner: "Chapter N complete!", its stars out of 30, the all-stars reward and the next chapter, with bursts of stars, until Continue, Enter or Space), Daily (play, or done with streak and time to the next one), Shop (shields, colours, hats), coins and shields, and Settings (sound, music and vibration toggles, music volume in 10 % steps with − and +, 70 % at first; Reset progress needs a second tap within 3 s and keeps the settings and seen hints).
- **Play:** one scene for rounds and the daily; field backdrop, arena, player ghost, sparks, ghosts, HUD (round or daily, echoes, coins, shields, timer ring around the arena edge), banners for round start, clear (stars, coins) and death (Use shield / Retry / Menu), and a pause button (II; also Esc or P) with Resume / Retry / Menu. Switching apps or tabs pauses on its own. The scored daily offers no Retry while paused.
- **Daily rules:** one scored try per UTC day, counted the moment it starts (closing the tab still uses it). Endless: score is catches. The streak grows on consecutive UTC days, and resets after a missed day. After the scored try, practice on the same seed is unlimited and never saved.

## Endless
- Menu row: Rounds · Endless · Shop. The Endless panel offers Easy, Normal and Hard, each with its best; the last one played is lit. A tap starts a run.
- **Modifiers** (optional, on the Endless panel, remembered in `save.endless.modifiers`): Mirror (left and right swapped; the log keeps what was pressed), Lights out (as the boss: only near you is lit) and Rush (echoes at 1.5x, on top of the difficulty's speed). Each adds 25 % of the usual coins (MODIFIER_COIN_PERCENT); the bests stay per difficulty.
- A run borrows a random round from 21 to 29 (one of each field, no boss) for its field and hazard layout, on a random seed. No goal, no shields, no stars: every catch adds an echo until you die. Powers are on (no power charge).
- Difficulty (src/logic/endless.ts `TUNES`, passed to the sim as `RunOptions.difficulty`):
  - Easy: 600-tick loop (10 s), echoes at 3/4 speed, hunter from 8 echoes at 80 %, pads only, 1/2 coins.
  - Normal: 480 ticks, the campaign's pace, hunter from 5, pads and mud.
  - Hard: 420 ticks (7 s), echoes at 5/4 speed, hunter from 3 at 120 %, every hazard, 1 1/2 coins.
- Coins: 2 per catch times the difficulty's share, plus the Close!/Quick! pops. Leaving or retrying from the pause still records the run. Saved: `endless.difficulty` and `endless.best` per difficulty; badges "No end in sight" (25 in a run) and "Hard as nails" (15 on Hard).

## Accounts and profile
- **Welcome:** the first visit (and an older save's first visit since accounts) opens a welcome panel over the menu: "What should we call you?", a name box (at most 16 characters, cleaned), **Play as guest** (or Enter; an empty name becomes "Guest 1234") and **Sign in with email**, greyed out as coming soon. It can't be closed otherwise.
- **Guest account:** with a Firebase project configured, a welcomed player is signed in anonymously (the same account after a reload, kept by the browser) and the save syncs with their private document (src/online, docs/decisions.md). Offline, or without a project, the game saves on the device only. Test browsers make no accounts unless the page has ?online.
- **Profile:** a button with the player's name, top right (beside Stats on narrow screens), opens the profile: their ghost and name (Edit to rename, Enter saves, Esc cancels), "Guest account · email sign-in coming soon", coins, shields, stars, rounds cleared and badges, every echo skin (owned ones lit with their name, the worn one ringed, locked ones dim with their price or unlock), colours, hats and trails owned, Endless bests, the daily streak and best, and where the save is kept ("Saved online ✓" or "Saved on this device only"). Stats and Back below. Profiles are private.

## How to play
- Menu: a ? button at the end of the Missions and Badges row opens four pages of one-line rules, each with a small picture: you, the star, echoes and the timer ring; the hunter, superpowers, shields and coins; pads, mud, portals and bars; ice, wind, star times and where to find help. It can be opened any time; the first-time hints still show in play.

## Weekly challenge
- Menu: Weekly, beside Daily. One setup for the ISO week (UTC, `weekKey`): a borrowed campaign round from 21 to 39 (no boss round) for its field and hazards, a twist (drift, rush, lights out or reverse: never the closing walls) and a seed, all from a hash of the week (src/logic/weekly.ts `weeklySetup`), so every try and every player gets the same field and stars.
- Played like Endless at Normal: no goal, no shields, every star adds an echo until you die, 2 coins a catch plus pops and field coins. Tries are unlimited; the week's best and tries are saved (`save.weekly`), and a new week starts them again. The panel shows the twist, the best and tries, and the time to the next week. Badge: Week warrior (10 stars in one weekly try).

## Echo skins
- Shop, Echoes tab: a skin for every echo (Specs 80, Bow 80, Mask 120, Sleepy 120, Tiny hat 150, Halo at 30 stars), worn as `equipped.echo` (repaired: an owned echo skin or none). Each is the plain ghost with something drawn on, in white and ink, so the field's echo tint and the hunter's dark tint still colour it. The Shop's six tabs sit in two rows of three.

## Trails
- Shop, Trails tab: a trail streams behind the player while it moves and winds in when it stands still (a short list of recent points drawn each frame; a portal or a revive starts it again).
- Sparkle 100, Bubbles 100, Flames 150 coins. Stars, Rainbow and Comet are badge rewards: Marathon (25 stars in a run), Full kit (every power) and No end in sight (25 in an endless run). The Badges panel names the reward; earning it says so and owns the trail (also for badges earned before trails existed, repaired on load).
- Tap a worn trail to take it off. `equipped.trail` is saved, null when not owned.

## Accessibility (Settings)
- **Colour-blind:** the warning colours move to the Okabe-Ito palette (timer warning and hunter ring orange, the closing walls and killer marks vermillion), and the hunter's ring gets spikes, so it is told apart by shape too. Pads and mud already differ by pattern (arrows, spots).
- **Reduced motion:** no camera shake, no backdrop crossfade between rounds, hazards hold still (no sliding arrows or spinning portals), the hint arrow does not pulse.
- **Bigger text:** HUD, banner and button fonts 1.25x (the menu restarts to apply it). Any button label wider than its button shrinks to fit.
- **Joystick on right** (saved as `leftHanded`): swaps the sides: the joystick's half (and its resting stick) on the right and the power button (and its star counter) on the left, upright or sideways. Off: joystick left, power button right. Dragging the ghost works on both halves either way. Settings has nine items: two columns of five and four on short wide screens.
- Saved in `settings`, repaired to off. Settings shows two columns on wide, short screens.

## Rules in numbers (tuning)
All live in `src/logic/config.ts`.

| Knob | Start value | Why |
| --- | --- | --- |
| Ticks per second | 60 | Fixed step; replays and a future server match frame for frame |
| Loop length | until the pickup, at most 480 ticks (8 s) | No waiting after a catch |
| Field box | +-17 000 x +-10 000 units | Wide like a sideways phone; integer precision without floats |
| Start position | (0, 0) | Same for everyone on a seed |
| Dot radius | 370 | Hitbox. Drawn 1.6x larger (dot draw scale 16/10) so it reads on a 360 px phone |
| Ghost draw scale | 1.6x the ghost hitbox, as big as the player | Readable ghosts; grazing an edge is forgiven |
| Ghost radius | 370 | Same as the dot: a ghost is you |
| Spark radius | 420 | A little more forgiving than ghosts |
| Speed cap | 140 units per tick | About 4 s across the wide field |
| Ghost phase-in | 20 ticks | Time to react to a new echo, the new hunter, or a replayed revive jump |
| Spark edge margin | 1 200 | Spark center at least this far inside the field's edge |
| Min distance between sparks | 6 500 | Forces travel every round |
| Spark placement attempts | 64, then fallback | Rejection sampling always ends |
| Daily scored tries | 1 | One shot a day; practice is free |
| Daily seed | FNV-1a 32-bit of "echo-v3-YYYY-MM-DD" (UTC) | Same arena for everyone; bump the version when rules change |
| Drag gain | 100 % of mouse motion | 1:1 feel on screen |
| Joystick | 62 px radius, 14 % dead zone | thumb-sized, still when resting |
| Max catch-up ticks per frame | 5 | Slow frames slow the game instead of teleporting |
| Trail length | 12 ticks | Shows direction without clutter |
| Ghost opacity | 90 % newest, minus 3 % per round of age, minimum 35 % | Old ghosts fade but stay visible |
| Timer warning | last 120 ticks, if spark not collected | Ring turns red |
| Round goal | 1-5, then up to 25 at round 50 | Slow growth keeps later rounds fair (player feedback: round 9 with 9 echoes was too hard) |
| Round intro banner | 900 ms, or 1 400 ms with news | Just the round number unless something is new; no ticks run |
| Round clear banner | until a choice | Next round (Enter/Space), Menu (Esc) or Watch replay; ignores input for 250 ms; the next field fades in over 600 ms |
| Death banner | until a choice | Use shield (if held), Retry or Menu; ignores input for 250 ms |
| Arena on screen | diameter 92 % of min(width, height minus 56 px HUD band) | Fits any screen, no scrolling |
| Game-over input lock | 400 ms | No accidental retry |
| Hit-stop on death | 100 ms | Makes the hit legible |
| Screen shake on death | 250 ms, intensity 0.012 | Impact without hiding the cause |
| Vibration | 15 ms on spark, 120 ms on death | Felt on phones that support it |
| Warning beep | every 30 ticks in the last 120 ticks while spark uncollected | Audio cue to hurry |
| Spark pickup pitch | 660 Hz, +1 semitone per loop, max +12 | Progress you can hear |
| Past runs kept | 30 records (logs only for today's and all-time best) | localStorage stays small |
| Balance sim | 200 seeds per bot | Enough to compare medians |
| Target good play | round 15 to 30 | Checked by playtest and the sim |

## Look and sound
- Everything drawn in code. Ghosts are sheet ghosts (round dome, wavy hem, dark oval eyes, outline) drawn as big as the player, tinted by the round theme, 85 % alpha when solid and 35 % during phase-in; they bob gently and face where they move. The player is the same ghost, alive: solid coral #ff7a59 with a white outline, drawn 1.6x and above everything. The spark is a glowing yellow star; the next one is not shown. Timer ring #e8ecff turning #ff4d6d.
- Each round has a field backdrop, cycling through 8 themes: Spring Meadow, Poppy Field, Lavender Rows, Sunflower Farm, Autumn Orchard, Beach Dunes, Snowy Field, Night Meadow. The arena is a calmer clearing with a border ring; the next backdrop crossfades in when a round is cleared.
- Rendering interpolates between the last two ticks; ghosts use pooled objects.
- Sound generated with WebAudio (no files): star chime, round-clear arpeggio, round-start click, warning beeps, caught noise burst with a thud, missed-star falling tone; a field-coin blip, a portal swoop, a pad boing (on stepping onto one: `StepResult.onPad`), a dash whoosh, a decoy's bubbly blips (other powers keep the shimmer) and a low two-note warning when the hunter starts to move. Vibration through `navigator.vibrate` where available.
- Music, also generated: an A minor, F, C, G loop. A soft pad always plays; an arpeggio joins from 2 echoes, a bass pulse from 5 (with the hunter), off-beat hats from 10; the tempo goes 92, 100, 108 BPM. Each chapter has its own mood (`moodFor`, six in turn): the loop moves up or down a few semitones (0, +2, −3, +5, −2, +3) and plays at 96 to 112 % of that tempo. The daily, Endless and the weekly take the mood of the round they borrow. It ducks when you die, stops while paused or hidden, and has its own toggle in Settings.

## Cut list (later)
- Online leaderboards: needs a server that re-simulates seed + input logs; v1 rules are already deterministic for it.
- Friends boards: depends on online boards.
- Android APK: studio Phase 2. (The PWA is done: manifest, icons and an offline service worker, so it installs to a home screen; a Trusted Web Activity can wrap it for the Play Store.)
- Clip export: replays exist in-game first.
- Shrinking ghosts or growing arena: only if top play plateaus.

## Open questions
- Daily attempts: decided 2026-12-28, one scored endless run a day with a streak (no shields).
- Dot readability on small phones: decided 2026-12-28, the dot and the ghosts are drawn 1.6x their hitbox. Confirm in the phone pass.
- Does a fast catch beat a careful one? Short loops make short, frequently restarting ghosts; the balance sim decides.
- "Echo" is a crowded store name; working title only. Search stores for similar "ghost / past self" games before any store release.
