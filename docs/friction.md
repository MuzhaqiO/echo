# Friction
One line per snag: what happened, which agent, which skill was missing.

- 2026-12-28: next_task.py crashed on a non-ASCII character (Windows code page); producer; fixed in kit (UTF-8 stdout).
- 2026-12-28: T03 needed a review round for per-frame allocations in draw(); gameplay-programmer; phaser-ts could say 'reuse view objects in draw(), no closures per frame' more strongly.
