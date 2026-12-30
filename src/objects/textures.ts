// Code-drawn textures: the sheet ghost (white, tinted per round), the player ghost and the spark star.
import Phaser from 'phaser';
import { COSMETICS } from '../logic/cosmetics';
import { DEFAULT_COLOUR } from '../logic/progress';

export const GHOST_TEXTURE = 'ghost';
export const PLAYER_TEXTURE = 'player';
export const SPARK_TEXTURE = 'spark';
export const COIN_TEXTURE = 'coin';
export const SHIELD_TEXTURE = 'shield';
/** Hat textures are this many px square; the hat's base sits at HAT_BASE_PX from the top. */
export const HAT_TEXTURE_PX = 64;
export const HAT_BASE_PX = 56;
/** Top of the ghost's dome in its texture, in px from the top. */
export const GHOST_DOME_TOP_PX = 12;

/** Texture of the player ghost in one body colour (the default keeps the plain key). */
export function playerTexture(colour: string): string {
  return colour === DEFAULT_COLOUR ? PLAYER_TEXTURE : `${PLAYER_TEXTURE}-${colour}`;
}

/** Texture of the echoes in a skin (no skin: the plain ghost). */
export function echoTexture(skin: string | null): string {
  return skin === null ? GHOST_TEXTURE : `${GHOST_TEXTURE}-${skin}`;
}

export function hatTexture(hat: string): string {
  return `hat-${hat}`;
}

/** HUD icons are this many px square. */
export const ICON_TEXTURE_PX = 40;

/** Ghost textures are this many px square, with the ghost centred on the middle. */
export const GHOST_TEXTURE_PX = 128;
/** Radius around the texture centre that holds the whole ghost body: drawn at the hitbox radius. */
export const GHOST_FIT_RADIUS_PX = 58;
export const SPARK_TEXTURE_PX = 64;
/** Outer radius of the star: drawn at the spark radius. */
export const SPARK_STAR_RADIUS_PX = 22;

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

/** An echo skin drawn over the plain ghost (white, so the field's tint still colours it). */
function drawEchoSkin(g: Phaser.GameObjects.Graphics, skin: string): void {
  const eyeL = CENTER - 2;
  const eyeR = CENTER + 22;
  const eyeY = 54;
  if (skin === 'specs') {
    g.lineStyle(4, INK, 1).strokeCircle(eyeL, eyeY, 13).strokeCircle(eyeR, eyeY, 13);
    g.lineBetween(eyeL + 13, eyeY - 2, eyeR - 13, eyeY - 2);
    g.lineBetween(eyeL - 13, eyeY - 3, eyeL - 24, eyeY - 7);
    g.fillStyle(0xffffff, 0.35).fillCircle(eyeL - 5, eyeY - 6, 4).fillCircle(eyeR - 5, eyeY - 6, 4);
  } else if (skin === 'bow') {
    const x = CENTER - 22;
    const y = 26;
    g.fillStyle(0xff4f7b, 1).fillTriangle(x, y, x - 18, y - 11, x - 18, y + 11).fillTriangle(x, y, x + 18, y - 11, x + 18, y + 11);
    g.lineStyle(3, INK, 1).strokeTriangle(x, y, x - 18, y - 11, x - 18, y + 11).strokeTriangle(x, y, x + 18, y - 11, x + 18, y + 11);
    g.fillStyle(0xff4f7b, 1).fillCircle(x, y, 5);
    g.lineStyle(3, INK, 1).strokeCircle(x, y, 5);
  } else if (skin === 'mask') {
    g.fillStyle(INK, 0.92).fillRoundedRect(eyeL - 24, eyeY - 14, eyeR - eyeL + 48, 26, 12);
    g.fillStyle(0xffffff, 1).fillEllipse(eyeL, eyeY, 16, 18).fillEllipse(eyeR, eyeY, 16, 18);
    g.fillStyle(INK, 1).fillCircle(eyeL + 2, eyeY + 1, 5).fillCircle(eyeR + 2, eyeY + 1, 5);
  } else if (skin === 'sleepy') {
    // Eyes shut: cover the open ones, draw lids, and a small "z".
    g.fillStyle(0xffffff, 1).fillEllipse(eyeL, eyeY, 18, 24).fillEllipse(eyeR, eyeY, 18, 24);
    g.lineStyle(4, INK, 1);
    for (const x of [eyeL, eyeR]) {
      g.beginPath();
      g.arc(x, eyeY - 2, 8, Math.PI * 0.1, Math.PI * 0.9, false);
      g.strokePath();
    }
    g.lineStyle(3, INK, 0.8).beginPath();
    g.moveTo(CENTER + 30, 22).lineTo(CENTER + 40, 22).lineTo(CENTER + 30, 32).lineTo(CENTER + 40, 32);
    g.strokePath();
  } else if (skin === 'tiny-hat') {
    g.fillStyle(INK, 1).fillRect(CENTER - 4, 2, 28, 20).fillRoundedRect(CENTER - 12, 19, 44, 7, 3);
    g.fillStyle(0xff4f7b, 1).fillRect(CENTER - 4, 15, 28, 4);
  } else if (skin === 'party-echo') {
    // A striped party cone, tipped to one side, with a pompom.
    const tip = { x: CENTER - 14, y: 0 };
    g.fillStyle(0xffd23f, 1).fillTriangle(tip.x, tip.y + 4, CENTER - 34, 30, CENTER + 6, 26);
    g.lineStyle(3, 0xff4f7b, 1).lineBetween(CENTER - 28, 22, CENTER - 4, 19).lineBetween(CENTER - 22, 13, CENTER - 9, 11);
    g.lineStyle(3, INK, 1).strokeTriangle(tip.x, tip.y + 4, CENTER - 34, 30, CENTER + 6, 26);
    g.fillStyle(0xff4f7b, 1).fillCircle(tip.x, tip.y + 5, 5);
  } else if (skin === 'halo') {
    g.lineStyle(5, 0xffe36b, 1).strokeEllipse(CENTER + 4, 8, 46, 12);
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

const v = (x: number, y: number): Phaser.Math.Vector2 => new Phaser.Math.Vector2(x, y);

function drawHat(g: Phaser.GameObjects.Graphics, hat: string): void {
  const c = HAT_TEXTURE_PX / 2;
  const base = HAT_BASE_PX;
  g.lineStyle(3, INK, 1);
  switch (hat) {
    case 'leaf': {
      const leaf: Phaser.Math.Vector2[] = [];
      // A lens shape leaning right, from the stem up to its tip.
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        leaf.push(v(c - 2 + 16 * t + 7 * Math.sin(Math.PI * t), base - 4 - 34 * t));
      }
      for (let i = 16; i >= 0; i--) {
        const t = i / 16;
        leaf.push(v(c - 2 + 16 * t - 7 * Math.sin(Math.PI * t), base - 4 - 34 * t));
      }
      g.fillStyle(0x58b947, 1).fillPoints(leaf, true).strokePoints(leaf, true, true);
      g.lineStyle(2, 0x2e7d32, 1).lineBetween(c - 2, base - 4, c + 12, base - 32);
      g.lineStyle(3, INK, 1).lineBetween(c - 2, base, c - 2, base - 6);
      break;
    }
    case 'flower': {
      const fx = c + 4;
      const fy = base - 16;
      for (let i = 0; i < 5; i++) {
        const angle = -Math.PI / 2 + (Math.PI * 2 * i) / 5;
        const px = fx + 10 * Math.cos(angle);
        const py = fy + 10 * Math.sin(angle);
        g.fillStyle(0xff8fc7, 1).fillCircle(px, py, 8).strokeCircle(px, py, 8);
      }
      g.fillStyle(0xffd23f, 1).fillCircle(fx, fy, 6).strokeCircle(fx, fy, 6);
      break;
    }
    case 'beanie': {
      const dome: Phaser.Math.Vector2[] = [];
      for (let i = 0; i <= 20; i++) {
        const angle = Math.PI + (Math.PI * i) / 20;
        dome.push(v(c + 24 * Math.cos(angle), base - 6 + 26 * Math.sin(angle)));
      }
      g.fillStyle(0x3d6cff, 1).fillPoints(dome, true).strokePoints(dome, true, true);
      g.fillStyle(0x2a4bc0, 1).fillRoundedRect(c - 26, base - 12, 52, 12, 5).strokeRoundedRect(c - 26, base - 12, 52, 12, 5);
      g.fillStyle(0xffffff, 1).fillCircle(c, base - 34, 7).strokeCircle(c, base - 34, 7);
      break;
    }
    case 'party': {
      const cone = [v(c - 18, base), v(c + 18, base), v(c + 2, base - 44)];
      g.fillStyle(0xff5f8f, 1).fillPoints(cone, true);
      g.lineStyle(4, 0xffe36b, 1).lineBetween(c - 11, base - 14, c + 13, base - 18).lineBetween(c - 4, base - 30, c + 8, base - 32);
      g.lineStyle(3, INK, 1).strokePoints(cone, true, true);
      g.fillStyle(0x7fe0ff, 1).fillCircle(c + 2, base - 46, 6).strokeCircle(c + 2, base - 46, 6);
      break;
    }
    case 'tophat': {
      g.fillStyle(0x2b2b38, 1).fillRect(c - 15, base - 42, 30, 38).strokeRect(c - 15, base - 42, 30, 38);
      g.fillStyle(0xe8344e, 1).fillRect(c - 15, base - 15, 30, 7);
      g.fillStyle(0x2b2b38, 1).fillRoundedRect(c - 27, base - 8, 54, 9, 4).strokeRoundedRect(c - 27, base - 8, 54, 9, 4);
      g.fillStyle(0xffffff, 0.25).fillRect(c - 11, base - 38, 5, 20);
      break;
    }
    default: {
      // Crown.
      const crown = [v(c - 24, base), v(c - 24, base - 30), v(c - 12, base - 16), v(c, base - 38), v(c + 12, base - 16), v(c + 24, base - 30), v(c + 24, base)];
      g.fillStyle(0xffc83d, 1).fillPoints(crown, true).strokePoints(crown, true, true);
      g.fillStyle(0xe8344e, 1).fillCircle(c, base - 10, 4);
      g.fillStyle(0x3d8bff, 1).fillCircle(c - 14, base - 9, 3).fillCircle(c + 14, base - 9, 3);
    }
  }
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
  for (const item of COSMETICS) {
    const body = item.body;
    if (item.kind === 'colour' && body !== undefined) {
      bake(playerTexture(item.id), GHOST_TEXTURE_PX, () => drawGhost(g, body, 0xffffff, true));
    } else if (item.kind === 'hat') {
      bake(hatTexture(item.id), HAT_TEXTURE_PX, () => drawHat(g, item.id));
    } else if (item.kind === 'echo') {
      bake(echoTexture(item.id), GHOST_TEXTURE_PX, () => {
        drawGhost(g, 0xffffff, INK, false);
        drawEchoSkin(g, item.id);
      });
    }
  }
  bake(SPARK_TEXTURE, SPARK_TEXTURE_PX, () => drawSpark(g));
  bake(COIN_TEXTURE, ICON_TEXTURE_PX, () => drawCoin(g));
  bake(SHIELD_TEXTURE, ICON_TEXTURE_PX, () => drawShield(g));
  g.destroy();
}
