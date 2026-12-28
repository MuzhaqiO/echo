# Echo: Game Design Document
Working title. Source idea: echo-context.md (revised 2026-12-28). Stack: Phaser 4.3 + TypeScript + Vite, GitHub Pages, desktop and phone browsers.

## One-liner
Every loop, a ghost of your previous loop joins the arena; touch any past version of yourself and you die. Round N is cleared by surviving a loop with N of your ghosts.

## Player experience
Every few seconds the player darts for the spark, weaves between ghosts that replay their own old paths, and glances at the faint markers and the next-spark preview to leave room for the ghost they are recording right now. A death is always readable (the ghost was solid, its path was drawn ahead), and a retry takes under 1 second. The Daily Arena gives everyone the same sparks and 3 scored attempts, which is the reason to come back tomorrow.

## Core loop
- **Controls:** relative drag anywhere on screen (touch or mouse): the dot copies the finger's motion, so the finger never covers it. Movement is capped per tick; lifting the finger stops the dot. Arrows/WASD move at the cap. Only the first finger counts.
- **Rounds and loops:** a *loop* is 480 ticks (8 s) and leaves one ghost. A *round* is a level: round N starts from 0 (dot at (0, 0), no ghosts) and is cleared by surviving one full loop with N ghosts, so it takes N + 1 loops. Each round has its own sparks and its own field background.
- **Goal each loop:** collect this loop's spark before the loop ends, and never touch a solid ghost.
- **Fail state:** touching a solid ghost, or reaching the end of a loop without that loop's spark. A death retries the same round from 0 ghosts.
- **Score:** highest round cleared. Tiebreak (inside a round run): spark ticks, the sum over completed loops of the tick index (0 to 479) at which the spark was collected; lower wins.
- **Exact rules (all in `src/logic/`, pure TypeScript, no Phaser):**
  - Fixed 60 ticks per second, independent of frame rate. A loop is ticks 0 to 479 and always lasts all 480 ticks, even after the spark is taken.
  - Integer positions; the arena is a circle of radius 10 000 units around (0, 0). A round's run starts with the dot at (0, 0); between loops the dot keeps its position.
  - Each tick: (1) apply the capped input vector, (2) clamp the dot's center to radius 9 680 (arena radius minus dot radius), (3) record the position, (4) check ghosts, (5) check the spark, (6) after tick 479, end the loop (or clear the round, if this loop started with the round's goal of N ghosts).
  - The spark of loop N exists only during loop N and must be collected during loop N. Pickup when distance² ≤ (dot radius + spark radius)². The next loop's spark is shown faintly and cannot be collected early.
  - When loop N ends with its spark collected, its 480 recorded positions become ghost N. In every later loop, ghost k is at the position of loop k with the same tick index.
  - A ghost is harmless (drawn faded) during ticks 0 to 19 of every loop and solid from tick 20. Death when distance² < (dot radius + ghost radius)² with any solid ghost. Ghost collision is checked before the spark.
  - During ticks 420 to 479, faint markers show every ghost's tick-0 position, including the ghost being recorded this round.
  - Sparks come from the round seed alone (`roundSeed(seed, round)`, so a retry sees the same sparks): center within 8 800 of (0, 0), at least 5 000 from the previous spark (loop 1: from (0, 0)).
  - A run is seed + input log (one capped vector per tick). Replays and a future server re-simulate the same log. Rules use only integer `+ - * /`, `Math.floor`/`Math.trunc`, `Math.sqrt` and 32-bit integer ops; never `Math.random`, `Math.sin` or `Math.cos`.

## MVP features (at most 5)
1. **Core loop:** circular arena, relative drag + keyboard control, mandatory spark per loop, ghosts replaying past loops, rounds cleared by surviving N ghosts, death retries the round, deterministic tick simulation.
2. **Ghost readability:** faded phase-in, reappear markers, 20-tick look-ahead lines, short trails, age colours and fading with a minimum opacity, next-spark preview.
3. **Daily + practice modes:** daily seed from the UTC date with 3 scored attempts, unlimited practice with random seeds, game over and retry under 1 s.
4. **Local boards + replays:** today's, this week's and all-time best in localStorage, a list of past daily runs, replays of today's best and the all-time best.
5. **Game feel:** generated sound effects, vibration, screen shake and hit-stop on death.

## Modes and screens
- **Boot:** draws textures in code, goes to Menu.
- **Menu:** Daily (attempts left, UTC date), Practice, today/week/all-time bests, last 10 daily runs, Watch buttons for saved replays, sound and vibration toggles.
- **Play:** one scene for daily, practice and replay modes; field backdrop, arena, player ghost, sparks, ghosts, HUD ("Round N", "Echoes k / N", timer ring around the arena edge), banners for round start, clear and death.
- **Game over (panel over Play):** cause of death, rounds survived, spark ticks, today's best or "New best", Retry and Menu.
- **Daily rules:** an attempt counts the moment round 1 starts; its result is saved at every round end and at death. Day and week (ISO, Monday start) are UTC. Practice is never saved.

## Rules in numbers (tuning)
All live in `src/logic/config.ts`.

| Knob | Start value | Why |
| --- | --- | --- |
| Ticks per second | 60 | Fixed step; replays and a future server match frame for frame |
| Loop length | 480 ticks (8 s) | Try 360 if parking wins in the balance sim |
| Arena radius | 10 000 units | Integer precision without floats |
| Start position | (0, 0) | Same for everyone on a seed |
| Dot radius | 320 | Hitbox. Drawn 1.6x larger (dot draw scale 16/10) so it reads on a 360 px phone |
| Ghost radius | 320 | Same as the dot: a ghost is you |
| Spark radius | 420 | A little more forgiving than ghosts |
| Speed cap | 110 units per tick | About 3 s to cross the arena |
| Ghost phase-in | 20 ticks | Time to react after ghosts jump to their start points |
| Reappear markers | last 60 ticks | 1 s warning of where ghosts return |
| Ghost look-ahead | 20 ticks | Shows the next 0.33 s of each ghost |
| Spark edge margin | 1 200 | Spark center within 8 800 of the middle |
| Min distance between sparks | 5 000 | Forces travel every round |
| Spark placement attempts | 64, then fallback | Rejection sampling always ends |
| Daily attempts | 3 | Tests play, not memorising the seed |
| Daily seed | FNV-1a 32-bit of "echo-v1-YYYY-MM-DD" (UTC) | Same arena for everyone; bump "v1" when rules change |
| Drag gain | 100 % of finger motion | 1:1 feel on screen |
| Max catch-up ticks per frame | 5 | Slow frames slow the game instead of teleporting |
| Trail length | 12 ticks | Shows direction without clutter |
| Ghost opacity | 90 % newest, minus 3 % per round of age, minimum 35 % | Old ghosts fade but stay visible |
| Marker opacity | 40 % | Visible but clearly not solid |
| Next-spark preview opacity | 25 % outline | Plannable, not confusable |
| Timer warning | last 120 ticks, if spark not collected | Ring turns red |
| Round goal | N ghosts in round N | One more loop to survive each round |
| Round intro banner | 1 200 ms | Time to read the goal; no ticks run |
| Round clear banner | 1 200 ms | Backdrop crossfades meanwhile |
| Death banner | 800 ms | Then the same round restarts |
| Arena on screen | diameter 92 % of min(width, height minus 56 px HUD band) | Fits any screen, no scrolling |
| Game-over input lock | 400 ms | No accidental retry |
| Hit-stop on death | 100 ms | Makes the hit legible |
| Screen shake on death | 250 ms, intensity 0.012 | Impact without hiding the cause |
| Vibration | 15 ms on spark, 120 ms on death | Felt on phones that support it |
| Warning beep | every 30 ticks in the last 120 ticks while spark uncollected | Audio cue to hurry |
| Spark pickup pitch | 660 Hz, +1 semitone per round, max +12 | Progress you can hear |
| Past runs kept | 30 records (logs only for today's and all-time best) | localStorage stays small |
| Balance sim | 200 seeds per bot | Enough to compare medians |
| Target good play | round 15 to 30 | Checked by playtest and the sim |

## Look and sound
- Everything drawn in code. Ghosts are sheet ghosts (round dome, wavy hem, dark oval eyes, outline) at hitbox size, tinted by the round theme, 85 % alpha when solid and 35 % during phase-in; they bob gently and face where they move. The player is the same ghost, alive: solid coral #ff7a59 with a white outline, drawn 1.6x and above everything. The spark is a glowing yellow star (next spark at 25 %). Markers are rings, look-ahead a thin line, timer ring #e8ecff turning #ff4d6d.
- Each round has a field backdrop, cycling through 8 themes: Spring Meadow, Poppy Field, Lavender Rows, Sunflower Farm, Autumn Orchard, Beach Dunes, Snowy Field, Night Meadow. The arena is a calmer clearing with a border ring; the next backdrop crossfades in when a round is cleared.
- Rendering interpolates between the last two ticks; ghosts use pooled objects.
- Sound generated with WebAudio (no files): spark blip, round-start click, warning beeps, death noise burst, missed-spark falling tone. Vibration through `navigator.vibrate` where available.

## Cut list (later)
- Online leaderboards: needs a server that re-simulates seed + input logs; v1 rules are already deterministic for it.
- Friends boards: depends on online boards.
- PWA and Android APK: studio Phase 2.
- Cosmetics: no reason to unlock them before retention is proven.
- Clip export: replays exist in-game first.
- Shrinking ghosts or growing arena: only if top play plateaus.

## Open questions
- Daily attempts and boards were designed for one endless run. Now that a death retries the round, what is a daily attempt (3 lives across rounds? 3 runs from round 1?) and what is ranked? Decide before T06.
- Dot readability on small phones: decided 2026-12-28, the dot is drawn 1.6x its hitbox, ghosts exactly at hitbox size. Confirm in the phone pass.
- Does parking beat moving? The balance sim decides; round length 360 is the first fallback.
- "Echo" is a crowded store name; working title only. Search stores for similar "ghost / past self" games before any store release.
