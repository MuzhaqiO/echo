# Echo (Phaser 4, TypeScript, Vite)
Every round, a ghost of your previous round joins the arena. Touch any past version of yourself and you die. Live at https://muzhaqio.github.io/echo/

## Commands
Dev server: npm run dev · Tests: use the web-testing skill (`bash ~/.claude/skills/web-testing/scripts/run_tests.sh`) · Pushing to main deploys

## Map
src/logic pure rules, no Phaser · src/scenes one file per scene · src/objects game objects · tests/unit, tests/smoke

## State
Design docs/GDD.md · Tasks docs/tasks.md · Progress docs/progress.md · Decisions docs/decisions.md · Snags docs/friction.md

## Rules
Strict TypeScript. Phaser 4 APIs only (see the phaser-ts skill). Never edit dist/ or node_modules/.
One task per commit, message `task <id>: <title>`. Game rules live in src/logic and have unit tests.
The first playable scene sets window.__GAME_READY__ = true; the smoke test waits for it.
