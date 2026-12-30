# Decisions
One line per decision: date, decision, reason.

- 2026-12-28: A daily attempt counts as soon as round 1 starts (closing the tab still uses it). Reason: no free retries by quitting.
- 2026-12-28: Practice retry uses a new random seed. Reason: variety; route learning is what the daily is for.
- 2026-12-28: The player dot is drawn 1.6x its hitbox; ghosts are drawn exactly at hitbox size. Reason: readable on a 360 px phone while every visible ghost overlap is a real hit.
- 2026-12-28: A game round is a level: round N starts from 0 (dot at the centre, no ghosts) and is cleared by surviving one loop with N ghosts. The 480-tick period is a loop. Reason: user request; short goals and a fresh start every round.
- 2026-12-28: A death retries the same round from 0 ghosts; score is the highest round cleared. Reason: user choice, no long replays of early rounds.
- 2026-12-28: Ghosts are drawn as sheet ghosts that fit the hitbox circle; the player is the same ghost, coloured and 1.6x. Reason: user asked for real ghosts; same shape keeps "a ghost is you".
- 2026-12-28: A loop ends the moment its spark is picked up, and the new ghost appears then. Ghosts with shorter paths replay them again from the start, harmless for 20 ticks after each restart. Reason: user found waiting out the 8 s loop too slow; looping keeps every ghost moving.
- 2026-12-28: The next spark is not shown. Reason: user request. Reappear markers and look-ahead are dropped with it, as ghosts now restart at different times.
- 2026-12-28: Ghosts are drawn 1.6x their hitbox, as big as the player; grazing an edge is forgiven. Replaces the hitbox-size rule above. Reason: user wanted bigger ghosts without a harder game.
- 2026-12-28: Progress is saved per round; the game never sends you back to round 1, and cleared rounds can be replayed from round select. Reason: user request.
- 2026-12-28: Each round earns 1 to 3 stars (clear, no shield, under par) and coins. Reason: user picked stars per round to give replay goals.
- 2026-12-28: A shield revives the player on the spot, at a deterministic safe point with 90 grace ticks, keeping all ghosts. One is free every 5 rounds; more cost coins. Reason: user request; softens deaths at high rounds without resetting them.
- 2026-12-28: The daily is one scored endless run per UTC day with a streak, no shields; practice on it is unscored. Replaces the 3-attempt plan. Reason: user choice.
- 2026-12-28: Colours and hats are bought with coins or unlocked by total stars (moved off the cut list). Reason: user picked cosmetics as a long-term goal.
- 2026-12-28: Rounds use a fixed campaign seed (CAMPAIGN_SEED) instead of the daily seed, so round N has the same sparks every day and for everyone. Reason: saved stars per round must mean the same round.
- 2026-12-28: A ghost that replays a revive teleport is harmless for 20 ticks after the jump, like after a restart. Reason: code review; a death must always be readable.
- 2026-12-28: A death never restarts on its own: the player picks Retry or Menu (or a shield). Par for 3 stars is 4 s per catch and is shown up front. Reason: playtest feedback; 2 stars on a clean round 1 felt unfair because the target was hidden.
- 2026-12-28: Fields change shape by round (racetrack every 6th) and one ghost hunts the player once 5 are out. User choices: the hunter is picked once (same ghost all round), speed 60 % / 70 % from 10 ghosts / 80 % from 15. Rings mark replaying ghosts' starts, not the hunter's. The circle and runs without a hunter keep the old rules, so old checksums stay valid.
- 2026-12-29: Ghosts no longer reset to their start on a catch: they live in run time and walk their path forward and back (user's choice: never teleport). The ring now marks the next echo's spot only. The racetrack moved to round 3 so the hunter (round 5) comes alone. Daily seed bumped to echo-v2 and the golden checksum re-recorded, since the rule changed.
- 2026-12-29: PWA by hand (no plugin): network-first page so releases show at once, cache-first hashed assets. Icons drawn by a committed Pillow script.
- 2026-12-29: Touch steers a floating joystick (anywhere, both thumbs), the mouse keeps the relative drag: a cursor hides nothing, and the drag stays precise on PC.
- 2026-12-29: Powers live in the sim. Freeze and slow-mo are windows of lost ghost time, so a ghost's frame stays a pure function of time (hints, the killer path and the revive look-ahead keep working). The streak threshold is 4 s, not the 1.5 s Quick! pop.
- 2026-12-29: Phones must play sideways via a cover plus pause, not fullscreen and an orientation lock: browsers allow the lock only in fullscreen (never on iOS), and a surprise fullscreen is jarring. The installed app asks for landscape in its manifest.
- 2026-12-29: Power upgrades and charges apply to rounds only, so the shared daily stays the same for everyone. A charge is spent only when its power is used, so retries don't waste it.
- 2026-12-29: The replay re-simulates the attempt from its inputs instead of recording positions: the sim is deterministic, so it costs nothing to keep and is exact.
- 2026-12-30: Pads push (add a vector) instead of scaling speed: the push (130) beats top speed (110) so going against one is pushed back, as asked; the direction is hashed from round and pad index so retries and replays match.
- 2026-12-30: Fields became data (polygon or corridor) in a wide 34 000 x 20 000 box. Distances to edges use plain float math on integer points: IEEE results are the same every run, so replays stay exact. The circle's exact projection rule went with the circle; every field now slides.
- 2026-12-30: Wiggly field shapes are generated once (scripts/gen-fields.mjs) into committed integer tables rather than computed with sin at load: Math.sin may differ in the last bit between browsers, and rules must give every player the same field.
- 2026-12-30: The power streak counts any catch (5 in a row), as asked; a powerStreak run option keeps the 3-catch power tests' hand-placed paths. Powers stay out of rounds 1 to 4 (which cannot hold 5 catches) until a round from 5 on is cleared.

## 2026-12-30 New powers append to POWERS
Dash and Decoy go at the end of POWERS so saved power uses, picks by index and the checksum keep their meaning. Decoy is not a start power: at a round's start there is no hunter to fool.

## 2026-12-30 Difficulty is for Endless only
The player asked that the difficulty choice not touch the campaign. Rounds and the daily leave `RunOptions.difficulty` out, so their loop length, echoes, hunter and checksums stay exactly as before. Endless borrows rounds 21-29 for its fields: one of each shape, none a boss.

## 2026-12-30 Rounds get harder slowly
Round N needing N echoes made round 9 too hard for the player. Goals now rise to 25 at round 50 and stop; later rounds get harder through hazards and bosses. The bodies shrink as the goal grows, so a crowded field still leaves room, and hits need a real overlap (85 %). The daily and Endless keep radius 370 so their scores stay comparable.

## 2026-12-30 Accounts on Firebase, local first
Echo moves to Firebase: Hosting serves it, Authentication signs players in (anonymous guests now; email later links to the same account, keeping its id and progress) and Firestore keeps one private document per player, users/{uid}. The device's save stays the one played: the account's copy is read once at start, the newer copy wins (never an empty one over progress), and changes are written 4 s after the last one and when the page is hidden. The save is stored as a JSON string because Firestore forbids nested arrays. Profiles are private for now: rules let each player read and write only their own. Firebase loads lazily, and without a project configured the game saves on the device only, as before.

## 2026-12-30 A fixed joystick on one side
The floating joystick (under the thumb anywhere) becomes a fixed one in a bottom corner, steered from its half of the screen, with the power button on the other side. Reason: user request after playing on a phone; fixed controls are easier to find by feel. "Left-handed" becomes "Joystick on right", which swaps the sides; it keeps the saved key, so players who had it on keep the power button on the left.

## 2026-12-30 The joystick floats on its half; the ghost can be dragged
Replaces the fixed joystick above: the user meant "only on one side", not "in one place". The joystick floats under the thumb again, but only on its half of the screen; a finger on the ghost drags it instead (on either half), as a mouse does. Reason: user request; dragging is the most direct control, the stick keeps the view clear.

## 2026-12-30 Open tabs pick up new releases
Phones keep a tab's old code running for days, so a playtest can report bugs already fixed (T87 tested as T86). The page compares its entry script with the server's when it comes back into view and every 5 minutes, and reloads between rounds when they differ. Settings shows the version so a report says which build it was.

## 2026-12-30 No crossfade between rounds
The next round's field used to fade in over 600 ms after a clear; now it replaces the old one at once. Reason: user feedback, the slow fade looked like lag.
