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
