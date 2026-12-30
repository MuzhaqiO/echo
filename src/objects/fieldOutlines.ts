// Field outlines for drawing (floats, sin and cos are fine here: no rule depends on them).
import Phaser from 'phaser';
import { FIELDS, type FieldShape } from '../logic/fields';
import type { Vec } from '../logic/vec';

/** Outline points are at most this far apart, so a long edge still has points along it. */
const MAX_STEP = 1_200;
/** Points on each half circle of a corridor's round end. */
const CAP_STEPS = 24;

/**
 * The field's edge as a closed outline in arena units, `inset` inside it (negative: outside),
 * clockwise on screen from the top middle. (One outline; a list, so holes could join later.)
 */
export function fieldOutlines(shape: FieldShape, inset: number): Vec[][] {
  const field = FIELDS[shape];
  const raw = field.kind === 'poly' ? offsetPolygon(field.points, inset) : corridorOutline(field.points, field.half - inset);
  return [fromTop(clockwise(densify(raw)))];
}

interface Point {
  x: number;
  y: number;
}

/** Unit normal pointing left of a -> b (on screen, y down: that is the inside of a clockwise outline). */
function leftNormal(a: Vec, b: Vec): Point {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.y - a.y) / length, y: -(b.x - a.x) / length };
}

/** Twice the signed area: positive when clockwise on screen. */
function signedArea(points: readonly Vec[]): number {
  let total = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length] ?? p;
    total += p.x * q.y - q.x * p.y;
  });
  return total;
}

function clockwise(points: Point[]): Point[] {
  return signedArea(points) < 0 ? points.reverse() : points;
}

/** A polygon moved `inset` inward along its edges, corners mitred (capped for sharp ones). */
function offsetPolygon(points: readonly Vec[], inset: number): Point[] {
  const ring = signedArea(points) >= 0 ? [...points] : [...points].reverse();
  const n = ring.length;
  return ring.map((p, i) => {
    const prev = ring[(i + n - 1) % n] ?? p;
    const next = ring[(i + 1) % n] ?? p;
    // Inward: right of each edge for a clockwise ring on screen.
    const a = leftNormal(prev, p);
    const b = leftNormal(p, next);
    const nx = -(a.x + b.x);
    const ny = -(a.y + b.y);
    const dot = a.x * b.x + a.y * b.y;
    const scale = inset / Math.max(0.25, 1 + dot);
    return { x: p.x + nx * scale, y: p.y + ny * scale };
  });
}

/** Everything within `reach` of a line: one side, a round end, the other side back, a round end. */
function corridorOutline(points: readonly Vec[], reach: number): Point[] {
  const r = Math.max(0, reach);
  const n = points.length;
  const side = (sign: number): Point[] =>
    points.map((p, i) => {
      const a = leftNormal(points[Math.max(0, i - 1)] ?? p, points[Math.max(1, i)] ?? p);
      const b = leftNormal(points[Math.min(n - 2, i)] ?? p, points[Math.min(n - 1, i + 1)] ?? p);
      const nx = a.x + b.x;
      const ny = a.y + b.y;
      const dot = a.x * b.x + a.y * b.y;
      const scale = (sign * r) / Math.max(0.25, 1 + dot);
      return { x: p.x + nx * scale, y: p.y + ny * scale };
    });
  const cap = (at: Vec, from: Point): Point[] => {
    const start = Math.atan2(from.y, from.x);
    return Array.from({ length: CAP_STEPS - 1 }, (_, k) => {
      const angle = start + (Math.PI * (k + 1)) / CAP_STEPS;
      return { x: at.x + Math.cos(angle) * r, y: at.y + Math.sin(angle) * r };
    });
  };
  const first = points[0] ?? { x: 0, y: 0 };
  const last = points[n - 1] ?? first;
  const endNormal = leftNormal(points[n - 2] ?? first, last);
  const startNormal = leftNormal(first, points[1] ?? first);
  return [
    ...side(1),
    ...cap(last, endNormal),
    ...side(-1).reverse(),
    ...cap(first, { x: -startNormal.x, y: -startNormal.y }),
  ];
}

/** Extra points along long edges. */
function densify(points: readonly Point[]): Point[] {
  const out: Point[] = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length] ?? p;
    const steps = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / MAX_STEP));
    for (let k = 0; k < steps; k++) out.push({ x: p.x + ((q.x - p.x) * k) / steps, y: p.y + ((q.y - p.y) * k) / steps });
  });
  return out;
}

/** The same outline starting at its point nearest the top middle. */
function fromTop(points: Point[]): Point[] {
  let best = 0;
  let bestScore = Infinity;
  points.forEach((p, i) => {
    const score = Math.abs(p.x) * 4 + p.y;
    if (score < bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return [...points.slice(best), ...points.slice(0, best)];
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
