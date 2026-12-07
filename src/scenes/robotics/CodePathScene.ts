import * as THREE from 'three';
import { ActivityScene, pick } from '../ActivityScene';
import { mat, glow, PALETTE } from '../../core/materials';
import { roundedBox, makeBattery, makeGear } from '../../models/props';
import { makeRock, mesh, shadowy } from '../../models/world';
import { ui } from '../../core/ui';
import { sound } from '../../core/audio';
import { FX } from '../../core/fx';
import { tween, to, wait, Ease } from '../../core/tween';

// Robotics 1 — "Code Pip": plan a sequence of arrow commands (an algorithm),
// press GO and watch Pip follow the code to reach the battery.
//   S = start, B = battery, # = rock, . = floor

const LEVELS: string[][] = [
  ['S..B'],
  ['S..', '..#', '#.B'],
  ['S.#.', '#.#B', '#...'],
  ['..#B', '.#..', 'S...'],
  ['S.#..', '#.#.#', '#...B'],
];

type Dir = 'up' | 'down' | 'left' | 'right';
const DIRS: Record<Dir, { dc: number; dr: number; icon: string }> = {
  up: { dc: 0, dr: -1, icon: '⬆️' },
  down: { dc: 0, dr: 1, icon: '⬇️' },
  left: { dc: -1, dr: 0, icon: '⬅️' },
  right: { dc: 1, dr: 0, icon: '➡️' },
};
const TILE = 1.7;
const MAX_CODE = 12;

interface Cell {
  c: number;
  r: number;
}

export class CodePathScene extends ActivityScene {
  readonly id = 'robotics-code';
  private level = 0;
  private board = new THREE.Group();
  private grid: string[] = [];
  private tiles = new Map<string, THREE.Mesh>();
  private start: Cell = { c: 0, r: 0 };
  private goal: Cell = { c: 0, r: 0 };
  private battery?: THREE.Group;
  private code: Dir[] = [];
  private running = false;
  private failsThisLevel = 0;
  private panel!: HTMLElement;
  private queueEl!: HTMLElement;
  private levelEl!: HTMLElement;
  private gears: THREE.Mesh[] = [];

  setup(): void {
    this.buildStage(11, { clear: 7, trees: 4, grass: 0x8fdc6a });
    // workshop backdrop: metal floor, gears turning on a wall
    const floor = mesh(new THREE.CylinderGeometry(5.6, 5.8, 0.25, 48), mat(0x4f6a9e, { metal: 0.3, rough: 0.45 }), 0, 0.12, 0);
    this.root.add(floor);
    const wall = mesh(roundedBox(10, 3.4, 0.5, 0.2), mat(0x6b7a99, { metal: 0.3, rough: 0.5 }), 0, 1.7, -5.4);
    this.root.add(wall);
    const colors = [PALETTE.orange, PALETTE.yellow, PALETTE.teal, PALETTE.red];
    [[-3.5, 2.0, 1.1], [-1.6, 1.2, 0.7], [2.6, 1.9, 1.2], [4.3, 1.0, 0.6]].forEach(([x, y, s], i) => {
      const g = makeGear(colors[i], s, 8 + i * 2);
      g.position.set(x, y, -5.05);
      this.gears.push(g);
      this.root.add(g);
    });
    this.onUpdate((dt) => {
      this.gears.forEach((g, i) => (g.rotation.z += dt * (i % 2 ? -0.6 : 0.6) / (g.scale.x || 1)));
      if (this.battery) {
        this.battery.rotation.y += dt * 1.5;
      }
    });

    this.board.position.y = 0.25;
    this.root.add(this.board);
    this.pip.group.scale.setScalar(0.62);
    this.app.setCamera({ x: 0, y: 8.2, z: 8.6 }, { x: 0, y: 0, z: 1.9 });
    this.buildPanel();
  }

  async enter(): Promise<void> {
    this.loadLevel(0);
    await this.tell([
      'Welcome to the Gear Workshop! Uh-oh... my battery is running low.',
      'Robots follow instructions called CODE. A list of steps in order is called an algorithm!',
      'Tap the arrows to plan my path to the battery. Then press GO!',
    ]);
    ui.setPanel(this.panel);
    this.setControlsEnabled(true);
  }

  // ---------------------------------------------------------------- level

  private cellPos(c: number, r: number): THREE.Vector3 {
    const cols = this.grid[0].length;
    const rows = this.grid.length;
    return new THREE.Vector3((c - (cols - 1) / 2) * TILE, 0, (r - (rows - 1) / 2) * TILE);
  }

  private key(c: number, r: number): string {
    return `${c},${r}`;
  }

  private loadLevel(index: number): void {
    this.level = index;
    this.failsThisLevel = 0;
    this.code = [];
    this.renderQueue();
    this.levelEl.textContent = `Level ${index + 1} of ${LEVELS.length}`;
    this.board.clear();
    this.tiles.clear();
    this.grid = LEVELS[index];
    const tileGeo = roundedBox(TILE * 0.9, 0.3, TILE * 0.9, 0.12);
    let n = 0;
    this.grid.forEach((row, r) => {
      [...row].forEach((ch, c) => {
        const p = this.cellPos(c, r);
        const tile = new THREE.Mesh(tileGeo, mat((c + r) % 2 ? 0xffffff : 0xdcecff, { rough: 0.35 }));
        tile.receiveShadow = true;
        tile.position.copy(p);
        tile.scale.setScalar(0.001);
        void tween(0.4, (k) => tile.scale.setScalar(Math.max(k, 0.001)), { ease: Ease.outBack, delay: n++ * 0.04 });
        this.board.add(tile);
        this.tiles.set(this.key(c, r), tile);
        if (ch === '#') {
          const rock = makeRock(0.55, 0x8d96a8);
          rock.position.set(p.x, 0.45, p.z);
          this.board.add(rock);
        }
        if (ch === 'S') this.start = { c, r };
        if (ch === 'B') {
          this.goal = { c, r };
          const pad = mesh(new THREE.TorusGeometry(0.6, 0.06, 8, 32), glow(PALETTE.green, 1.4), p.x, 0.2, p.z);
          pad.rotation.x = Math.PI / 2;
          this.board.add(pad);
          this.battery = shadowy(makeBattery(0.8));
          this.battery.position.set(p.x, 0.25, p.z);
          this.board.add(this.battery);
        }
      });
    });
    const s = this.cellPos(this.start.c, this.start.r);
    this.pip.group.position.set(s.x, 0.15, s.z);
    this.pip.group.rotation.y = 0;
    this.board.add(this.pip.group);
    const g = this.cellPos(this.goal.c, this.goal.r);
    void this.pip.faceTowards(g.x, g.z, 0.01);
  }

  private walkable(c: number, r: number): boolean {
    const row = this.grid[r];
    if (!row || c < 0 || c >= row.length) return false;
    return row[c] !== '#';
  }

  // ---------------------------------------------------------------- UI

  private buildPanel(): void {
    this.panel = document.createElement('div');
    this.panel.className = 'code-panel';
    this.panel.innerHTML = `
      <div class="code-top"><span class="code-level"></span><div class="code-queue"></div></div>
      <div class="code-buttons">
        <button data-d="left" class="code-btn">⬅️</button>
        <button data-d="up" class="code-btn">⬆️</button>
        <button data-d="down" class="code-btn">⬇️</button>
        <button data-d="right" class="code-btn">➡️</button>
        <button data-a="undo" class="code-btn small" title="Undo">↩️</button>
        <button data-a="clear" class="code-btn small" title="Clear">🗑️</button>
        <button data-a="go" class="code-btn go">GO ▶</button>
      </div>`;
    this.queueEl = this.panel.querySelector('.code-queue')!;
    this.levelEl = this.panel.querySelector('.code-level')!;
    this.panel.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      b.addEventListener('click', () => {
        if (this.running) return;
        const d = b.dataset.d as Dir | undefined;
        if (d) return this.addCommand(d);
        if (b.dataset.a === 'undo') {
          sound.play('click');
          this.code.pop();
          this.renderQueue();
        } else if (b.dataset.a === 'clear') {
          sound.play('click');
          this.code = [];
          this.renderQueue();
        } else if (b.dataset.a === 'go') {
          void this.run();
        }
      });
    });
  }

  private addCommand(d: Dir): void {
    if (this.code.length >= MAX_CODE) {
      sound.play('oops');
      return;
    }
    sound.play('pop');
    this.code.push(d);
    this.renderQueue();
  }

  private renderQueue(active = -1): void {
    if (!this.queueEl) return;
    const slots = this.code.map((d, i) => `<span class="slot ${i === active ? 'active' : ''} ${i < active ? 'done' : ''}">${DIRS[d].icon}</span>`);
    this.queueEl.innerHTML = slots.length ? slots.join('') : '<span class="slot-hint">Tap arrows to write code</span>';
  }

  private setControlsEnabled(on: boolean): void {
    this.panel.classList.toggle('disabled', !on);
  }

  // ---------------------------------------------------------------- run the program

  private async run(): Promise<void> {
    if (!this.code.length) {
      sound.play('oops');
      void this.say('First tap the arrows to tell me where to go!');
      return;
    }
    this.running = true;
    this.setControlsEnabled(false);
    ui.hideDialog();
    let pos = { ...this.start };
    let result: 'win' | 'bump' | 'short' = 'short';
    for (let i = 0; i < this.code.length; i++) {
      if (!this.alive) return;
      this.renderQueue(i);
      const d = DIRS[this.code[i]];
      const next = { c: pos.c + d.dc, r: pos.r + d.dr };
      const from = this.cellPos(pos.c, pos.r);
      const to3 = this.cellPos(next.c, next.r);
      await this.pip.faceTowards(to3.x, to3.z, 0.15);
      if (!this.walkable(next.c, next.r)) {
        // bump into the rock / edge and bounce back
        sound.play('bump');
        const mid = from.clone().lerp(to3, 0.3);
        await to(this.pip.group.position, { x: mid.x, z: mid.z }, 0.15, { ease: Ease.outQuad });
        await to(this.pip.group.position, { x: from.x, z: from.z }, 0.25, { ease: Ease.outBounce });
        void this.pip.shake();
        result = 'bump';
        break;
      }
      sound.play('step');
      await to(this.pip.group.position, { x: to3.x, z: to3.z }, 0.42, { ease: Ease.inOutCubic });
      pos = next;
      const tile = this.tiles.get(this.key(pos.c, pos.r));
      if (tile) tile.material = mat(0xb9f5d0, { rough: 0.35 });
      if (pos.c === this.goal.c && pos.r === this.goal.r) {
        result = 'win';
        break;
      }
    }
    this.renderQueue(this.code.length);
    if (result === 'win') return this.levelWon();
    await this.levelFailed(result);
  }

  private async levelWon(): Promise<void> {
    const b = this.battery!;
    const wp = new THREE.Vector3();
    b.getWorldPosition(wp);
    FX.sparkle(this.root, wp.add(new THREE.Vector3(0, 1, 0)), PALETTE.green);
    sound.play('sparkle');
    await to(b.scale, { x: 0.01, y: 0.01, z: 0.01 }, 0.4, { ease: Ease.inQuad });
    b.removeFromParent();
    this.battery = undefined;
    this.pip.setEyeColor(0x7dffb0);
    await this.pip.faceFront();
    const lines = ['Battery found! I feel so charged up!', 'Beep boop! Your code worked!', 'Yes! That algorithm was perfect!'];
    await this.correct(undefined, this.level === 0 ? lines[0] : pick(lines));
    this.pip.setEyeColor(0x5ff6ff);
    if (this.level + 1 >= LEVELS.length) {
      ui.setPanel(null);
      return this.finish([
        'You finished every level! You are a real coder!',
        'Robots need clear step-by-step instructions, and you gave them perfectly.',
      ], 2, 5);
    }
    await wait(0.3);
    this.loadLevel(this.level + 1);
    if (this.level === 1) await this.say('Watch out for rocks! I cannot roll through them.');
    else await this.say(`Level ${this.level + 1}! Plan my path to the battery.`);
    this.running = false;
    this.setControlsEnabled(true);
  }

  private async levelFailed(kind: 'bump' | 'short'): Promise<void> {
    this.failsThisLevel++;
    await this.wrong(kind === 'bump' ? 'Bonk! I bumped into something. Let\'s fix the code!' : 'I stopped before the battery. I need more steps!');
    if (this.failsThisLevel >= 2) await this.say(this.hint());
    // back to the start, keeping the code so it can be fixed (debugging!)
    await to(this.pip.group.scale, { x: 0.01, y: 0.01, z: 0.01 }, 0.2);
    const s = this.cellPos(this.start.c, this.start.r);
    this.pip.group.position.set(s.x, 0.15, s.z);
    this.tiles.forEach((t, k) => {
      const [c, r] = k.split(',').map(Number);
      t.material = mat((c + r) % 2 ? 0xffffff : 0xdcecff, { rough: 0.35 });
    });
    await to(this.pip.group.scale, { x: 0.62, y: 0.62, z: 0.62 }, 0.3, { ease: Ease.outBack });
    this.renderQueue();
    this.running = false;
    this.setControlsEnabled(true);
  }

  /** Tells the first step of a shortest path (BFS), so a stuck child can progress. */
  private hint(): string {
    const prev = new Map<string, { from: string; dir: Dir }>();
    const queue: Cell[] = [this.start];
    const seen = new Set([this.key(this.start.c, this.start.r)]);
    while (queue.length) {
      const cur = queue.shift()!;
      if (cur.c === this.goal.c && cur.r === this.goal.r) break;
      for (const dir of Object.keys(DIRS) as Dir[]) {
        const n = { c: cur.c + DIRS[dir].dc, r: cur.r + DIRS[dir].dr };
        const k = this.key(n.c, n.r);
        if (!this.walkable(n.c, n.r) || seen.has(k)) continue;
        seen.add(k);
        prev.set(k, { from: this.key(cur.c, cur.r), dir });
        queue.push(n);
      }
    }
    const path: Dir[] = [];
    let k = this.key(this.goal.c, this.goal.r);
    while (prev.has(k)) {
      const p = prev.get(k)!;
      path.unshift(p.dir);
      k = p.from;
    }
    const names: Record<Dir, string> = { up: 'up', down: 'down', left: 'left', right: 'right' };
    let count = 1;
    while (count < path.length && path[count] === path[0]) count++;
    return `Here's a hint: start by going ${names[path[0]]} ${count === 1 ? 'one time' : `${count} times`}.`;
  }
}
