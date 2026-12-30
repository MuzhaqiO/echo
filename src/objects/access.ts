// Accessibility options from Settings, read by the drawing code: set once per scene from the save.
import type { Settings } from '../logic/save';

export const access = { colourBlind: false, reducedMotion: false, bigText: false };

/** Bigger text: every HUD, banner and button font grows by this much. */
export const BIG_TEXT_SCALE = 1.25;

export function setAccess(settings: Settings): void {
  access.colourBlind = settings.colourBlind;
  access.reducedMotion = settings.reducedMotion;
  access.bigText = settings.bigText;
}

/** A font size in px, bigger with Bigger text. */
export function textPx(px: number): number {
  return Math.round(access.bigText ? px * BIG_TEXT_SCALE : px);
}
