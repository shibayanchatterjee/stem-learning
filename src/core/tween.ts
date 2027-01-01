// Tiny promise-based tween system. Every tween is cleared when the scene
// changes, so awaiting flows from an old scene simply never resume.

export type EaseFn = (t: number) => number;

export const Ease = {
  linear: (t: number) => t,
  inQuad: (t: number) => t * t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: (t: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  outElastic: (t: number) =>
    t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin(((t * 10 - 0.75) * 2 * Math.PI) / 3) + 1,
  outBounce: (t: number) => {
    const n1 = 7.5625;
    const d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
};

interface ActiveTween {
  elapsed: number;
  dur: number;
  delay: number;
  ease: EaseFn;
  fn: (k: number) => void;
  resolve: () => void;
  done: boolean;
}

export interface TweenOpts {
  ease?: EaseFn;
  delay?: number;
}

let active: ActiveTween[] = [];

/** Calls fn(k) every frame with eased k going 0..1 over `dur` seconds. */
export function tween(dur: number, fn: (k: number) => void, opts: TweenOpts = {}): Promise<void> {
  return new Promise((resolve) => {
    active.push({
      elapsed: 0,
      dur: Math.max(dur, 1e-4),
      delay: opts.delay ?? 0,
      ease: opts.ease ?? Ease.outCubic,
      fn,
      resolve,
      done: false,
    });
  });
}

/** Animates numeric properties of `target` (e.g. obj.position) to the given values. */
export function to<T extends object>(
  target: T,
  props: Partial<Record<keyof T, number>>,
  dur: number,
  opts: TweenOpts = {},
): Promise<void> {
  let from: Record<string, number> | null = null;
  const t = target as unknown as Record<string, number>;
  const p = props as Record<string, number>;
  return tween(
    dur,
    (k) => {
      if (!from) {
        from = {};
        for (const key in p) from[key] = t[key];
      }
      for (const key in p) t[key] = from[key] + (p[key] - from[key]) * k;
    },
    opts,
  );
}

export const wait = (seconds: number) => tween(seconds, () => {}, { ease: Ease.linear });

export function updateTweens(dt: number): void {
  const snapshot = active;
  for (const tw of snapshot) {
    if (tw.done) continue;
    if (tw.delay > 0) {
      tw.delay -= dt;
      continue;
    }
    tw.elapsed += dt;
    const k = Math.min(1, tw.elapsed / tw.dur);
    tw.fn(tw.ease(k));
    if (k >= 1) {
      tw.done = true;
      tw.resolve();
    }
  }
  active = active.filter((tw) => !tw.done);
}

export function clearTweens(): void {
  active = [];
}
