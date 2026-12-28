// Field themes, one per round in turn (themeIndex in src/logic/rounds.ts picks which).

export type Decor = 'daisy' | 'poppy' | 'lavender' | 'sunflower' | 'leaf' | 'shell' | 'pine' | 'firefly';

export interface Theme {
  readonly name: string;
  /** Field outside the arena. */
  readonly base: number;
  /** Soft patches on the field and the clearing. */
  readonly patches: readonly number[];
  /** Small marks all over the field: grass tufts, sand ripples, snow sparkles. */
  readonly mark: number;
  /** The clearing inside the arena: calmer, so ghosts stand out. */
  readonly floor: number;
  /** The border ring at the arena edge, and the dabs along it. */
  readonly edge: number;
  readonly edgeAccents: readonly number[];
  readonly decor: Decor;
  readonly decorColors: readonly number[];
  /** Multiplied into the white ghost texture. */
  readonly ghostTint: number;
}

export const THEMES: readonly Theme[] = [
  {
    name: 'Spring Meadow',
    base: 0x6fbf4a,
    patches: [0x5ead3e, 0x84cd5a],
    mark: 0x4f9a36,
    floor: 0x9cd672,
    edge: 0x3f8f35,
    edgeAccents: [0xffffff, 0xffe066],
    decor: 'daisy',
    decorColors: [0xffffff, 0xfff6d5],
    ghostTint: 0xffffff,
  },
  {
    name: 'Poppy Field',
    base: 0x7cb342,
    patches: [0x6a9f37, 0x98c963],
    mark: 0x5a8a2d,
    floor: 0xb7d98c,
    edge: 0x558b2f,
    edgeAccents: [0xe53935, 0xff7043],
    decor: 'poppy',
    decorColors: [0xe53935, 0xd32f2f, 0xff5252],
    ghostTint: 0xffffff,
  },
  {
    name: 'Lavender Rows',
    base: 0x86a85a,
    patches: [0x76984c, 0x98b86a],
    mark: 0x62804a,
    floor: 0xc3d6a0,
    edge: 0x6a4c93,
    edgeAccents: [0x9575cd, 0xb39ddb],
    decor: 'lavender',
    decorColors: [0x8e6cc7, 0xa48ad8, 0x7b5bb5],
    ghostTint: 0xffffff,
  },
  {
    name: 'Sunflower Farm',
    base: 0x8bbf3f,
    patches: [0x7aa936, 0xa2cd55],
    mark: 0x6b952f,
    floor: 0xe6d382,
    edge: 0x5d8a2a,
    edgeAccents: [0xffc107, 0xffd54f],
    decor: 'sunflower',
    decorColors: [0xffc107, 0xffb300],
    ghostTint: 0xffffff,
  },
  {
    name: 'Autumn Orchard',
    base: 0xc98a3a,
    patches: [0xb5772f, 0xd99c50],
    mark: 0xa8692a,
    floor: 0xe7c88c,
    edge: 0x8d4f22,
    edgeAccents: [0xd84315, 0xffb300],
    decor: 'leaf',
    decorColors: [0xd84315, 0xef6c00, 0xffb300, 0x8d5a3a],
    ghostTint: 0xfff6e8,
  },
  {
    name: 'Beach Dunes',
    base: 0xf0d398,
    patches: [0xe6c27f, 0xf7e2b3],
    mark: 0xd9b26e,
    floor: 0xf6e7c4,
    edge: 0x35b4d6,
    edgeAccents: [0xffffff, 0x8be0f5],
    decor: 'shell',
    decorColors: [0xffb3c1, 0xfff1e0, 0xf4a261],
    ghostTint: 0xe6f6ff,
  },
  {
    name: 'Snowy Field',
    base: 0xdbe7f1,
    patches: [0xcbdaea, 0xf1f6fb],
    mark: 0xffffff,
    floor: 0xeef4fa,
    edge: 0x2e6b4f,
    edgeAccents: [0xffffff, 0xd6ecff],
    decor: 'pine',
    decorColors: [0x2e6b4f, 0x3d7d5d],
    ghostTint: 0x8fb6ff,
  },
  {
    name: 'Night Meadow',
    base: 0x1f3b3b,
    patches: [0x183130, 0x294b4a],
    mark: 0x2f5654,
    floor: 0x2d514c,
    edge: 0x4a7f6c,
    edgeAccents: [0xd4ff6b, 0xfff59d],
    decor: 'firefly',
    decorColors: [0xd4ff6b, 0xfff59d],
    ghostTint: 0xd2ecff,
  },
];
