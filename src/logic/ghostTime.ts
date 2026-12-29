// Which frame of its path a ghost shows: it walks the path forward, then back, and again,
// so it never jumps (docs/GDD.md, "Core loop").

/** Frame of a path of `length` frames at `age` ticks after the ghost appeared (age < 0 counts as 0). */
export function pingPongFrame(age: number, length: number): number {
  if (length <= 1 || age <= 0) return 0;
  const period = 2 * (length - 1);
  const m = age % period;
  return m < length ? m : period - m;
}
