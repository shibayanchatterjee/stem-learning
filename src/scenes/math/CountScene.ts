import * as THREE from 'three';
import { ActivityScene, shuffle } from '../ActivityScene';
import { mat, PALETTE } from '../../core/materials';
import { makeApple, makeBasket, makeBear, type Bear } from '../../models/props';
import { mesh, shadowy } from '../../models/world';
import { ui } from '../../core/ui';
import { sound } from '../../core/audio';
import { FX } from '../../core/fx';
import { tween, to, wait, Ease } from '../../core/tween';

// Maths 1 — "Apple Count": one-to-one counting (pick N apples) and
// number recognition (how many on the ten-frame?), numbers 1 to 10.

type Round = { kind: 'pick'; n: number } | { kind: 'count'; n: number };
const ROUNDS: Round[] = [
  { kind: 'pick', n: 3 },
  { kind: 'count', n: 4 },
  { kind: 'pick', n: 5 },
  { kind: 'count', n: 7 },
  { kind: 'pick', n: 8 },
];

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

export class CountScene extends ActivityScene {
  readonly id = 'math-count';
  private bear!: Bear;
  private basket = makeBasket(1);
  private treeApples: THREE.Group[] = [];
  private appleSpots: THREE.Vector3[] = [];
  private inBasket: THREE.Group[] = [];
  private onFrame: THREE.Group[] = [];
  private frame = new THREE.Group();
  private counter!: HTMLElement;
  private count = 0;
  private target = 0;
  private picking = false;
  private resolvePick?: () => void;

  setup(): void {
    this.buildStage(11, { clear: 7.5, trees: 4 });
    // the big apple tree
    const tree = new THREE.Group();
    tree.position.set(-3.6, 0, -2.2);
    tree.add(mesh(new THREE.CylinderGeometry(0.35, 0.55, 3, 10), mat(PALETTE.woodDark, { rough: 0.9 }), 0, 1.5, 0));
    const leafMats = [mat(0x5fcf4a, { rough: 0.8, flat: true }), mat(0x4cbb3b, { rough: 0.8, flat: true })];
    const blobs: [number, number, number, number][] = [
      [0, 4.2, 0, 2],
      [1.5, 3.5, 0.3, 1.4],
      [-1.5, 3.6, 0, 1.4],
      [0.3, 5.3, -0.3, 1.3],
    ];
    blobs.forEach(([x, y, z, s], i) => tree.add(mesh(new THREE.IcosahedronGeometry(s, 1), leafMats[i % 2], x, y, z)));
    this.root.add(shadowy(tree));
    // 10 apple spots spread over the front of the canopy, every one visible:
    // each sits just outside the front-most foliage surface at its (x, y).
    const grid: [number, number][] = [
      [-1.9, 3.2], [-0.65, 3.0], [0.65, 3.0], [1.9, 3.2],
      [-1.25, 4.2], [0, 4.1], [1.25, 4.2],
      [-0.65, 5.15], [0.65, 5.15],
      [0.15, 6.0],
    ];
    for (const [x, y] of grid) {
      let front = -Infinity;
      for (const [bx, by, bz, bs] of blobs) {
        const r = bs * 0.95;
        const d2 = r * r - (x - bx) ** 2 - (y - by) ** 2;
        if (d2 > 0) front = Math.max(front, bz + Math.sqrt(d2));
      }
      this.appleSpots.push(new THREE.Vector3(x, y, front + 0.22).add(tree.position));
    }

    this.bear = makeBear(1.1);
    this.bear.group.position.set(3.6, 0, -0.6);
    this.bear.group.rotation.y = -0.4;
    this.root.add(this.bear.group);
    this.basket.position.set(1.6, 0, 1.1);
    this.root.add(shadowy(this.basket));

    // picnic blanket with a ten-frame (2 rows of 5) for counting rounds
    this.frame.position.set(-2.2, 0.03, 1.5);
    const blanket = mesh(new THREE.BoxGeometry(4.4, 0.04, 2.0), mat(0xff7a85, { rough: 0.9 }));
    this.frame.add(blanket);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 5; c++) {
        this.frame.add(mesh(new THREE.BoxGeometry(0.72, 0.05, 0.72), mat(0xfff3f0, { rough: 0.9 }), -1.68 + c * 0.84, 0.01, -0.42 + r * 0.84));
      }
    }
    this.root.add(this.frame);

    const label = this.label('<span class="count-n">0</span>', 'label3d count-label');
    label.position.set(0, 2.2, 0);
    this.basket.add(label);
    this.counter = label.element.querySelector('.count-n')!;
    label.element.style.opacity = '0';

    this.pip.group.position.set(-0.2, 0, -1.2);
    this.pip.group.rotation.y = 0.3;
    this.root.add(this.pip.group);
    this.onUpdate((_, t) => {
      this.bear.head.rotation.z = Math.sin(t * 1.5) * 0.08;
      this.treeApples.forEach((a, i) => (a.rotation.z = Math.sin(t * 2 + i) * 0.1));
    });
    this.app.setCamera({ x: 0, y: 7, z: 12 }, { x: 0, y: 1.6, z: 0.4 });
  }

  async enter(): Promise<void> {
    await this.tell([
      'Welcome to the Number Garden! This is my friend Benny the bear.',
    ]);
    await this.tell(['Hello! I am sooo hungry. Will you help me count some apples?'], 'benny');
    for (const round of ROUNDS) {
      if (round.kind === 'pick') await this.pickRound(round.n);
      else await this.countRound(round.n);
      if (!this.alive) return;
    }
    await this.finish([
      'You are a super counter! Benny\'s tummy is full!',
      'Counting means saying one number for each thing. One, two, three!',
    ]);
  }

  // ---------------------------------------------------------------- pick N apples

  private growApples(): void {
    this.treeApples.forEach((a) => a.removeFromParent());
    this.treeApples = this.appleSpots.map((spot, i) => {
      const a = shadowy(makeApple());
      a.position.copy(spot);
      a.scale.setScalar(0.01);
      void tween(0.5, (k) => a.scale.setScalar(Math.max(0.01, k * 1.15)), { ease: Ease.outBack, delay: i * 0.05 });
      this.root.add(a);
      this.tap(a, () => this.pickApple(a));
      return a;
    });
  }

  private async pickRound(n: number): Promise<void> {
    this.target = n;
    this.count = 0;
    this.setCounter(0, true);
    this.growApples();
    ui.setPanel(this.goalChip(`Pick <b>${n}</b> apples`, n));
    await this.say(`Can you pick ${WORDS[n]} apples for Benny? Tap the apples on the tree!`);
    this.picking = true;
    await new Promise<void>((r) => (this.resolvePick = r));
    ui.setPanel(null);
    await this.correct(undefined, `${WORDS[n][0].toUpperCase() + WORDS[n].slice(1)} apples! You counted perfectly!`);
    await this.bennyEats();
  }

  private pickApple(apple: THREE.Group): void {
    if (!this.picking) return;
    this.untap(apple);
    this.treeApples = this.treeApples.filter((a) => a !== apple);
    this.count++;
    const idx = this.count - 1;
    if (this.count >= this.target) this.picking = false;
    sound.play('pop');
    // stack apples in a heap so each one stays visible
    const layer = Math.floor(idx / 5);
    const ang = (idx % 5) * ((Math.PI * 2) / 5) + layer * 0.6;
    const r = layer === 0 ? 0.45 : layer === 1 ? 0.3 : 0;
    const local = new THREE.Vector3(Math.cos(ang) * r, 0.6 + layer * 0.35, Math.sin(ang) * r);
    const end = this.basket.localToWorld(local.clone());
    const start = apple.position.clone();
    void tween(0.6, (k) => {
      apple.position.lerpVectors(start, end, k);
      apple.position.y += Math.sin(k * Math.PI) * 1.5;
      apple.rotation.x = k * 6;
    }, { ease: Ease.inOutCubic }).then(() => {
      apple.rotation.set(0, 0, 0);
      this.inBasket.push(apple);
      this.setCounter(idx + 1);
      void ui.say(`${WORDS[idx + 1][0].toUpperCase() + WORDS[idx + 1].slice(1)}!`);
      sound.play('click');
      if (idx + 1 >= this.target) setTimeout(() => this.resolvePick?.(), 900);
    });
  }

  private setCounter(n: number, hidden = false): void {
    this.counter.textContent = String(n);
    const label = this.counter.parentElement as HTMLElement;
    label.style.opacity = hidden ? '0' : '1';
    label.classList.remove('bump');
    void label.offsetWidth;
    label.classList.add('bump');
  }

  private goalChip(html: string, n: number): HTMLElement {
    const el = document.createElement('div');
    el.className = 'target-chip';
    el.innerHTML = `${html} <span class="dots">${'🍎'.repeat(n)}</span>`;
    return el;
  }

  private async bennyEats(): Promise<void> {
    sound.play('pop');
    const g = this.bear.group;
    await tween(0.6, (k) => (g.position.y = Math.sin(k * Math.PI) * 0.6), { ease: Ease.linear });
    const all = [...this.inBasket, ...this.onFrame];
    all.forEach((a, i) => void tween(0.3, (k) => a.scale.setScalar(Math.max(0.01, 1.15 * (1 - k))), { delay: i * 0.05 }));
    await wait(0.4 + all.length * 0.05);
    all.forEach((a) => a.removeFromParent());
    this.inBasket = [];
    this.onFrame = [];
    this.setCounter(0, true);
    void this.say('Yum yum! Thank you!', 'benny');
    await wait(1.2);
  }

  // ---------------------------------------------------------------- how many?

  private async countRound(n: number): Promise<void> {
    this.treeApples.forEach((a) => this.untap(a));
    for (let i = 0; i < n; i++) {
      const a = shadowy(makeApple(i % 3 === 2 ? 0x8ee04a : PALETTE.red));
      const c = i % 5;
      const r = Math.floor(i / 5);
      a.position.copy(this.frame.localToWorld(new THREE.Vector3(-1.68 + c * 0.84, 0.32, -0.42 + r * 0.84)));
      a.scale.setScalar(0.01);
      void tween(0.4, (k) => a.scale.setScalar(Math.max(0.01, k * 1.15)), { ease: Ease.outBack, delay: i * 0.08 });
      this.root.add(a);
      this.onFrame.push(a);
    }
    sound.play('pop');
    await wait(0.4 + n * 0.08);
    await this.say('How many apples are on the blanket? Count them, then tap the number!');
    const options = shuffle([...new Set([n, n + 1 > 10 ? n - 2 : n + 1, n - 1 < 1 ? n + 2 : n - 1])]);
    const answer = await ui.choices(options.map((v) => ({ label: String(v), value: v })), 'numbers');
    if (!this.alive) return;
    if (answer === n) {
      await this.countTogether(n);
      await this.correct(undefined, `Yes! There are ${WORDS[n]} apples!`);
    } else {
      await this.wrong("Let's count them together!");
      await this.countTogether(n);
      await this.say(`There are ${WORDS[n]} apples!`);
    }
    await this.bennyEats();
  }

  private async countTogether(n: number): Promise<void> {
    for (let i = 0; i < n; i++) {
      const a = this.onFrame[i];
      const y = a.position.y;
      sound.play('step');
      void to(a.position, { y: y + 0.6 }, 0.18, { ease: Ease.outQuad }).then(() => to(a.position, { y }, 0.25, { ease: Ease.outBounce }));
      FX.sparkle(this.root, a.position.clone().add(new THREE.Vector3(0, 0.5, 0)));
      await ui.say(`${WORDS[i + 1]}`);
    }
  }
}
