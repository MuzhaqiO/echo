// Trails behind the player ghost (Shop, Trails tab): drawn into a Graphics every frame from a
// short list of recent screen positions, so nothing is created while playing.
import Phaser from 'phaser';

export interface TrailPoint {
  x: number;
  y: number;
}

const SPARKLE = [0xffffff, 0xfff3a0] as const;
const BUBBLE = 0xbfe9ff;
const FLAME_NEW = 0xffd23f;
const FLAME_OLD = 0xff4500;
const STAR = 0xffd54a;
const COMET = 0xcfe8ff;

/**
 * Draws trail `id` along `points` (oldest first) for a ghost `sizePx` across. `timeMs` only
 * twinkles and shifts colours; `still` (reduced motion) holds them.
 */
export function drawTrail(
  g: Phaser.GameObjects.Graphics,
  id: string,
  points: readonly TrailPoint[],
  sizePx: number,
  timeMs: number,
  still: boolean,
  alpha = 1,
  /** Draw only the first this many points. */
  count = points.length,
): void {
  const n = Math.min(count, points.length);
  if (n === 0) return;
  for (let i = 0; i < n; i++) {
    const p = points[i]!; // i is below the length
    // 0 for the oldest point, near 1 for the newest.
    const t = (i + 1) / (n + 1);
    if (id === 'sparkle') {
      const twinkle = still ? 1 : 0.6 + 0.4 * Math.sin(timeMs * 0.02 + i * 1.3);
      g.fillStyle(SPARKLE[i % 2] ?? 0xffffff, alpha * t * twinkle).fillCircle(p.x, p.y, sizePx * 0.08 * (0.6 + 0.4 * t));
    } else if (id === 'bubbles') {
      g.lineStyle(2, BUBBLE, alpha * t * 0.85).strokeCircle(p.x, p.y, sizePx * (0.05 + 0.13 * (1 - t)));
    } else if (id === 'flames') {
      const colour = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.ValueToColor(FLAME_OLD),
        Phaser.Display.Color.ValueToColor(FLAME_NEW),
        100,
        Math.round(t * 100),
      );
      g.fillStyle(Phaser.Display.Color.GetColor(colour.r, colour.g, colour.b), alpha * (0.45 + 0.5 * t)).fillCircle(p.x, p.y, sizePx * 0.24 * t);
    } else if (id === 'stars') {
      const r = sizePx * 0.12 * t;
      g.fillStyle(STAR, alpha * 0.9 * t);
      g.fillTriangle(p.x - r, p.y, p.x + r, p.y, p.x, p.y - r * 1.6);
      g.fillTriangle(p.x - r, p.y, p.x + r, p.y, p.x, p.y + r * 1.6);
    } else if (id === 'rainbow') {
      const hue = (i / n + (still ? 0 : timeMs * 0.0003)) % 1;
      g.fillStyle(Phaser.Display.Color.HSVToRGB(hue, 0.75, 1).color, alpha * 0.75 * t).fillCircle(p.x, p.y, sizePx * 0.16);
    } else if (id === 'comet' && i > 0) {
      const q = points[i - 1]!; // i - 1 is at least 0
      g.lineStyle(Math.max(1, sizePx * 0.34 * t), COMET, alpha * 0.8 * t).lineBetween(q.x, q.y, p.x, p.y);
    }
  }
}

/** A trail's Shop preview: a straight trail from `fromX` to `toX` at `y`. */
export function drawTrailPreview(g: Phaser.GameObjects.Graphics, id: string, fromX: number, toX: number, y: number, alpha: number): void {
  const points: TrailPoint[] = [];
  const count = 9;
  for (let i = 0; i < count; i++) points.push({ x: fromX + ((toX - fromX) * i) / (count - 1), y: y + Math.sin(i * 0.9) * 3 });
  drawTrail(g, id, points, 44, 0, true, alpha);
}
