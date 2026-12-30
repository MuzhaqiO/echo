// A text box for the player's name: an HTML input laid over the canvas, as Phaser has none.
// Its key presses stay with it, so the game's captured keys (arrows, W A S D, Space) still type.
import { NAME_MAX } from '../logic/account';
import { FONT } from './Hud';

export interface NameFieldHandlers {
  readonly onEnter: () => void;
  readonly onEscape?: () => void;
}

let element: HTMLInputElement | null = null;
let handlers: NameFieldHandlers | null = null;

function input(): HTMLInputElement {
  if (element) return element;
  const el = document.createElement('input');
  el.id = 'name-input';
  el.type = 'text';
  el.maxLength = NAME_MAX;
  el.autocomplete = 'off';
  el.spellcheck = false;
  el.setAttribute('aria-label', 'Your name');
  el.placeholder = 'Your name';
  Object.assign(el.style, {
    position: 'fixed',
    zIndex: '5',
    display: 'none',
    boxSizing: 'border-box',
    border: '3px solid #ffffff',
    borderRadius: '12px',
    background: '#1b1530',
    color: '#ffffff',
    fontFamily: FONT,
    fontWeight: 'bold',
    textAlign: 'center',
    outline: 'none',
    padding: '0 10px',
  } satisfies Partial<CSSStyleDeclaration>);
  el.addEventListener('keydown', (event) => {
    // Phaser listens on the window: keep typing away from it.
    event.stopPropagation();
    if (event.key === 'Enter') {
      event.preventDefault();
      handlers?.onEnter();
    } else if (event.key === 'Escape') {
      handlers?.onEscape?.();
    }
  });
  el.addEventListener('keyup', (event) => event.stopPropagation());
  document.body.appendChild(el);
  element = el;
  return el;
}

export const nameField = {
  /** Shows the box (keeping what is typed when it is already showing) with `value` the first time. */
  show(value: string, on: NameFieldHandlers, focus: boolean): void {
    const el = input();
    handlers = on;
    if (el.style.display === 'none') {
      el.value = value;
      el.style.display = 'block';
      // Not on touch screens: the keyboard would pop up before they choose to type.
      if (focus && !window.matchMedia('(pointer: coarse)').matches) el.focus();
    }
  },
  /** Places the box at a rectangle in game pixels (centre x, y), `scale` as the panel is drawn. */
  place(canvas: HTMLCanvasElement, x: number, y: number, width: number, height: number, scale: number): void {
    const el = input();
    const box = canvas.getBoundingClientRect();
    const px = box.width / Math.max(1, canvas.width);
    const w = width * scale * px;
    const h = height * scale * px;
    Object.assign(el.style, {
      left: `${box.left + x * px - w / 2}px`,
      top: `${box.top + y * px - h / 2}px`,
      width: `${w}px`,
      height: `${h}px`,
      fontSize: `${Math.round(20 * scale * px)}px`,
    });
  },
  get value(): string {
    return element?.value ?? '';
  },
  get showing(): boolean {
    return element !== null && element.style.display !== 'none';
  },
  hide(): void {
    if (!element) return;
    element.blur();
    element.style.display = 'none';
    handlers = null;
  },
};
