// Code-drawn textures: the sheet ghost (white, tinted per round), the player ghost and the spark star.
import Phaser from 'phaser';

export const GHOST_TEXTURE = 'ghost';
export const PLAYER_TEXTURE = 'player';
export const SPARK_TEXTURE = 'spark';
export const COIN_TEXTURE = 'coin';
export const SHIELD_TEXTURE = 'shield';
/** HUD icons are this many px square. */
export const ICON_TEXTURE_PX = 40;

/** Ghost textures are this many px square, with the ghost centred on the middle. */
export const GHOST_TEXTURE_PX = 128;
/** Radius around the texture centre that holds the whole ghost body: drawn at the hitbox radius. */
export const GHOST_FIT_RADIUS_PX = 58;
export const SPARK_TEXTURE_PX = 64;
/** Outer radius of the star: drawn at the spark radius. */
export const SPARK_STAR_RADIUS_PX = 22;

export const PLAYER_COLOR = 0xff7a59;
const INK = 0x2b2140;
const CENTER = GHOST_TEXTURE_PX / 2;

/** Outline of a sheet ghost facing right: a round dome, straight sides and a 3-scallop hem. */
function ghostOutline(): Phaser.Math.Vector2[] {
  const domeY = 56;
  const domeR = 44;
  const hemTop = 100;
  const hemDepth = 12;
  const left = CENTER - domeR;
  const right = CENTER + domeR;
  const points: Phaser.Math.Vector2[] = [];
  // Dome from the left side, over the top, to the right side (screen angles grow clockwise).
  for (let i = 0; i <= 24; i++) {
    const angle = Math.PI + (Math.PI * i) / 24;
    points.push(new Phaser.Math.Vector2(CENTER + domeR * Math.cos(angle), domeY + domeR * Math.sin(angle)));
  }
  // Down the right side, then the hem from right to left as three round bumps.
  for (let i = 0; i <= 36; i++) {
    const t = i / 36;
    const x = right + (left - right) * t;
    points.push(new Phaser.Math.Vector2(x, hemTop + hemDepth * Math.abs(Math.sin(Math.PI * 3 * t))));
  }
  return points;
}

function drawGhost(g: Phaser.GameObjects.Graphics, body: number, outline: number, alive: boolean): void {
  const points = ghostOutline();
  g.fillStyle(body, 1).fillPoints(points, true);
  // A soft shade on the lower body gives it some volume.
  g.fillStyle(INK, 0.08).fillEllipse(CENTER + 6, 92, 70, 26);
  g.lineStyle(5, outline, 1).strokePoints(points, true, true);
  // Eyes look right, the way the ghost faces; flipX turns it around.
  g.fillStyle(INK, 1).fillEllipse(CENTER - 2, 54, 13, 20).fillEllipse(CENTER + 22, 54, 13, 20);
  g.fillStyle(0xffffff, 1).fillCircle(CENTER + 1, 49, 3).fillCircle(CENTER + 25, 49, 3);
  if (alive) {
    // Cheeks and a smile: this one is alive.
    g.fillStyle(0xff4f7b, 0.55).fillEllipse(CENTER - 14, 70, 14, 8).fillEllipse(CENTER + 34, 70, 12, 8);
    g.lineStyle(3, INK, 1).beginPath();
    g.arc(CENTER + 10, 66, 7, Math.PI * 0.15, Math.PI * 0.85, false).strokePath();
    // A highlight on the dome.
    g.fillStyle(0xffffff, 0.45).fillEllipse(CENTER - 22, 34, 14, 22);
  } else {
    // A small round "oo" mouth.
    g.fillStyle(INK, 0.85).fillEllipse(CENTER + 10, 72, 9, 11);
  }
}

function drawSpark(g: Phaser.GameObjects.Graphics): void {
  const c = SPARK_TEXTURE_PX / 2;
  for (const [radius, alpha] of [[31, 0.12], [27, 0.18], [23, 0.25]] as const) {
    g.fillStyle(0xffe680, alpha).fillCircle(c, c, radius);
  }
  const star: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? SPARK_STAR_RADIUS_PX : SPARK_STAR_RADIUS_PX * 0.48;
    const angle = -Math.PI / 2 + (Math.PI * i) / 5;
    star.push(new Phaser.Math.Vector2(c + radius * Math.cos(angle), c + radius * Math.sin(angle)));
  }
  g.fillStyle(0xffd23f, 1).fillPoints(star, true);
  // A warm outline keeps the star visible on the pale sand and snow floors.
  g.lineStyle(3, 0xe07b00, 1).strokePoints(star, true, true);
  g.fillStyle(0xffffff, 0.8).fillCircle(c - 3, c - 4, 3);
}

function drawCoin(g: Phaser.GameObjects.Graphics): void {
  const c = ICON_TEXTURE_PX / 2;
  g.fillStyle(0xc98a00, 1).fillCircle(c, c, 18);
  g.fillStyle(0xffc83d, 1).fillCircle(c, c, 15);
  g.lineStyle(3, 0xe0a100, 1).strokeCircle(c, c, 10);
  g.fillStyle(0xffffff, 0.7).fillEllipse(c - 6, c - 7, 6, 9);
}

function drawShield(g: Phaser.GameObjects.Graphics): void {
  const c = ICON_TEXTURE_PX / 2;
  const points: Phaser.Math.Vector2[] = [new Phaser.Math.Vector2(c, 3)];
  // Flat-ish top shoulders, then two curved sides meeting in a point at the bottom.
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    points.push(new Phaser.Math.Vector2(c + 16 - 16 * t * t, 8 + 29 * t));
  }
  for (let i = 12; i >= 0; i--) {
    const t = i / 12;
    points.push(new Phaser.Math.Vector2(c - 16 + 16 * t * t, 8 + 29 * t));
  }
  g.fillStyle(0x3d8bff, 1).fillPoints(points, true);
  g.lineStyle(3, 0xffffff, 1).strokePoints(points, true, true);
  g.fillStyle(0xffffff, 0.35).fillEllipse(c - 5, 15, 8, 12);
}

/** Draws every texture once; Boot calls it before Play starts. */
export function makeTextures(scene: Phaser.Scene): void {
  const g = scene.make.graphics();
  const bake = (key: string, size: number, paint: () => void): void => {
    if (scene.textures.exists(key)) return;
    g.clear();
    paint();
    g.generateTexture(key, size, size);
  };
  bake(GHOST_TEXTURE, GHOST_TEXTURE_PX, () => drawGhost(g, 0xffffff, INK, false));
  bake(PLAYER_TEXTURE, GHOST_TEXTURE_PX, () => drawGhost(g, PLAYER_COLOR, 0xffffff, true));
  bake(SPARK_TEXTURE, SPARK_TEXTURE_PX, () => drawSpark(g));
  bake(COIN_TEXTURE, ICON_TEXTURE_PX, () => drawCoin(g));
  bake(SHIELD_TEXTURE, ICON_TEXTURE_PX, () => drawShield(g));
  g.destroy();
}
