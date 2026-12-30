// The field behind the arena: drawn once per round and on resize, baked into a texture.
import Phaser from 'phaser';
import { ARENA_RADIUS, FIELD_HALF_W } from '../logic/config';
import { insideField, type FieldShape } from '../logic/fields';
import { themeIndex } from '../logic/rounds';
import { alongOutline, outlinesPx } from './fieldOutlines';
import { THEMES, type Decor, type Theme } from './themes';

type Slot = 0 | 1;
const DEPTH = -10;
/** Screen area per item, in px², outside the arena: smaller is denser. */
const PATCH_AREA = 9_000;
const MARK_AREA = 900;
const DECOR_AREA = 2_200;
/** Decor inside the arena is sparse and faint, so ghosts stay easy to see. */
const FLOOR_DECOR_AREA = 14_000;
const FLOOR_DECOR_ALPHA = 0.35;

export function themeFor(round: number): Theme {
  // themeIndex is always inside the table.
  return THEMES[themeIndex(round, THEMES.length)]!;
}

interface Geometry {
  readonly width: number;
  readonly height: number;
  readonly cx: number;
  readonly cy: number;
  /** Arena radius in px. */
  readonly r: number;
}

export class Backdrop {
  private readonly images: [Phaser.GameObjects.Image, Phaser.GameObjects.Image];
  /** Index into keys and images of the backdrop on show. */
  private front: Slot = 0;
  private round = 0;
  private shape: FieldShape = 'oval';
  private geometry: Geometry = { width: 0, height: 0, cx: 0, cy: 0, r: 0 };
  private fade: Phaser.Tweens.Tween | null = null;
  private readonly g: Phaser.GameObjects.Graphics;
  /** Texture keys per slot, owned by this scene: another scene's shutdown never removes them. */
  private readonly keys: readonly [string, string];

  constructor(private readonly scene: Phaser.Scene) {
    this.g = scene.make.graphics();
    const owner = scene.sys.settings.key;
    this.keys = [`${owner}-backdrop-a`, `${owner}-backdrop-b`];
    this.images = [this.makeImage(), this.makeImage()];
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.g.destroy();
      for (const key of this.keys) if (scene.textures.exists(key)) scene.textures.remove(key);
    });
  }

  /** Redraws the current round's field for a new screen size. */
  layout(geometry: Geometry): void {
    this.geometry = geometry;
    if (this.round === 0) return;
    this.stopFade();
    this.paint(this.front, this.round, this.shape);
  }

  /** Shows a round's field in a shape, crossfading over `fadeMs` (0: at once). The same again: nothing to do. */
  show(round: number, fadeMs: number, shape: FieldShape = 'oval'): void {
    if (round === this.round && shape === this.shape) return;
    this.round = round;
    this.shape = shape;
    this.stopFade();
    if (fadeMs <= 0) {
      this.paint(this.front, round, shape);
      return;
    }
    const back: Slot = this.front === 0 ? 1 : 0;
    this.paint(back, round, shape);
    const incoming = this.images[back];
    const outgoing = this.images[this.front];
    incoming.setDepth(DEPTH + 1).setAlpha(0).setVisible(true);
    outgoing.setDepth(DEPTH);
    this.front = back;
    this.fade = this.scene.tweens.add({
      targets: incoming,
      alpha: 1,
      duration: fadeMs,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        outgoing.setVisible(false);
        this.fade = null;
      },
    });
  }

  private makeImage(): Phaser.GameObjects.Image {
    return this.scene.add.image(0, 0, '__WHITE').setOrigin(0, 0).setDepth(DEPTH).setVisible(false);
  }

  private stopFade(): void {
    if (this.fade) {
      this.fade.stop();
      this.fade = null;
    }
    for (const [i, image] of this.images.entries()) {
      image.setAlpha(1).setDepth(DEPTH).setVisible(i === this.front);
    }
  }

  /** Bakes round `round`'s field into texture `slot` and shows it on that slot's image. */
  private paint(slot: Slot, round: number, shape: FieldShape): void {
    const { width, height } = this.geometry;
    const key = this.keys[slot];
    const image = this.images[slot];
    if (width < 1 || height < 1) return;
    const theme = themeFor(round);
    // Same round, same field: decorations come from a generator seeded by the round.
    const rnd = new Phaser.Math.RandomDataGenerator([`echo-field-${round}`]);
    this.g.clear();
    drawField(this.g, theme, this.geometry, rnd, shape);
    // generateTexture draws onto an existing canvas texture without clearing it.
    if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    this.g.generateTexture(key, Math.ceil(width), Math.ceil(height));
    image.setTexture(key).setPosition(0, 0).setVisible(true);
  }
}

function drawField(
  g: Phaser.GameObjects.Graphics,
  theme: Theme,
  at: Geometry,
  rnd: Phaser.Math.RandomDataGenerator,
  shape: FieldShape,
): void {
  const { width, height, cx, cy, r } = at;
  const unit = Math.max(0.6, Math.min(width, height) / 600);
  const edgeWidth = Math.max(8, r * 0.07);
  const pxPerUnit = r / ARENA_RADIUS;
  const unitsPerPx = ARENA_RADIUS / r;
  /** The field box's half width in px. */
  const wide = (r * FIELD_HALF_W) / ARENA_RADIUS;
  /** (x, y) in px is at least `margin` px inside the play area (negative: that far outside it). */
  const inside = (x: number, y: number, margin: number): boolean => insideField(shape, (x - cx) * unitsPerPx, (y - cy) * unitsPerPx, margin * unitsPerPx);
  const outsideArena = (x: number, y: number, margin: number): boolean => !inside(x, y, -(edgeWidth + margin));
  const insideArena = (x: number, y: number, margin: number): boolean => inside(x, y, margin);
  const area = width * height;
  // The border's middle line.
  const [outer, infield] = outlinesPx(shape, (-edgeWidth / 2) * unitsPerPx, cx, cy, pxPerUnit);

  g.fillStyle(theme.base, 1).fillRect(0, 0, width, height);
  for (let i = 0; i < area / PATCH_AREA; i++) {
    const size = rnd.realInRange(40, 140) * unit;
    g.fillStyle(rnd.pick(theme.patches), 0.45).fillEllipse(rnd.realInRange(0, width), rnd.realInRange(0, height), size * 1.6, size);
  }
  // The clearing: a calmer floor (a hole, if a field ever has one, stays field).
  if (outer) g.fillStyle(theme.floor, 1).fillPoints(outer, true, true);
  if (infield) g.fillStyle(theme.base, 1).fillPoints(infield, true, true);
  for (let i = 0; i < area / MARK_AREA; i++) {
    const x = rnd.realInRange(0, width);
    const y = rnd.realInRange(0, height);
    if (outsideArena(x, y, 0)) drawMark(g, theme, x, y, unit, rnd);
  }
  const lavender = theme.decor === 'lavender';
  const rowGap = 26 * unit;
  for (let i = 0; i < area / DECOR_AREA; i++) {
    const x = rnd.realInRange(0, width);
    // Lavender grows in rows.
    const y = lavender ? Math.round(rnd.realInRange(0, height) / rowGap) * rowGap + rnd.realInRange(-2, 2) : rnd.realInRange(0, height);
    if (outsideArena(x, y, 10 * unit)) drawDecor(g, theme.decor, theme.decorColors, x, y, unit, 1, rnd);
  }

  // A few faint patches and flowers on the floor.
  for (let i = 0; i < (r * wide) / PATCH_AREA; i++) {
    const size = rnd.realInRange(30, 90) * unit;
    const x = cx + rnd.realInRange(-wide, wide);
    const y = cy + rnd.realInRange(-r, r);
    if (insideArena(x, y, size)) g.fillStyle(rnd.pick(theme.patches), 0.18).fillEllipse(x, y, size * 1.6, size);
  }
  for (let i = 0; i < (Math.PI * r * wide) / FLOOR_DECOR_AREA; i++) {
    const x = cx + rnd.realInRange(-wide, wide);
    const y = cy + rnd.realInRange(-r, r);
    if (insideArena(x, y, 12 * unit)) drawDecor(g, theme.decor, theme.decorColors, x, y, unit * 0.8, FLOOR_DECOR_ALPHA, rnd);
  }

  // The border: a thick band just outside the play area, dotted with flowers, foam or snow.
  const shadow = outlinesPx(shape, (-edgeWidth * 0.1) * unitsPerPx, cx, cy, pxPerUnit);
  g.lineJoin('round');
  for (const [k, line] of [outer, infield].entries()) {
    if (!line) continue;
    g.lineStyle(edgeWidth, theme.edge, 1).strokePoints(line, true, true);
    const inner = shadow[k];
    if (inner) g.lineStyle(Math.max(2, edgeWidth * 0.18), 0x000000, 0.12).strokePoints(inner, true, true);
    // Away from the play area: outward on the outer edge, into a hole's middle.
    const away = k === 0 ? 1 : -1;
    alongOutline(line, 9 * unit, (x, y, nx, ny) => {
      const off = edgeWidth * rnd.realInRange(-0.25, 0.3) * away;
      g.fillStyle(rnd.pick(theme.edgeAccents), 0.9).fillCircle(x + nx * off, y + ny * off, rnd.realInRange(1.2, 2.4) * unit);
    });
  }
  g.lineJoin();
}

function drawMark(g: Phaser.GameObjects.Graphics, theme: Theme, x: number, y: number, unit: number, rnd: Phaser.Math.RandomDataGenerator): void {
  if (theme.decor === 'shell') {
    // Sand ripple.
    g.lineStyle(1.5 * unit, theme.mark, 0.7).beginPath();
    g.arc(x, y, 7 * unit, Math.PI * 1.15, Math.PI * 1.85, false).strokePath();
  } else if (theme.decor === 'pine') {
    // Snow sparkle.
    g.fillStyle(theme.mark, 0.9).fillCircle(x, y, rnd.realInRange(0.8, 1.6) * unit);
  } else {
    // Grass tuft: three short blades.
    const h = rnd.realInRange(4, 7) * unit;
    g.lineStyle(1.4 * unit, theme.mark, 0.85).beginPath();
    g.moveTo(x - 2.5 * unit, y - h * 0.8).lineTo(x, y);
    g.moveTo(x, y - h).lineTo(x, y);
    g.moveTo(x + 2.5 * unit, y - h * 0.8).lineTo(x, y);
    g.strokePath();
  }
}

function drawDecor(
  g: Phaser.GameObjects.Graphics,
  decor: Decor,
  colors: readonly number[],
  x: number,
  y: number,
  unit: number,
  alpha: number,
  rnd: Phaser.Math.RandomDataGenerator,
): void {
  const color = rnd.pick(colors);
  const s = rnd.realInRange(0.8, 1.25) * unit;
  switch (decor) {
    case 'daisy':
    case 'poppy': {
      const petals = decor === 'daisy' ? 6 : 4;
      const petal = (decor === 'daisy' ? 2.6 : 3.4) * s;
      const spin = rnd.angle() * (Math.PI / 180);
      g.fillStyle(color, alpha);
      for (let p = 0; p < petals; p++) {
        const a = spin + (2 * Math.PI * p) / petals;
        g.fillCircle(x + Math.cos(a) * petal, y + Math.sin(a) * petal, petal * 0.75);
      }
      g.fillStyle(decor === 'daisy' ? 0xffc928 : 0x2b1d1d, alpha).fillCircle(x, y, petal * 0.6);
      break;
    }
    case 'lavender':
      // A clump of three stalks.
      for (const [dx, lift] of [[-3.5, 1], [0, 0], [3.5, 1.5]] as const) {
        const sx = x + dx * s;
        const sy = y + lift * s;
        g.fillStyle(0x5f7d45, alpha).fillRect(sx - 0.6 * s, sy - 2 * s, 1.2 * s, 9 * s);
        g.fillStyle(color, alpha);
        for (let k = 0; k < 5; k++) g.fillEllipse(sx, sy - 2 * s - k * 2.4 * s, 3.6 * s, 3.6 * s);
      }
      break;
    case 'sunflower': {
      const petal = 4.2 * s;
      g.fillStyle(color, alpha);
      for (let p = 0; p < 10; p++) {
        const a = (2 * Math.PI * p) / 10;
        g.fillCircle(x + Math.cos(a) * petal, y + Math.sin(a) * petal, petal * 0.55);
      }
      g.fillStyle(0x6d4c2f, alpha).fillCircle(x, y, petal * 0.75);
      break;
    }
    case 'leaf': {
      const a = rnd.angle() * (Math.PI / 180);
      const len = 6 * s;
      const ux = Math.cos(a);
      const uy = Math.sin(a);
      const points = [
        new Phaser.Math.Vector2(x - ux * len, y - uy * len),
        new Phaser.Math.Vector2(x - uy * len * 0.45, y + ux * len * 0.45),
        new Phaser.Math.Vector2(x + ux * len, y + uy * len),
        new Phaser.Math.Vector2(x + uy * len * 0.45, y - ux * len * 0.45),
      ];
      g.fillStyle(color, alpha).fillPoints(points, true);
      break;
    }
    case 'shell':
      g.fillStyle(color, alpha).slice(x, y, 4.5 * s, Math.PI * 1.05, Math.PI * 1.95, false).fillPath();
      g.lineStyle(0.8 * s, 0x9c6b4e, alpha * 0.6).beginPath();
      g.moveTo(x, y).lineTo(x - 2.5 * s, y - 3.5 * s).moveTo(x, y).lineTo(x, y - 4.5 * s).moveTo(x, y).lineTo(x + 2.5 * s, y - 3.5 * s);
      g.strokePath();
      break;
    case 'pine': {
      const h = 9 * s;
      g.fillStyle(0x6b4a2f, alpha).fillRect(x - 1 * s, y, 2 * s, 2.5 * s);
      g.fillStyle(color, alpha).fillTriangle(x, y - h, x - 5 * s, y, x + 5 * s, y);
      g.fillStyle(0xffffff, alpha * 0.9).fillTriangle(x, y - h, x - 2 * s, y - h * 0.55, x + 2 * s, y - h * 0.55);
      break;
    }
    case 'firefly':
      g.fillStyle(color, alpha * 0.15).fillCircle(x, y, 6 * s);
      g.fillStyle(color, alpha * 0.3).fillCircle(x, y, 3.2 * s);
      g.fillStyle(color, alpha).fillCircle(x, y, 1.4 * s);
      break;
  }
}
