# Tasks
Build order for Echo. Format: see the gdd-and-tasks skill. Rules and numbers: docs/GDD.md.
Every task keeps `npm test` green, including the smoke test (the first scene shown sets `window.__GAME_READY__ = true`).

## T01: Build the deterministic core simulation
Status: done
Files: src/logic/config.ts, src/logic/vec.ts, src/logic/rng.ts, src/logic/sim.ts, tests/unit/vec.test.ts, tests/unit/rng.test.ts, tests/unit/sim.test.ts
Depends: none
Acceptance:
- `capInput` leaves vectors with x² + y² ≤ 110² unchanged and shrinks longer ones toward zero so the result is within the cap: (200, 0) gives (110, 0), (-200, 0) gives (-110, 0), (110, 110) gives (77, 77).
- `clampToArena` keeps the dot center within 9 680 of (0, 0) using integer math only: (20 000, 0) gives (9 680, 0); a point already inside is unchanged.
- The seeded RNG (mulberry32 with `Math.imul` and `>>>`) returns a recorded golden sequence for seed 12345, and `int(a, b)` stays inside [a, b] over 10 000 draws.
- After 480 ticks with the spark collected, the run is in round 2 with 1 ghost, and ghost 1's position at tick t of round 2 equals the dot's recorded position at tick t of round 1 (checked for t = 0, 19, 20, 479).
- An overlap with a ghost at tick 19 does not kill; the same overlap at tick 20 kills with cause `ghost` (distance² < 640²); ending tick 479 without the spark kills with cause `missed-spark`; pickup uses distance² ≤ 740².
- `simulate(seed, log)` run twice gives identical results and state checksums; a fixed scripted log gives a recorded golden checksum; a log with a vector longer than the cap is rejected as invalid.
Notes: GDD "Core loop / Exact rules" gives the per-tick order. All knobs from the GDD tuning table go in config.ts (rule knobs now, client knobs may be added as later tasks need them). Until T02, `createRun` takes spark positions from a `sparkFor(round)` option; tests pass fixed sparks. Store each round's path as an Int32Array of 960 numbers. For the cap and clamp, scale by cap / ceil(sqrt(len²)) with `Math.trunc`, then step the larger component toward zero while still over. Keep src/logic/score.ts for now: PlayScene still imports it (removed in T03).

## T02: Derive the daily seed and place sparks
Status: done
Files: src/logic/seed.ts, src/logic/sparks.ts, src/logic/sim.ts, tests/unit/seed.test.ts, tests/unit/sparks.test.ts
Depends: T01
Acceptance:
- `dailySeed(date)` is FNV-1a 32-bit of "echo-v1-YYYY-MM-DD" in UTC: 2026-12-28T00:00:00Z and 2026-12-28T23:59:59Z give the same recorded seed, 2026-12-29T00:00:00Z gives a different one.
- `dayKey` and `weekKey` (ISO week, UTC): 2026-12-28 gives "2026-12-28" and "2026-W53"; 2027-01-03 gives "2026-W53"; 2027-01-04 gives "2027-W01".
- For 1 000 seeds and 50 rounds each, every spark center satisfies x² + y² ≤ 8 800² and lies at least 5 000 from the previous spark (round 1: from (0, 0)).
- After 64 rejected draws the spark goes to radius 8 800 opposite the previous spark, or (8 800, 0) if the previous one is (0, 0); tested with a stub RNG that only yields rejected points.
- `createRun(seed)` uses the seeded spark sequence by default; two runs with the same seed and different input logs see the same sparks.
Notes: Sparks never depend on the player's position (GDD fairness). Random practice seeds come from `crypto.getRandomValues` in the client, never from src/logic.

## T03: Make the first playable Play scene
Status: done
Files: src/scenes/PlayScene.ts, src/objects/Arena.ts, src/objects/Controls.ts, src/logic/ticker.ts, src/main.ts, src/global.d.ts, tests/unit/ticker.test.ts; delete src/logic/score.ts and tests/unit/score.test.ts
Depends: T02
Acceptance:
- `ticker` (fixed-step accumulator) turns frame deltas into whole ticks at 60 per second, never more than 5 ticks per frame, and drops the excess time; unit tested with deltas of 8, 16.7, 33.4 and 500 ms.
- Touch or mouse drag anywhere moves the dot by the finger's motion converted to arena units (10 000 / arena radius in px, times drag gain 100 %), capped at 110 per tick; releasing stops the dot on the next tick; arrows/WASD move at the cap, diagonals give (77, 77).
- The arena fits the screen; the current spark is drawn solid and the next spark as a 25 % outline; collected sparks disappear; ghosts are drawn as plain filled circles (full visuals in T04).
- On death the run restarts at round 1 with the same seed (placeholder until T05). The run uses today's daily seed with no attempt limit yet.
- The placeholder score.ts and score.test.ts are deleted; PlayScene sets `window.__GAME_READY__ = true` and updates `window.__GAME_STATE__ = { scene, mode, seed, round, tick, ghosts, sparkCollected, alive, score }` every tick; the smoke test passes with 0 console errors.
Notes: First playable build. Rendering interpolates between the previous and current tick. When a frame runs several ticks, split the pending drag delta across them (each capped). Every tick's capped vector is appended to the run's input log.

## T13: Rounds that start from 0 and are cleared by surviving N ghosts
Status: done
Files: src/logic/sim.ts, src/logic/sparks.ts, src/logic/rounds.ts, src/logic/config.ts, src/objects/Hud.ts, src/scenes/PlayScene.ts, src/global.d.ts, tests/unit/sim.test.ts, tests/unit/sparks.test.ts, tests/unit/rounds.test.ts
Depends: T03
Acceptance:
- The sim's 480-tick period is called a loop (`run.loop`, `Death.loop`, `StepResult.loop`); the golden checksum is unchanged.
- `createRun(seed, { goal: N })` is cleared when a loop that started with N ghosts ends with its spark collected: `StepResult.cleared` is true, `run.cleared` is true and later `step` calls return null. Goal 1 is not cleared after loop 1 and is cleared after loop 2; a death in the goal loop is not a clear. Without `goal` the run is endless.
- `goalFor(round)` = round; `roundSeed(seed, round)` is deterministic and differs between rounds; `nextRound` gives round + 1 after a clear and the same round after a death; `themeIndex(round, count)` = (round - 1) mod count (unit tested).
- Play shows "Round N" and "Echoes k / N"; each round starts with the dot at (0, 0) and 0 ghosts after a 1.2 s intro banner; a clear shows "Round N cleared!" and starts round N + 1; a death shows a banner and restarts the same round. No ticks run during banners.
- `__GAME_STATE__` has `round`, `loop`, `goal`, `phase` and `score` = highest round cleared; the smoke and playthrough tests pass.
Notes: Game rounds are levels (docs/decisions.md 2026-12-28). `?round=N` starts at round N, for testing.

## T14: Draw real ghosts, a living player ghost and a star spark
Status: done
Files: src/objects/textures.ts, src/scenes/BootScene.ts, src/objects/Arena.ts, src/scenes/PlayScene.ts, src/logic/config.ts, src/logic/sim.ts
Depends: T13
Acceptance:
- Boot draws the `ghost`, `player` and `spark` textures in code: a sheet ghost with a round dome, a 3-scallop wavy hem, dark oval eyes and an outline; the player is the same shape in coral #ff7a59 with a white outline; the spark is a glowing yellow star.
- Ghost images are pooled and drawn at hitbox size; phase-in ghosts (ticks 0 to 19) at 35 % alpha and solid ones at 85 %; they bob a few px (visual only) and face their direction of motion.
- The player is drawn at `DOT_DRAW_SCALE` above all ghosts and faces its motion; the spark pulses; the next spark shows at 25 % alpha; the smoke test passes.

## T15: Field backgrounds that change every round
Status: done
Files: src/objects/themes.ts, src/objects/Backdrop.ts, src/objects/Arena.ts, src/objects/textures.ts, src/scenes/PlayScene.ts, src/main.ts
Depends: T14
Acceptance:
- 8 code-drawn themes (Spring Meadow, Poppy Field, Lavender Rows, Sunflower Farm, Autumn Orchard, Beach Dunes, Snowy Field, Night Meadow), picked with `themeIndex`; each fills the screen with a field, a calmer clearing inside the arena and a border ring at its edge.
- The backdrop is baked into a texture once per round and on resize (no per-frame drawing); the next round's backdrop crossfades in on a clear.
- Ghosts take the theme's ghost tint; the HUD stays white with a dark stroke, which reads on every theme; at 360x640 and 960x540 the ghosts and the player stand out on all 8 themes (screenshots).
- The game background colour matches theme 1; the smoke test passes.

## T16: End the loop on pickup, loop ghost paths, hide the next spark, bigger ghosts
Status: done
Files: src/logic/sim.ts, src/logic/config.ts, src/objects/Arena.ts, src/scenes/PlayScene.ts, src/global.d.ts, tests/unit/sim.test.ts, tests/unit/sparks.test.ts
Depends: T15
Acceptance:
- Picking up the spark ends the loop on that tick: the path so far (pickup tick + 1 positions) becomes a ghost and the next loop starts at tick 0; in the goal loop the pickup clears the round. 480 ticks without the spark is a death.
- Ghost k at tick t is at its path position t mod L_k; it is harmless for the first 20 ticks of each pass (`ghostFrame`, `ghostSolid`); drawing never blends across a restart.
- Ghost collision reads the stored paths without allocating; tests cover a pickup on tick 479 and `ghostPosition` filling `out` (T12).
- The next spark is not drawn; ghosts are drawn at `GHOST_DRAW_SCALE` (1.6x, as big as the player) with the hitbox unchanged; the golden checksum is re-recorded; the smoke tests pass.

## T17: Sound effects for catching a star and dying
Status: done
Files: src/logic/sound.ts, src/logic/config.ts, src/objects/Sfx.ts, src/scenes/PlayScene.ts, src/main.ts, tests/unit/sound.test.ts
Depends: T16
Acceptance:
- WebAudio-generated sounds, no audio files: a two-note chime on a star catch, a rising arpeggio on the catch that clears the round, a noise whoosh with a low thud when caught by an echo, and a 440 to 220 Hz fall on a missed star.
- `sparkPitch(loop)` is 660 Hz on loop 1, one semitone higher per loop, 1 320 Hz from loop 13 on (unit tested).
- Audio unlocks on the first pointer or key input; without an AudioContext every sound call is a no-op; Phaser's own audio is off; the smoke tests pass with 0 console errors.

## T18: Saved progress, stars and coins
Status: done
Files: src/logic/progress.ts, src/logic/config.ts, src/storage.ts, src/objects/Hud.ts, src/scenes/PlayScene.ts, src/global.d.ts, tests/unit/progress.test.ts, tests/unit/storage.test.ts
Depends: T17
Acceptance:
- `starsFor({ round, sparkTicks, shieldsUsed })` gives 1 with a shield used, 2 without, 3 without and with spark ticks <= 180 x (round + 1) (unit tested at the par boundary).
- `applyClear(progress, round, clear)` keeps a round's best stars, adds 10 + 2N coins on a first clear (3 on a replay) plus 5 per newly earned star, and on the first clear of every 5th round adds a shield, at most 9; it never mutates its input (unit tested).
- `nextUnplayedRound(progress)` is the first round without stars (1 for a fresh save).
- Storage keeps one localStorage key `echo.v1` `{ version, progress, daily, settings }`; corrupt JSON, a wrong version, a missing localStorage or a quota error gives a fresh save and throws nothing (unit tested with a fake storage).
- Play starts at the next unplayed round (`?round=N` overrides), saves on every clear, and survives a reload; the clear banner shows 1 to 3 stars popping in and "+N coins"; the HUD shows coins and shields; the smoke tests pass.

## T19: Juice and tension
Status: done
Files: src/logic/sim.ts, src/logic/config.ts, src/logic/feel.ts, src/objects/Effects.ts, src/objects/Arena.ts, src/objects/Sfx.ts, src/scenes/PlayScene.ts, tests/unit/sim.test.ts, tests/unit/feel.test.ts
Depends: T18
Acceptance:
- `StepResult.nearMiss` is true on the tick a solid ghost first comes within the near-miss distance without a hit, at most once per ghost per pass of its path; a hit is never a near miss (unit tested). The golden checksum is unchanged.
- A catch bursts star particles and pops the player; a catch under 90 ticks shows "Quick!" and a near miss "Close!", each worth 1 coin added at the end of the round attempt.
- A timer ring around the arena edge empties over 480 ticks and turns #ff4d6d in the last 120 with a warning beep every 30 ticks (`warnBeep(tick)` unit tested).
- On death: 100 ms hit-stop, then a 250 ms camera shake at 0.012; `navigator.vibrate` 15 ms on a catch and 120 ms on death where supported; the death pause is 500 ms and a tap skips the clear and death banners.
- Effects read sim results only; the smoke tests pass with 0 console errors.

## T20: Shield revive
Status: done
Files: src/logic/sim.ts, src/logic/safeSpot.ts, src/logic/config.ts, src/scenes/PlayScene.ts, src/objects/Hud.ts, src/objects/Arena.ts, tests/unit/sim.test.ts, tests/unit/safeSpot.test.ts
Depends: T19
Acceptance:
- `run.revive()` throws on a live or cleared run; after a ghost death it keeps the ghost count, moves the dot to `safeSpot` and goes on at the next tick; after a missed spark (or a death on tick 479) the loop clock restarts at tick 0 with the current path cleared.
- For 90 ticks after a revive ghosts cannot kill; a hit after that kills (unit tested). Revive ticks are recorded and the checksum counts them; runs without a revive keep the golden checksum.
- `safeSpot` is deterministic, returns a grid point inside radius 8 800 and maximises the nearest-ghost distance over the next 60 ticks (unit tested against a brute-force check).
- On death with a shield held (not in the daily), Play offers "Use shield (n)" and "Retry"; using one spends it (saved) and blinks the player during grace; without a shield the round restarts as before.
- A teleport or a ghost replaying it is never blended across; a ghost replaying a teleport is harmless for 20 ticks after the jump; the smoke tests pass.
Notes: From review: choice keys are Enter (shield) and R/Esc (retry), ignored for 250 ms; buttons only fire on a press that started on them; `?round=N` works on the dev server only.

## T21: Menu, round select and shop
Status: done
Files: src/scenes/MenuScene.ts, src/scenes/BootScene.ts, src/scenes/PlayScene.ts, src/objects/Button.ts, src/logic/shop.ts, src/main.ts, src/global.d.ts, tests/unit/shop.test.ts, tests/smoke/play.mjs
Depends: T20
Acceptance:
- Boot goes to Menu (unless `?round=N`), which sets `__GAME_READY__` and `__GAME_STATE__ = { scene: 'Menu', ... }`; the smoke and playthrough tests pass through it.
- Menu shows the title, "Play: Round N", Rounds, Daily, Shop, coins, shields and a sound toggle (saved in settings).
- Round select shows paged tiles with each round's stars and theme colour; rounds past the next unplayed one are locked; picking a round plays it.
- `buyShield(progress)` costs 60 coins, fails without enough coins or at 9 shields, never mutates its input (unit tested); the shop shows it.
- Play has a back button to the Menu.

## T22: Daily challenge and streak
Status: done
Files: src/logic/daily.ts, src/logic/config.ts, src/scenes/PlayScene.ts, src/scenes/MenuScene.ts, src/objects/Hud.ts, src/storage.ts, tests/unit/daily.test.ts
Depends: T21
Acceptance:
- `streakAfter(lastDay, today, streak)`: the next UTC day gives streak + 1, the same day leaves it, any gap or no last day gives 1; `canPlayScored(daily, today)` is false once today's try started; `msUntilUtcMidnight` (unit tested with fixed dates).
- The daily is an endless run on `dailySeed(today)` with no shields; the HUD shows "Daily" and the catches; on death a banner shows catches, today's best, the streak and coins, then the Menu.
- The scored try is saved as started the moment it starts; afterwards the Menu's Daily button shows done, the streak and the time to the next one, and offers unscored practice on the same seed.
- Coins: 1 per catch + 5 x min(streak, 7); the smoke tests pass.

## T23: Hats and colours
Status: done
Files: src/logic/cosmetics.ts, src/objects/textures.ts, src/objects/Arena.ts, src/scenes/MenuScene.ts, src/scenes/PlayScene.ts, tests/unit/cosmetics.test.ts
Depends: T22
Acceptance:
- A catalogue of 6 colours and 6 hats with a coin price or a total-star unlock; `buyCosmetic` and `equip` are pure, refuse unknown, unaffordable or locked items, and never mutate input (unit tested).
- One player texture is baked per colour (no tint) and each hat is a small texture shown above the player, following and flipping with it.
- The shop has Colours and Hats with a preview; the equipped look is saved and shown in Play and the Menu; the smoke tests pass.

## T90: The next field appears at once
Status: done
Files: src/scenes/PlayScene.ts, src/logic/config.ts
Depends: T89
Acceptance:
- Going on from a clear shows the next round's field straight away, with no crossfade from the old one.

## T89: The menu fits a phone held sideways
Status: done
Files: src/scenes/MenuScene.ts, src/objects/Button.ts
Depends: T88
Acceptance:
- At 844x390, 844x340, 740x320, 667x300, 568x320 and 520x300 every menu button is fully on screen, and the title doesn't touch the top buttons.
- 960x540 and upright phones are unchanged; the shrunk buttons still respond to taps.

## T88: Centred end buttons; open tabs update
Status: done
Files: src/scenes/PlayScene.ts, src/scenes/MenuScene.ts, src/update.ts, src/main.ts, src/global.d.ts, vite.config.ts, tests/unit/update.test.ts
Depends: T87
Acceptance:
- On short screens (under 480 px tall) the end-of-round buttons are centred; Watch replay is in the top right corner.
- Settings shows the version; an open tab reloads onto a new release when it comes back into view, but not mid-round.

## T87: Drag the ghost; the joystick floats on its half
Status: done
Files: src/logic/stick.ts, src/logic/config.ts, src/objects/Controls.ts, src/objects/Joystick.ts, src/objects/Arena.ts, src/scenes/PlayScene.ts, src/scenes/MenuScene.ts, src/logic/tutorial.ts, src/global.d.ts, tests/unit/stick.test.ts
Depends: T86
Acceptance:
- A finger on or near the ghost drags it, on either half of the screen.
- Elsewhere on the joystick's half a floating stick appears under the thumb; the other half (the power button's) doesn't steer. "Joystick on right" swaps the halves.

## T86: Fixed joystick, powers on the other side
Status: done
Files: src/logic/stick.ts, src/logic/config.ts, src/objects/Controls.ts, src/objects/Joystick.ts, src/objects/PowerButton.ts, src/scenes/PlayScene.ts, src/scenes/MenuScene.ts, src/logic/tutorial.ts, tests/unit/stick.test.ts
Depends: T85
Acceptance:
- On touch screens the joystick is fixed in the bottom left corner and steered from the left half; the power button is on the right; a touch on the right half doesn't steer.
- Settings' "Joystick on right" swaps them; it fits at 844x390 and 360x640, and the power button clears the pause button on short screens.

## T85: End-of-round buttons on short screens
Status: done
Files: src/objects/Hud.ts, src/scenes/PlayScene.ts
Depends: T84
Acceptance:
- On a phone held sideways in a browser (as short as 568x260), the clear and death banners' buttons (Next round or Retry, Menu, Watch replay) are all on screen; the banner moves up and turns compact to make room.
- 960x540 and larger look as before.

## T84: Deploy to Firebase Hosting
Status: done
Files: .github/workflows/deploy.yml, .firebaserc, src/online/firebaseConfig.ts, src/online/sync.ts, src/logic/account.ts, CLAUDE.md, tests/unit/sync.test.ts, tests/unit/account.test.ts
Depends: T83
Acceptance:
- src/online/firebaseConfig.ts holds the project's web config; guests sync online on the dev server.
- A push to main runs the tests, then deploys dist/ to the project's web.app site; GitHub Pages is turned off.
- A cloud that never answers (no database, offline) counts as failed after 15 s: the game saves on the device and tries again later.

## T83: Firebase project files
Status: done
Files: firebase.json, firestore.rules
Depends: T82
Acceptance:
- firebase.json serves dist/ (index.html, sw.js and the manifest uncached, hashed assets cached a year) and points at firestore.rules, so `firebase deploy` works from the repo.

## T82: Profile panel
Status: done
Files: src/scenes/MenuScene.ts, src/logic/account.ts
Depends: T81
Acceptance:
- A Profile button (the player's name) opens the profile: name with Edit, coins, shields, stars, rounds, badges, every echo skin owned or locked, looks owned, bests and the save's status.
- Renaming keeps the name after a reload; the panel fits at 960x540, 844x390 and 360x640.

## T81: Welcome panel
Status: done
Files: src/scenes/MenuScene.ts, src/objects/NameField.ts, src/online/account.ts, src/global.d.ts, tests/smoke/play.mjs
Depends: T80
Acceptance:
- A first visit shows the welcome panel: type a name (or none for a guest name), then Play as guest or Enter; email sign-in shows as coming soon.
- The name is kept and the panel doesn't show again; it fits at 960x540, 844x390 and 360x640.

## T80: Guest accounts and cloud save
Status: done
Files: src/online/cloud.ts, src/online/sync.ts, src/online/account.ts, src/online/firebaseConfig.ts, src/online/events.ts, src/main.ts, firestore.rules, tests/unit/sync.test.ts, package.json
Depends: T79
Acceptance:
- With a Firebase project configured, a welcomed player signs in as an anonymous guest; the save syncs with users/{uid} (the newer copy wins at start, then changes are written 4 s after the last one and when the page is hidden).
- Without a project, offline, or on errors the game plays and saves on the device as before; Firestore rules let each player read and write only their own document.

## T79: Save gains a profile and a timestamp
Status: done
Files: src/logic/account.ts, src/logic/save.ts, src/storage.ts, tests/unit/account.test.ts, tests/unit/storage.test.ts
Depends: T78
Acceptance:
- The save holds the player's name (cleaned: at most 16 characters, no control characters or angle brackets) and when it was last written; Reset progress keeps the name.
- pickSave picks the newer of two copies, never an empty one over progress; profileSummary gives the profile's numbers.

## T78: Danger glow
Status: done
Files: src/logic/feel.ts, src/logic/config.ts, src/logic/sim.ts, src/objects/Arena.ts, src/scenes/PlayScene.ts, tests/unit/feel.test.ts
Depends: T77
Acceptance:
- A solid echo near you glows red under it, stronger the closer it is (none from 190 % of the hit distance, full at a hit); phasing-in echoes don't glow.
- Colour-blind palette and reduced motion are respected.

## T77: Catch combo
Status: done
Files: src/logic/feel.ts, src/logic/config.ts, src/logic/stats.ts, src/scenes/PlayScene.ts, tests/unit/feel.test.ts
Depends: T76
Acceptance:
- Quick catches in a row build a combo shown in the Quick! pop; from the 2nd, each pays 1 more coin, up to +4.
- A slow catch, a death or a new attempt ends the combo; practice pays nothing.

## T76: Music per chapter
Status: done
Files: src/logic/music.ts, src/objects/Music.ts, src/scenes/PlayScene.ts, src/global.d.ts, tests/unit/music.test.ts
Depends: T75
Acceptance:
- Each chapter plays the music in its own key and pace (six moods in turn); chapter 1 sounds as before.

## T75: More badges
Status: done
Files: src/logic/achievements.ts, src/logic/stats.ts, src/logic/cosmetics.ts, src/objects/textures.ts, src/scenes/MenuScene.ts, src/scenes/PlayScene.ts, tests/unit/achievements.test.ts, tests/unit/cosmetics.test.ts
Depends: T74
Acceptance:
- Eight new badges for rounds 30 and 50, a full-star chapter, field coins, all-coin rounds, boss rounds and echo skins, each paying coins; Twist master unlocks the Party echo skin.
- A Shop tab with more than six looks grows a row and still fits.

## T74: Chapter celebration
Status: done
Files: src/logic/chapters.ts, src/scenes/PlayScene.ts, tests/unit/chapters.test.ts
Depends: T73
Acceptance:
- The first clear of round 10, 20, ... shows "Chapter N complete!" with the chapter's stars, the all-stars reward and the next chapter, over the clear banner, with star bursts.
- Continue (or Enter, Space, Esc) closes it; replays of the round don't show it again.

## T73: How to play
Status: done
Files: src/scenes/MenuScene.ts, src/global.d.ts
Depends: T72
Acceptance:
- A ? button in the menu opens a How to play panel: 4 pages with a picture and a line for each rule and hazard, turned with arrows.
- Fits at 960x540 and 360x640.

## T72: Weekly challenge
Status: done
Files: src/logic/weekly.ts, src/logic/config.ts, src/logic/save.ts, src/logic/stats.ts, src/logic/achievements.ts, src/scenes/MenuScene.ts, src/scenes/PlayScene.ts, src/global.d.ts, tests/unit/weekly.test.ts, tests/unit/achievements.test.ts
Depends: T71
Acceptance:
- A Weekly button opens a panel with this week's twist, best, tries and time left; Play starts the week's run, the same on every try.
- The week's best is kept and resets with a new week; a badge for 10 stars in one weekly try.
- The menu fits at 960x540 and 360x640.

## T71: Gentle new hazards: ice and wind
Status: done
Files: src/logic/hazards.ts, src/logic/config.ts, src/logic/sim.ts, src/logic/tutorial.ts, src/objects/Arena.ts, tests/unit/hazards.test.ts, tests/unit/tutorial.test.ts
Depends: T70
Acceptance:
- Ice patches from round 31 and wind zones from round 37 on the open fields, inside them and clear of the other hazards and the start.
- Ice slides you a little; wind pushes softly and can always be walked against. Neither kills; one-time hints explain them.

## T70: Collect-all bonus
Status: done
Files: src/logic/coins.ts, src/logic/config.ts, src/logic/stats.ts, src/scenes/PlayScene.ts, tests/unit/coins.test.ts
Depends: T69
Acceptance:
- Clearing a round with every field coin it placed picked up pays +10 coins and says "All coins! +10" on the clear banner.

## T69: Field coins stay put
Status: done
Files: src/logic/sim.ts, tests/unit/coins.test.ts
Depends: T68
Acceptance:
- Catching a star leaves an unpicked coin where it is; after a pickup, the next loop places a new coin.
Notes: Player feedback (2026-12-30): "if you pick a star, the coin moves too. dont move the coin."

## T68: New sounds
Status: done
Files: src/objects/Sfx.ts, src/logic/sim.ts, src/scenes/PlayScene.ts, tests/unit/bars.test.ts, tests/unit/sim.test.ts
Depends: T67
Acceptance:
- Portals, pads, Dash, Decoy and the hunter starting each have their own generated sound; sound off mutes them.
- StepResult.onPad says once when the dot steps onto a pad.

## T67: Left-handed layout
Status: done
Files: src/logic/save.ts, src/objects/PowerButton.ts, src/scenes/MenuScene.ts, src/scenes/PlayScene.ts, tests/unit/storage.test.ts
Depends: T66
Acceptance:
- A Settings toggle "Left-handed" (saved, repaired) moves the power button to the left side in landscape.
- Settings still fits at 960x540, 844x390 and 360x640.

## T66: Pause shows the goal
Status: done
Files: src/scenes/PlayScene.ts
Depends: T65
Acceptance:
- Pausing a round shows its goal and echoes so far, the star times and the best stars; Endless shows catches and best.
- No wrapping at 360x640; the boss twist line shows on wide screens.

## T65: Chapters on round select
Status: done
Files: src/logic/chapters.ts, src/logic/config.ts, src/logic/save.ts, src/scenes/MenuScene.ts, src/scenes/PlayScene.ts, tests/unit/chapters.test.ts
Depends: T64
Acceptance:
- The round select shows one chapter (10 rounds) a page with its stars out of 30.
- Earning all 30 stars pays 100 coins once, on the clear (or when the select opens for an older save), and says so.
- Fits at 960x540, 844x390 and 360x640.

## T64: Echo skins
Status: done
Files: src/logic/cosmetics.ts, src/logic/progress.ts, src/logic/save.ts, src/objects/textures.ts, src/objects/Arena.ts, src/scenes/MenuScene.ts, tests/unit/cosmetics.test.ts, tests/unit/storage.test.ts
Depends: T63
Acceptance:
- A Shop Echoes tab sells 5 skins and unlocks a Halo at 30 stars; wearing one changes how every echo looks in play.
- The echoes keep the field tint and the hunter its own; the six tabs fit in two rows at 960x540 and 360x640.

## T63: Endless modifiers
Status: done
Files: src/logic/endless.ts, src/logic/config.ts, src/logic/sim.ts, src/scenes/MenuScene.ts, src/scenes/PlayScene.ts, tests/unit/endless.test.ts
Depends: T62
Acceptance:
- The Endless panel has Mirror, Lights out and Rush toggles, remembered between visits; each pays +25 % coins.
- Mirror swaps left and right, Rush speeds the echoes 1.5x, Lights out darkens the field; runs replay the same.
- The panel fits at 960x540, 844x390 and 360x640.

## T62: New boss twists: Lights out and Reverse
Status: done
Files: src/logic/boss.ts, src/logic/fields.ts, src/logic/config.ts, src/logic/sim.ts, src/objects/Arena.ts, src/scenes/PlayScene.ts, tests/unit/boss.test.ts, tests/unit/fields.test.ts
Depends: T61
Acceptance:
- Round 40 is Lights out: dark but for a light round the player; star and coin always visible.
- Round 50 is Reverse: echoes start where their star was caught and walk back; harmless for twice as long.
- Rounds 10 to 30 keep their twists; the cycle then repeats from round 60.

## T61: Spinning bars
Status: done
Files: src/logic/hazards.ts, src/logic/config.ts, src/logic/fieldTables.ts, scripts/gen-fields.mjs, src/logic/sim.ts, src/logic/endless.ts, src/logic/tutorial.ts, src/objects/Arena.ts, src/scenes/PlayScene.ts, tests/unit/bars.test.ts, tests/unit/endless.test.ts, tests/unit/tutorial.test.ts
Depends: T60
Acceptance:
- From round 25 a slow bar turns on the open fields and stays inside them; it pushes the player aside and never kills.
- Deterministic (integer table), replays match; a one-time hint says it cannot hurt.

## T60: Field coins
Status: done
Files: src/logic/coins.ts, src/logic/sim.ts, src/logic/config.ts, src/logic/stats.ts, src/objects/Arena.ts, src/objects/Sfx.ts, src/scenes/PlayScene.ts, src/global.d.ts, tests/unit/coins.test.ts, tests/unit/sim.test.ts
Depends: T59
Acceptance:
- One coin a loop, placed by the seed off the way to the star, inside the field and off hazards; walking over it pays 2 coins with a sound and a pop.
- Optional and deterministic: replays match, and runs without coins keep their checksums.

## T59: Gentler rounds: slower goals, sizes by goal, forgiving hits
Status: done
Files: src/logic/rounds.ts, src/logic/config.ts, src/logic/sim.ts, src/logic/chaser.ts, src/logic/progress.ts, src/objects/Arena.ts, src/scenes/PlayScene.ts, tests/unit/rounds.test.ts, tests/unit/sim.test.ts
Depends: T58
Acceptance:
- Goals: rounds 1-5 need 1-5 echoes, then +1 about every 2 rounds to 25 at round 50, capped there.
- The player and the ghosts are very big in the first rounds and shrink as the goal grows (10, 15, 20, 25 echoes each smaller).
- A hit needs the bodies to overlap (85 % of the radii); the 3-star time follows the goal.
Notes: Player feedback (2026-12-30): "I can barely pass level 9 myself."

## T58: Portals on the long winding fields
Status: done
Files: src/logic/hazards.ts, src/logic/endless.ts, src/objects/Arena.ts, src/scenes/PlayScene.ts, tests/unit/hazards.test.ts, tests/unit/endless.test.ts
Depends: T57
Acceptance:
- The snake (round 6) and serpentine (round 9) have portals from their first round; the serpentine has 3 pairs, each its own colour.
- Endless keeps a winding field's portals on every difficulty.
Notes: Player feedback (2026-12-30): crossing round 9 took too long.

## T57: Trails and badge rewards
Status: done
Files: src/logic/cosmetics.ts, src/logic/progress.ts, src/logic/save.ts, src/objects/trails.ts, src/objects/Arena.ts, src/scenes/MenuScene.ts, src/scenes/PlayScene.ts, tests/unit/cosmetics.test.ts, tests/unit/storage.test.ts
Depends: T56
Acceptance:
- Six trails in a Shop Trails tab: three bought, three unlocked by badges (named on the Badges panel and in the badge pop).
- A worn trail draws behind the player in play; badge trails are owned for badges earned earlier; a broken or unowned trail is repaired to none.

## T56: Accessibility options
Status: done
Files: src/objects/access.ts, src/objects/Arena.ts, src/objects/Button.ts, src/objects/Hud.ts, src/objects/Effects.ts, src/objects/HintBubble.ts, src/logic/save.ts, src/scenes/MenuScene.ts, src/scenes/PlayScene.ts, tests/unit/storage.test.ts
Depends: T55
Acceptance:
- Settings has Colour-blind, Reduced motion and Bigger text toggles that persist and are repaired when broken.
- Colour-blind: orange timer warning and a spiked hunter ring. Reduced motion: no shake, crossfade, hazard motion or arrow pulse. Bigger text: HUD, banners and buttons 1.25x, labels fit their buttons.
- Settings fits at 960x540 (two columns), 360x640 and 844x390.

## T55: Hints for new things
Status: done
Files: src/logic/tutorial.ts, src/logic/fields.ts, src/scenes/PlayScene.ts, src/scenes/MenuScene.ts, tests/unit/tutorial.test.ts, tests/unit/fields.test.ts
Depends: T54
Acceptance:
- The first pad, mud and portal on a field, and the first winding path, each get a hint once, after the first move, pointed at the nearest hazard.
- The Shop's powers tab explains itself on the first visit only.
- Round intros no longer name new hazards; a reload does not show a seen hint again.
Notes: Boss twists stay in the boss intro (every boss round is an event), so no separate boss hints.

## T54: Race your best (daily)
Status: done
Files: src/logic/race.ts, src/logic/save.ts, src/objects/Arena.ts, src/scenes/PlayScene.ts, src/global.d.ts, tests/unit/race.test.ts
Depends: T53
Acceptance:
- Inputs pack to 3 characters each and back; a packed try re-simulates to the same checksum.
- The day's best try is saved (more catches replace it; another day's is replaced) and repaired when broken.
- A practice try shows a gold ghost following the best try, with "best M ▲/▼" in the HUD.

## T53: Endless mode with difficulty
Status: done
Files: src/logic/endless.ts, src/logic/sim.ts, src/logic/feel.ts, src/logic/save.ts, src/logic/stats.ts, src/logic/achievements.ts, src/logic/config.ts, src/scenes/MenuScene.ts, src/scenes/PlayScene.ts, src/global.d.ts, tests/unit/endless.test.ts, tests/unit/feel.test.ts
Depends: T52
Acceptance:
- The menu has an Endless button; its panel starts Easy, Normal or Hard and shows the best of each.
- The difficulty sets the loop (600/480/420), echo speed (3/4, 1, 5/4), hunter (from 8/5/3 at 80/100/120 %), hazards and coins; replays match.
- A run's catches are saved as the best per difficulty; checked at 960x540, 360x640 and 844x390.

## T52: Dash and Decoy powers
Status: done
Files: src/logic/powers.ts, src/logic/config.ts, src/logic/sim.ts, src/logic/save.ts, src/logic/stats.ts, src/logic/achievements.ts, src/objects/Arena.ts, src/objects/PowerButton.ts, src/scenes/MenuScene.ts, src/scenes/PlayScene.ts, tests/unit/*
Depends: T50
Acceptance:
- Dash moves the dot at DASH_SPEED for 30 ticks (steered, or the last way); replays match.
- Decoy: for 180 ticks the hunter chases where the decoy was left; it is drawn as a blinking copy.
- Both have Shop rows, icons, colours and stats; Full kit needs all six. A power charge never starts with Decoy.

## T51: Quiet intros, time-tier stars
Status: done
Files: src/logic/progress.ts, src/logic/config.ts, src/objects/Hud.ts, src/scenes/PlayScene.ts, src/global.d.ts, tests/unit/progress.test.ts
Depends: T50
Acceptance:
- The intro is "Round N" alone unless a boss twist or a new hazard has something to say; no goal or 3-star line.
- Stars by time: 1 for a clear, 2 within 1.5x par, 3 within par; a shield caps at 1; saved bests stay.
- The clear banner shows "Clear", "< X s", "< Y s" above the three stars, at 960x540 and 360x640.
Notes: Player feedback (2026-12-30).

## T50: Powers from 5 catches, hidden early
Status: done
Files: src/logic/sim.ts, src/logic/powers.ts, src/logic/config.ts, src/logic/share.ts, src/logic/tutorial.ts, src/objects/PowerButton.ts, src/scenes/PlayScene.ts, tests/unit/sim.test.ts, tests/unit/powers.test.ts
Depends: T49
Acceptance:
- Any 5 catches in a row (no time limit) earn a power; a death ends the streak; it waits while a power is held.
- Rounds 1 to 4 show no power button and spend no charge, unless a round from 5 on has been cleared; the daily always shows powers.
- The button's label reads "★ k/5"; the first-power tip says 5 stars.
Notes: Player feedback (2026-12-30).

## T49: Wiggly fields
Status: done
Files: scripts/gen-fields.mjs, src/logic/fieldTables.ts, src/logic/fields.ts, src/logic/chaser.ts, src/logic/sparks.ts, src/logic/hazards.ts, src/logic/config.ts, tests/unit/fields.test.ts, tests/unit/chaser.test.ts
Depends: T48
Acceptance:
- Two wavy-edged fields (blob, ripple) and two winding corridors (snake, serpentine) in a 9-round cycle; their points are generated integer tables, so rules never call sin or cos.
- The hunter follows a corridor's line round its bends when it cannot see you.
- On a corridor each spark is at most SPARK_MAX_WALK along it from the last, so it can be reached in a loop.
- Every new shape keeps its start, sparks, revive grid and hazards inside.
Notes: Player feedback (2026-12-30): "add some wigly fields" (both kinds).

## T48: Wide fields, bigger ghost, no track
Status: done
Files: src/logic/fields.ts, src/logic/config.ts, src/logic/chaser.ts, src/logic/sparks.ts, src/logic/safeSpot.ts, src/logic/hazards.ts, src/logic/vec.ts, src/objects/fieldOutlines.ts, src/objects/Arena.ts, src/objects/Backdrop.ts, src/objects/PowerButton.ts, tests/unit/*
Depends: T47
Acceptance:
- Fields are data (a polygon, or a corridor round a line) in a +-17 000 x +-10 000 box; the screen fits the box, so on a sideways phone or a wide window the field fills the width.
- Fields: oval, rect, hexagon, diamond, cross; the racetrack is gone. Boss rounds: drift on the oval, shrink on the rect, rush on the cross.
- Dot and ghost radius 370 (from 320), speed cap 140 (from 110); pads, drift and near misses scaled to match. Daily seed "echo-v3".
- Every shape keeps its start, sparks, revive grid and hazards inside; a bot clears rounds 1 to 3.
Notes: Player feedback (2026-12-30): "make the fields way bigger and the ghost a bit bigger"; "remove the round track field".

## T47: Clears wait for the player
Status: done
Files: src/scenes/PlayScene.ts, src/logic/config.ts
Depends: T45
Acceptance:
- A cleared round's banner stays up with Next round, Menu and Watch replay until one is chosen (Enter/Space: next, Esc: menu), after the usual 250 ms input lock.
- The next field fades in once Next round is chosen; a replay from the clear returns to the banner and its stars.
- The buttons fit at 960x540, 360x640 (stacked) and 844x390 (replay joins the row when it would fall off the bottom).
Notes: Player feedback (2026-12-30).

## T46: Pads push one way
Status: done
Files: src/logic/hazards.ts, src/logic/sim.ts, src/logic/config.ts, src/objects/Arena.ts, src/scenes/PlayScene.ts, tests/unit/hazards.test.ts, tests/unit/sim.test.ts
Depends: T43
Acceptance:
- Each pad has its own push direction (one of 8), the same on every try of a round, varying across rounds and between a round's pads.
- On a pad the move gets the push added: standing still is carried at PAD_PUSH, walking against it goes backwards, with it is capped at PAD_MAX_SPEED. The hunter is carried too; mud still slows.
- The chevrons point and slide the way the pad pushes.
Notes: Player feedback (2026-12-30): pads pointed right but sped you up in every direction.

## T45: Replay of your run
Status: done
Files: src/scenes/PlayScene.ts, src/logic/config.ts, src/global.d.ts
Depends: T44
Acceptance:
- A "Watch replay" button shows on the death choice (not with a shield offer) and under the stars of a clear.
- It re-simulates the attempt from its seed, options, inputs, revives and power uses at REPLAY_SPEED, ending on the same death or catch; a tap or key ends it early.
- Afterwards a death goes back to its choice with the banner and killer ring; a clear goes on to the next round. Nothing is paid or counted during a replay.
Notes: From the improvement plan (2026-12-29).

## T44: Boss rounds
Status: done
Files: src/logic/boss.ts, src/logic/sim.ts, src/logic/config.ts, src/logic/stats.ts, src/objects/Arena.ts, src/scenes/PlayScene.ts, src/scenes/MenuScene.ts, tests/unit/boss.test.ts, tests/unit/sim.test.ts
Depends: T43
Acceptance:
- `bossFor`: rounds 10, 20, 30 give drift, shrink, rush and then repeat; others none.
- Drift: the star moves every tick and stays inside; shrink: a dot left in the closing band dies by 'edge', stars sit inside the band's last line; rush: echo ages run 1.5x; boss runs replay exactly.
- The intro names the twist, a clear pays double coins, the band is drawn red with a bright line, a walls death has its own title and stat.
Notes: From the improvement plan (2026-12-29).

## T43: Field hazards
Status: done
Files: src/logic/hazards.ts, src/logic/sim.ts, src/logic/config.ts, src/objects/Arena.ts, src/scenes/PlayScene.ts, tests/unit/hazards.test.ts, tests/unit/sim.test.ts
Depends: T42
Acceptance:
- `hazardsFor(round, shape)`: none before 7, pads from 7, mud from 13, portals from 19; all inside their field, clear of the start and of each other.
- In the sim, pads and mud scale the move (and the hunter's speed); a portal moves the dot to its twin once until it walks off; the echo is harmless around the jump; stars stay clear of portals; runs with hazards replay exactly.
- The Arena draws pads (moving chevrons), mud (blots) and portals (spinning rings); a teleport pops; the first round of each hazard announces it.
Notes: From the improvement plan (2026-12-29).

## T42: Power upgrades in the Shop
Status: done
Files: src/logic/powers.ts, src/logic/sim.ts, src/logic/shop.ts, src/logic/progress.ts, src/logic/save.ts, src/logic/config.ts, src/objects/PowerButton.ts, src/scenes/MenuScene.ts, src/scenes/PlayScene.ts, tests/unit/powers.test.ts, tests/unit/sim.test.ts, tests/unit/shop.test.ts, tests/unit/storage.test.ts
Depends: T41
Acceptance:
- `powerTicks(power, level)` grows per level up to 3; each power use records its own length, so replays and the button's ring use it.
- `buyUpgrade` charges 60, 120, 200 and stops at the top; `buyCharge` sells up to 3 at 50; parseSave repairs levels and charges.
- RunOptions `powerLevels` and `startPower` replay exactly; a run holding its start power earns nothing from the streak until it is used.
- Rounds use the upgrade levels; with a charge, an attempt starts holding a random power and using it spends the charge. The Shop has a Powers tab with the lengths now and next.
Notes: From the improvement plan (2026-12-29).

## T41: Share daily result
Status: done
Files: src/logic/share.ts, src/scenes/PlayScene.ts, tests/unit/share.test.ts
Depends: T40
Acceptance:
- `shareText` gives the day, catches, streak, powers (when any), one square per catch ten to a line ending in the death mark, and the link.
- After a scored daily (not practice, not leaving mid-run) the choice shows Share, Practice, Menu; Share uses navigator.share where there is one, else copies to the clipboard and says so.
- Mission, badge and share pops sit at the top middle, clear of the banners.
Notes: From the improvement plan (2026-12-29).

## T40: Achievements
Status: done
Files: src/logic/achievements.ts, src/logic/save.ts, src/scenes/PlayScene.ts, src/scenes/MenuScene.ts, src/global.d.ts, tests/unit/achievements.test.ts, tests/unit/storage.test.ts
Depends: T39
Acceptance:
- 20 badges with unique ids; `newBadges` returns those reached and not yet earned; a fresh save earns none.
- Earned badges are saved by id (repaired in parseSave) and pay their coins once, with a pop, whenever stats are saved or a daily ends.
- The Menu's "Badges k/20" button opens a paged list (2 columns of 4 on wide screens, 1 of 5 on narrow) with progress bars.
Notes: From the improvement plan (2026-12-29).

## T39: Stats page
Status: done
Files: src/logic/stats.ts, src/logic/save.ts, src/scenes/PlayScene.ts, src/scenes/MenuScene.ts, src/global.d.ts, tests/unit/stats.test.ts
Depends: T38
Acceptance:
- `applyStats` adds counts and raises bests (same object when nothing changes); `parseStats` repairs every key to a whole number from 0.
- Play counts catches, Quick! and Close!, clears, deaths by cause, shields, each power, play ticks, dailies, most echoes, most stars in a run and the daily streak; they are saved at a clear, death, pause and on leaving.
- The Menu's Stats panel lists them (two columns on short wide screens); panels taller than the screen shrink to fit, and their buttons still work.
Notes: From the improvement plan (2026-12-29).

## T38: Phones play sideways
Status: done
Files: index.html, public/manifest.webmanifest, src/scenes/PlayScene.ts, src/objects/PowerButton.ts, src/global.d.ts
Depends: T37
Acceptance:
- A touch screen with a coarse pointer, taller than wide, in Play: the run pauses and the "Rotate your phone" cover shows; sideways it hides, and Resume plays on. Resume is refused while upright.
- Desktop windows, even narrow ones, are never covered; the manifest asks for landscape.
- In a short landscape screen the power button sits above the right resting stick.
Notes: From playtest feedback (2026-12-29).

## T37: Superpowers
Status: done
Files: src/logic/powers.ts, src/logic/sim.ts, src/logic/config.ts, src/logic/tutorial.ts, src/objects/PowerButton.ts, src/objects/Arena.ts, src/scenes/PlayScene.ts, src/global.d.ts, tests/unit/powers.test.ts, tests/unit/sim.test.ts, tests/unit/tutorial.test.ts
Depends: T36
Acceptance:
- 3 catches in a row under 240 ticks each earn one power (seeded); a slow catch or a revive ends the streak; one is held at a time.
- The button or Space uses it, only while playing; freeze holds every ghost still for 180 ticks, slow-mo halves their speed for 300, ghost walk stops ghost deaths for 180, magnet triples the pickup distance for 300.
- `simulate` replays power uses from their input indexes; a use with no power held is invalid. The golden checksum without powers is unchanged.
- The button shows streak pips, the ready power (pulsing, named) and the time left; frozen and slowed ghosts are tinted, the player shimmers in a ghost walk, the magnet shows its reach; a first-time hint explains it.
Notes: From playtest feedback (2026-12-29).

## T36: Touch joystick
Status: done
Files: src/logic/stick.ts, src/logic/config.ts, src/logic/tutorial.ts, src/objects/Controls.ts, src/objects/Joystick.ts, src/scenes/PlayScene.ts, tests/unit/stick.test.ts
Depends: T35
Acceptance:
- A finger down anywhere (not on a button) shows a joystick under it; its push moves the dot, from still in the dead zone to full speed at the rim; the base follows past the rim; lifting stops the dot.
- Touch screens show faint resting sticks in both bottom corners while playing; a mouse still drags as before; keys win over both.
Notes: From playtest feedback (2026-12-29): dragging the dot hid the view on phones.

## T35: Music volume
Status: done
Files: src/logic/save.ts, src/logic/config.ts, src/objects/Music.ts, src/scenes/MenuScene.ts, src/scenes/PlayScene.ts, tests/unit/storage.test.ts
Depends: T34
Acceptance:
- Settings has a "− Volume N% +" row in 10 % steps (0 to 100, default 70); it saves, survives a reload, and broken values are repaired.
- The music gain follows it at once, in the Menu and in Play; 0 % is silent.
Notes: From playtest feedback (2026-12-29).

## T34: Start on the first move
Status: done
Files: src/scenes/PlayScene.ts
Depends: T33
Acceptance:
- After the intro of every fresh run (rounds, daily, practice) the tick stays at 0 until the first non-zero input; "Move to start" and an arrow to the star show meanwhile (the first-time move hint instead on a new save's round 1).
- Revives and resuming from a pause do not wait.
Notes: From playtest feedback (2026-12-29).

## T33: Installable app (PWA)
Status: done
Files: public/manifest.webmanifest, public/sw.js, public/icons/*, scripts/make-icons.py, index.html, src/main.ts
Depends: T32
Acceptance:
- The build serves a manifest (standalone, relative start_url and scope) with 192, 512 and maskable 512 icons drawn by scripts/make-icons.py.
- The service worker registers in production only; the page is network-first, hashed assets and icons cache-first; old caches go on activate.
- After one online visit the game reloads and plays offline.
Notes: From the improvement plan (2026-12-29).

## T32: Daily missions
Status: done
Files: src/logic/missions.ts, src/logic/save.ts, src/logic/config.ts, src/scenes/PlayScene.ts, src/scenes/MenuScene.ts, src/global.d.ts, tests/unit/missions.test.ts, tests/unit/storage.test.ts
Depends: T31
Acceptance:
- `missionsFor(day)` picks 3 different missions per UTC day, the same every time; a new day starts them fresh; each completes and pays once.
- Play counts catches, Close! and Quick! pops, clears (3-star, round 5+ without a shield), the scored daily start, and hunter time (saved every 60 ticks and at the end of an attempt).
- The Menu shows "Missions k / 3" and a panel with progress bars; the save's missions are repaired in parseSave.
Notes: From the improvement plan (2026-12-29).

## T31: Music
Status: done
Files: src/logic/music.ts, src/logic/config.ts, src/objects/Music.ts, src/objects/Sfx.ts, src/scenes/PlayScene.ts, src/scenes/MenuScene.ts, src/global.d.ts, tests/unit/music.test.ts
Depends: T30
Acceptance:
- Music is generated (no files) on the Sfx's audio context with a lookahead scheduler; its layers and tempo follow the echo count (`layersFor`, tested).
- It plays in the Menu (calm) and in Play, stops while paused, toggled off or hidden, ducks on a death; `__GAME_STATE__.music` reports it.
Notes: From the improvement plan (2026-12-29). Volumes are untested by ear.

## T30: Settings panel
Status: done
Files: src/logic/save.ts, src/scenes/MenuScene.ts, src/global.d.ts, tests/unit/storage.test.ts
Depends: T29
Acceptance:
- The Menu's Settings button opens a panel with Sound, Music and Vibration toggles that are saved and survive a reload (`settings.music` defaults to on and is repaired in parseSave).
- Reset progress asks for a second tap within 3 s, then clears stars, coins, shields, cosmetics and the daily, keeping settings and seen hints.
Notes: From the improvement plan (2026-12-29).

## T29: First-time tutorial
Status: done
Files: src/logic/tutorial.ts, src/logic/save.ts, src/objects/HintBubble.ts, src/scenes/PlayScene.ts, tests/unit/tutorial.test.ts, tests/unit/storage.test.ts
Depends: T28
Acceptance:
- A fresh save's round 1 does not tick until the first move, with the move hint and an arrow to the star; the hint goes on the first move.
- The echo hint shows over the first echo after the first catch, and the hunter hint over the first hunter, each for about 3 s while play goes on.
- Each hint shows once per save (`seen`, repaired in parseSave); bubbles wrap to the screen width.
Notes: From the improvement plan (2026-12-29).

## T28: Who killed you and path hints
Status: done
Files: src/logic/sim.ts, src/logic/config.ts, src/objects/Arena.ts, src/scenes/PlayScene.ts, tests/unit/sim.test.ts
Depends: T27
Acceptance:
- On a death by a ghost, that ghost gets a red ring and its path shows as a red line fading over KILLER_PATH_MS; a hunter kill reads "Caught by the hunter".
- While the run is live (intro, play, pause) each replaying ghost shows HINT_TICKS / HINT_EVERY fading dots ahead of it; the hunter shows none; drawing allocates nothing per frame after the pool fills.
Notes: From the improvement plan (2026-12-29).

## T27: Pause
Status: done
Files: src/scenes/PlayScene.ts, src/global.d.ts
Depends: T26
Acceptance:
- The II button, Esc or P pause during the intro or play; nothing ticks while paused; Resume (button, Esc, P, Enter or Space) goes on from the same tick, the intro starts again.
- The pause offers Resume, Retry (R) and Menu; the scored daily offers Resume and Menu only.
- Losing focus or hiding the tab pauses; the listeners are removed when the scene shuts down.
Notes: From the improvement plan (2026-12-29).

## T26: Ghosts keep moving
Status: done
Files: src/logic/ghostTime.ts, src/logic/sim.ts, src/logic/fields.ts, src/logic/config.ts, src/scenes/PlayScene.ts, tests/unit/ghostTime.test.ts, tests/unit/sim.test.ts, tests/unit/chaser.test.ts, tests/unit/seed.test.ts
Depends: T25
Acceptance:
- Ghosts keep going through a catch and walk their path back and forth: no ghost moves more than one step a tick, ever.
- A new echo is harmless for 20 ticks after it appears; the hunter waits 20 ticks where it is picked and keeps its position through catches.
- One ring marks where the next echo will appear (none when it will be the hunter or in the goal loop); a death names the ghost that touched you.
- The racetrack moves to round 3 (then every 6th), so round 5 brings the hunter alone; the daily seed prefix is echo-v2.
Notes: From playtest feedback (2026-12-29).

## T25: Field shapes, the hunter and spawn rings
Status: done
Files: src/logic/fields.ts, src/logic/chaser.ts, src/logic/sim.ts, src/logic/sparks.ts, src/logic/safeSpot.ts, src/objects/fieldOutlines.ts, src/objects/Backdrop.ts, src/objects/Arena.ts, src/scenes/PlayScene.ts, tests/unit/fields.test.ts, tests/unit/chaser.test.ts
Depends: T24
Acceptance:
- Rounds cycle circle, square, hexagon, diamond, racetrack (with an infield), cross; the dot, sparks and revive spots stay inside; a blocked move slides along the edge; the circle keeps its old rule and golden checksum.
- From 5 ghosts one seeded ghost hunts the player at 60 / 70 / 80 % speed (5 / 10 / 15 ghosts), reaches a still target on every shape, and cannot catch a player who keeps moving.
- Dashed rings mark each replaying ghost's start; the hunter's start is unmarked and it is drawn dark over a red ring.
Notes: From playtest feedback (2026-12-28).

## T24: Death choice, visible 3-star time, ghost wording
Status: done
Files: src/scenes/PlayScene.ts, src/logic/config.ts, src/global.d.ts, tests/unit/progress.test.ts
Depends: T23
Acceptance:
- After any death (rounds, daily or practice) the game waits for a choice: Use shield (rounds, shield held, echoes on the field), Retry (Practice after the daily) or Menu; Enter, R/Space and Esc work, and input in the first 250 ms is ignored.
- Par is 4 s per catch; the intro shows "3 stars: finish in under X s" and the clear banner shows the time against it, or that a shield was used.
- The intro says echoes replay your moves (they do not chase); a missed spark reads "Time's up!"; `__GAME_STATE__.echoes` lists ghost positions for tests.
Notes: From playtest feedback (2026-12-28).

## T04: Draw ghosts with trails, look-ahead, phase-in and reappear markers
Status: open
Files: src/logic/ghostView.ts, src/objects/GhostLayer.ts, src/scenes/PlayScene.ts, tests/unit/ghostView.test.ts
Depends: T03
Acceptance:
- `isSolid(tick)` is false for ticks 0 to 19 and true for 20 to 479; `markersVisible(tick)` is true exactly for ticks 420 to 479; marker positions are the tick-0 positions of every ghost plus the round being recorded.
- `lookAhead(path, tick)` returns positions tick+1 to min(tick+20, 479) and never wraps into the next round.
- `alphaForAge(age)` = max(35, 90 - 3 × age) percent (age 0 gives 90, age 19 and older give 35); hue moves from cyan to violet over 20 rounds of age.
- Phase-in ghosts render as hollow rings and solid ghosts as filled circles; each ghost has a 12-tick trail that never draws a line across the round-start jump; markers render as 40 % rings.
- Each ghost gets its display objects once when it is added and reuses them every frame (pooled); the smoke test passes.
Notes: Reword before starting: since T16 markers, look-ahead and the next-spark preview are dropped (ghosts restart at different times), so T04 is trails and opacity by age only. GDD "Ghost readability" feature and tuning rows. The player dot is drawn above all ghosts. Since T14, phase-in ghosts are faded sheet ghosts rather than hollow rings, and since T15 the colour comes from the round theme: age shows as opacity only.

## T05: Add death, game over, fast restart and the HUD
Status: superseded by T18-T23 (retry under 1 s, storage safety, timer ring and vibration carried over)
Files: src/logic/result.ts, src/objects/Hud.ts, src/objects/GameOverPanel.ts, src/scenes/PlayScene.ts, tests/unit/result.test.ts
Depends: T04
Acceptance:
- `compareResults`: more rounds survived wins; equal rounds, lower spark ticks wins; dying in round 7 scores 6; spark ticks sum only completed rounds (unit tested).
- The HUD shows "Round N" and the score; a timer ring around the arena edge empties over 480 ticks and turns #ff4d6d during the last 120 ticks while the spark is uncollected.
- On death the simulation stops and the game-over panel shows the cause ("Touched your echo" or "Missed the spark"), rounds survived and spark ticks, with a Retry button.
- Retry (tap, Space or Enter) is accepted from 400 ms after death; from the Retry input to the first controllable tick takes under 1 s, without reloading textures.
- After death `__GAME_STATE__` has `alive: false` and `deathCause`; the smoke test passes.
Notes: Retry resets the run state in place rather than restarting the Phaser scene, to stay under 1 s. Reword before starting: since T13 a death retries the same round (game round = level, loop = 480 ticks), and score is the highest round cleared.

## T06: Save daily runs and rank local boards
Status: superseded by T18-T23 (retry under 1 s, storage safety, timer ring and vibration carried over)
Files: src/logic/boards.ts, src/logic/runCodec.ts, src/storage.ts, src/scenes/PlayScene.ts, src/objects/GameOverPanel.ts, tests/unit/boards.test.ts, tests/unit/runCodec.test.ts
Depends: T05
Acceptance:
- `runCodec` round-trips any capped input log; a 30-round log (14 400 ticks) encodes to under 64 KB; decoding garbage returns null.
- `boards` returns today's, this week's and all-time best with `compareResults`, using UTC `dayKey`/`weekKey`, and `attemptsUsed(day)` counts daily runs started that day (unit tested with fixed dates).
- Storage uses one localStorage key "echo.v1" holding { version, runs, replays, settings }; corrupt JSON, a wrong version or a quota error leaves an empty store and throws nothing.
- A daily attempt record is written when round 1 starts and updated at every round end and at death, so closing the tab mid-run keeps the attempt used with the rounds finished so far.
- Only the last 30 run records are kept; input logs (with seed and rules version) are kept only for today's best and the all-time best; practice runs are never stored.
- The game-over panel shows today's best and "New best today" or "New all-time best" when beaten; once 3 daily attempts are used, Retry starts a practice run.
Notes: Until T07 there is no menu: Play starts a daily attempt while attempts remain, otherwise practice. GDD "Modes and screens / Daily rules". Reword before starting (T06 to T08): what a daily attempt is now that a death retries the round is an open GDD question.

## T07: Add the menu with Daily, Practice and local boards
Status: superseded by T18-T23 (retry under 1 s, storage safety, timer ring and vibration carried over)
Files: src/scenes/MenuScene.ts, src/scenes/BootScene.ts, src/scenes/PlayScene.ts, src/objects/GameOverPanel.ts, src/main.ts, src/logic/seed.ts, tests/unit/seed.test.ts
Depends: T06
Acceptance:
- Boot goes to Menu; Menu sets `__GAME_READY__ = true` and `__GAME_STATE__ = { scene: 'Menu', attemptsLeft }`; the smoke test passes.
- The Daily button shows the UTC date and "N of 3 left"; with 0 left it is disabled and shows the time until the next UTC midnight (`msUntilUtcMidnight` unit tested).
- Practice starts a run with a random 32-bit seed from `crypto.getRandomValues`; Retry in practice draws a new seed; nothing is stored.
- Menu shows today's, this week's and all-time best (rounds and spark ticks) and the last 10 daily runs (date, rounds), with "-" when empty; the game-over panel gains a Menu button.
- The URL `?mode=practice&seed=123` starts Play directly with that seed, for scripted playthroughs.
Notes: After a daily death, Retry starts the next attempt if one is left; otherwise it reads "Practice".

## T08: Add the replay viewer for saved runs
Status: superseded by T18-T23 (retry under 1 s, storage safety, timer ring and vibration carried over)
Files: src/logic/replay.ts, src/scenes/PlayScene.ts, src/scenes/MenuScene.ts, tests/unit/replay.test.ts
Depends: T07
Acceptance:
- `verifyReplay(record)` re-simulates seed + decoded log and is ok only when rounds and spark ticks equal the stored ones; a tampered log reports a mismatch (unit tested).
- Menu shows Watch buttons for today's best and the all-time best when a saved log exists.
- Replay mode runs the Play scene from the log with controls disabled and the same ghosts, markers and HUD, labelled "Replay"; `__GAME_STATE__.mode` is "replay".
- Tap or F toggles 1x and 4x speed; Esc or a Back button returns to the menu; at the end the result shows and a tap returns to the menu.
- Replays never write to storage or use a daily attempt; a mismatch shows "Replay is from an older version" and does not play.
Notes: Same data drives play and replay (GDD "Exact rules": a run is seed + input log).

## T09: Add sound, vibration, screen shake and hit-stop
Status: superseded by T18-T23 (retry under 1 s, storage safety, timer ring and vibration carried over)
Files: src/objects/Sfx.ts, src/scenes/PlayScene.ts, src/scenes/MenuScene.ts, src/storage.ts, src/logic/config.ts, tests/unit/sfx.test.ts
Depends: T08
Acceptance:
- WebAudio-generated sounds, no audio files: spark pickup (80 ms sine blip), round start (40 ms click), warning beep every 30 ticks in the last 120 ticks while the spark is uncollected, ghost death (300 ms noise burst), missed spark (440 to 220 Hz over 400 ms).
- `sparkPitch(round)` is 660 Hz at round 1, one semitone higher per round, and 1 320 Hz from round 13 on (unit tested); with no AudioContext every sound call is a no-op without errors.
- Audio unlocks on the first pointer or key input; `navigator.vibrate(15)` on spark and `navigator.vibrate(120)` on death, only where supported and enabled, never in replay mode.
- On death: 100 ms hit-stop (simulation and drawing frozen), then a 250 ms camera shake at intensity 0.012, then the game-over panel; the 400 ms retry lock counts from death.
- Sound and vibration toggles on the Menu are saved in storage settings; the smoke test passes with 0 console errors.
Notes: Effects read sim events only and never change sim state. Since T17 the star, clear and death sounds exist (src/objects/Sfx.ts); T09 adds the round-start click, warning beeps, vibration, shake, hit-stop and the toggles.

## T10: Add the balance-sim script and centralise tuning
Status: open
Files: src/logic/bots.ts, src/logic/config.ts, tests/unit/bots.test.ts, tests/unit/purity.test.ts, tests/sim/balance.sim.ts, package.json, vite.config.ts, docs/reports/balance.md, docs/decisions.md
Depends: T09
Acceptance:
- `parkBot` and `moverBot` return one capped input per tick from the run state only, choosing among a fixed 16-entry integer direction table (no `Math.sin`/`Math.cos`); the same seed gives the same result (unit tested on 5 seeds).
- Both bots dash to the spark with the same ghost avoidance; after collecting, the park bot stands still and the mover bot heads toward the next-spark preview while avoiding solid ghosts and the reappear markers.
- `npm run sim` plays both bots on 200 seeds and writes docs/reports/balance.md with median, p90 and max rounds per bot; the default `npm test` does not run the 200-seed sim.
- The park bot's median is not above the mover bot's median; if it is, knobs in config.ts are tuned (round length 480 to 360 first) and the change is logged in docs/decisions.md.
- `purity.test.ts` fails if any file in src/logic imports Phaser or uses `Math.random`, `Math.sin`, `Math.cos` or `Date.now`; scenes and objects take every tuning value from config.ts.
Notes: Run the sim through Vitest with a separate include (e.g. `vitest run --dir tests/sim`) so TypeScript imports need no new dependency. The human target of round 15 to 30 is checked by playtest; record the sim numbers next to it.

## T11: Make 20+ ghosts readable and play well on phones
Status: open
Files: src/logic/layout.ts, src/objects/GhostLayer.ts, src/objects/Hud.ts, src/objects/Controls.ts, src/scenes/PlayScene.ts, index.html, tests/unit/layout.test.ts
Depends: T10
Acceptance:
- `arenaLayout(width, height)` gives a diameter of 92 % of min(width, height - 56) and keeps the arena fully on screen without touching the HUD band at 360x640, 390x844, 844x390 and 1920x1080 (unit tested); resizing or rotating mid-run rescales without changing sim positions.
- `?mode=practice&seed=123&debugGhosts=25` starts at round 26 with 25 ghosts taken from a mover-bot run on that seed; in a 360x640 screenshot every ghost is drawn at 35 % opacity or more and the player dot is drawn above all ghosts.
- On a phone browser the page does not scroll, zoom or pull-to-refresh during a drag (canvas `touch-action: none`, viewport without user scaling); a second finger is ignored; `pointercancel` or leaving the canvas counts as lifting the finger.
- When the tab or app is hidden, the simulation pauses with "Tap to resume"; no ticks run while hidden, and the drag starts fresh on resume.
- With 30 ghosts at 1920x1080 in headless Chromium, the average frame time over 5 s stays under 16.7 ms; the smoke test passes.
Notes: Dot is drawn 1.6x its hitbox (config knob), ghosts exactly at hitbox size (decisions.md, 2026-12-28). Report readability findings in docs/reports/ if a design change is needed.

## T12: Allocation-free ghost checks and a tick-479 pickup test
Status: done (in T16; the golden checksum was re-recorded for the new rules)
Files: src/logic/sim.ts, tests/unit/sim.test.ts
Depends: T01
Acceptance:
- Ghost collision reads the stored Int32Array paths directly: no closure or `{x, y}` object is created per ghost per tick in `step`.
- A new test collects the spark on tick 479 and expects the round to end normally with `sparkTicks` 479 (spark check happens before the round-end check).
- A test checks that `ghostPosition(i, tick, out)` fills and returns the same `out` object (from the T03 review).
- The golden checksum test still passes unchanged.
Notes: From the T01 code review (nice-to-have). Do after T10 if the balance sim is slow; otherwise any time.
