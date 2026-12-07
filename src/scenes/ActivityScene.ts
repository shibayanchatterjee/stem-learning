import * as THREE from 'three';
import { BaseScene } from '../core/Scene';
import { Pip } from '../models/pip';
import { makeStage, type StageOpts } from '../models/world';
import { ui, type Speaker } from '../core/ui';
import { sound } from '../core/audio';
import { FX } from '../core/fx';
import { wait } from '../core/tween';
import type { App } from '../core/App';

export const PRAISE = ['Great job!', 'You did it!', 'Super!', 'Wow, amazing!', 'High five!', 'Yay! Well done!', 'Brilliant!'];
export const TRY_AGAIN = ['Oops! Try again!', 'Almost! Have another go.', "Hmm, not quite. You can do it!", "That's okay, let's try again!"];

export const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

export function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Shared scaffolding for every learning activity. */
export abstract class ActivityScene extends BaseScene {
  abstract readonly id: string;
  readonly pip = new Pip(0.8);
  protected mistakes = 0;

  constructor(app: App) {
    super(app);
    ui.showHome(true);
  }

  update(dt: number, t: number): void {
    super.update(dt, t);
    this.pip.update(dt);
  }

  protected buildStage(radius = 10, opts: StageOpts = {}): THREE.Group {
    const stage = makeStage(radius, opts);
    this.root.add(stage);
    return stage;
  }

  protected say(line: string, speaker: Speaker = 'pip'): Promise<void> {
    return this.alive ? ui.say(line, { speaker }) : new Promise(() => {});
  }

  protected tell(lines: string[], speaker: Speaker = 'pip'): Promise<void> {
    return this.alive ? ui.story(lines, speaker) : new Promise(() => {});
  }

  /** Happy feedback. Pass line = null to skip speaking. */
  protected async correct(at?: THREE.Vector3, line: string | null = pick(PRAISE)): Promise<void> {
    sound.play('ding');
    if (at) FX.sparkle(this.root, at);
    void this.pip.hop();
    if (line) await this.say(line);
  }

  /** Gentle feedback: counts as a mistake but is never scolding. */
  protected async wrong(line: string = pick(TRY_AGAIN)): Promise<void> {
    this.mistakes++;
    sound.play('oops');
    void this.pip.shake();
    await this.say(line);
  }

  protected starsFor(perfect = 1, good = 3): number {
    return this.mistakes <= perfect ? 3 : this.mistakes <= good ? 2 : 1;
  }

  protected async finish(lines: string[], perfect = 1, good = 3): Promise<void> {
    FX.confetti(this.root, new THREE.Vector3(0, 4, 0));
    sound.play('sparkle');
    void this.pip.celebrate();
    for (const line of lines) await this.say(line);
    await wait(0.4);
    if (!this.alive) return;
    ui.hideDialog();
    const Ctor = this.constructor as new (app: App) => ActivityScene;
    void this.app.complete(this.id, this.starsFor(perfect, good), () => new Ctor(this.app));
  }
}
