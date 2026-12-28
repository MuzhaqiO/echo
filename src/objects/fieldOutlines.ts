// Field outlines for drawing (sin and cos are fine here: no rule depends on them).
import Phaser from 'phaser';
import { ARENA_RADIUS } from '../logic/config';
import {
  CROSS_ARM_HALF_WIDTH,
  CROSS_ARM_REACH,
  DIAMOND_REACH,
  HEX_APOTHEM,
  SQUARE_HALF,
  TRACK_HALF_STRAIGHT,
  TRACK_INNER,
  TRACK_OUTER,
  type FieldShape,
} from '../logic/fields';
import type { Vec } from '../logic/vec';

/**
 * The field's edges as closed outlines in arena units, `inset` inside them (negative: outside),
 * clockwise on screen from the top. The track has two: the outer edge, then the infield's.
 */
export function fieldOutlines(shape: FieldShape, inset: number): Vec[][] {
  const arc = (cx: number, cy: number, r: number, from: number, to: number, steps: number): Vec[] =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const angle = from + ((to - from) * i) / steps;
      return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
    });
  const half = Math.PI / 2;
  switch (shape) {
    case 'circle':
      return [arc(0, 0, ARENA_RADIUS - inset, -half, Math.PI * 1.5, 96).slice(0, -1)];
    case 'square': {
      const s = SQUARE_HALF - inset;
      return [[{ x: 0, y: -s }, { x: s, y: -s }, { x: s, y: s }, { x: -s, y: s }, { x: -s, y: -s }]];
    }
    case 'diamond': {
      const d = DIAMOND_REACH - inset * Math.SQRT2;
      return [[{ x: 0, y: -d }, { x: d, y: 0 }, { x: 0, y: d }, { x: -d, y: 0 }]];
    }
    case 'hexagon': {
      const a = HEX_APOTHEM - inset;
      const r = a / (Math.sqrt(3) / 2);
      return [[{ x: 0, y: -a }, { x: r / 2, y: -a }, { x: r, y: 0 }, { x: r / 2, y: a }, { x: -r / 2, y: a }, { x: -r, y: 0 }, { x: -r / 2, y: -a }]];
    }
    case 'cross': {
      const w = CROSS_ARM_HALF_WIDTH - inset;
      const l = CROSS_ARM_REACH - inset;
      return [
        [
          { x: 0, y: -l }, { x: w, y: -l }, { x: w, y: -w }, { x: l, y: -w }, { x: l, y: w }, { x: w, y: w },
          { x: w, y: l }, { x: -w, y: l }, { x: -w, y: w }, { x: -l, y: w }, { x: -l, y: -w }, { x: -w, y: -w }, { x: -w, y: -l },
        ],
      ];
    }
    case 'track': {
      const stadium = (r: number): Vec[] => [
        { x: 0, y: -r },
        ...arc(TRACK_HALF_STRAIGHT, 0, r, -half, half, 24),
        ...arc(-TRACK_HALF_STRAIGHT, 0, r, half, Math.PI * 1.5, 24),
      ];
      return [stadium(TRACK_OUTER - inset), stadium(Math.max(0, TRACK_INNER + inset))];
    }
  }
}

/** A field's outlines on screen: arena units scaled by `pxPerUnit` around (cx, cy). */
export function outlinesPx(shape: FieldShape, inset: number, cx: number, cy: number, pxPerUnit: number): Phaser.Math.Vector2[][] {
  return fieldOutlines(shape, inset).map((outline) => outline.map((p) => new Phaser.Math.Vector2(cx + p.x * pxPerUnit, cy + p.y * pxPerUnit)));
}

/** Length of a closed outline. */
export function perimeter(points: readonly Vec[]): number {
  let total = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length] ?? p;
    total += Math.hypot(q.x - p.x, q.y - p.y);
  });
  return total;
}

/**
 * The first `share` (0 to 1) of a closed outline, from its first point on, as an open line.
 */
export function partOfOutline(points: readonly Phaser.Math.Vector2[], share: number, out: Phaser.Math.Vector2[]): Phaser.Math.Vector2[] {
  out.length = 0;
  const first = points[0];
  if (!first || share <= 0) return out;
  let left = perimeter(points) * Math.min(1, share);
  out.push(first);
  for (let i = 0; i < points.length; i++) {
    const p = points[i] ?? first;
    const q = points[(i + 1) % points.length] ?? first;
    const length = Math.hypot(q.x - p.x, q.y - p.y);
    if (length >= left) {
      const t = length === 0 ? 0 : left / length;
      out.push(new Phaser.Math.Vector2(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t));
      return out;
    }
    out.push(q);
    left -= length;
  }
  return out;
}

/** Calls `visit` every `spacing` along a closed outline, with the outward normal there (for a clockwise outline). */
export function alongOutline(points: readonly Vec[], spacing: number, visit: (x: number, y: number, nx: number, ny: number) => void): void {
  let carry = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length] ?? p;
    const length = Math.hypot(q.x - p.x, q.y - p.y);
    if (length === 0) return;
    const ux = (q.x - p.x) / length;
    const uy = (q.y - p.y) / length;
    for (let d = carry; d < length; d += spacing) visit(p.x + ux * d, p.y + uy * d, uy, -ux);
    carry = (((carry - length) % spacing) + spacing) % spacing;
  });
}
