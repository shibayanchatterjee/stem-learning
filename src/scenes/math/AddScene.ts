import * as THREE from 'three';
import { ActivityScene, shuffle } from '../ActivityScene';
import { mat, PALETTE } from '../../core/materials';
import { makeApple, makeBasket, makeBear, makeBird, makeTable, type Bear } from '../../models/props';
import { mesh, shadowy, makeTree } from '../../models/world';
import { ui } from '../../core/ui';
import { sound } from '../../core/audio';
import { FX } from '../../core/fx';
import { tween, to, wait, Ease } from '../../core/tween';

// Maths 2 — "Add & Take Away": addition by combining two groups and
// subtraction by taking some away, within 10, always shown with real objects.

type Round = { op: '+'; a: number; b: number } | { op: '-'; a: number; b: number };
const ROUNDS: Round[] = [
  { op: '+', a: 2, b: 1 },
  { op: '+', a: 3, b: 2 },
  { op: '-', a: 5, b: 2 },
  { op: '+', a: 4, b: 3 },
  { op: '-', a: 8, b: 3 },
];

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

export class AddScene extends ActivityScene {
  readonly id = 'math-add';
  private bear!: Bear;
  private basket = makeBasket(1);
  private plates: THREE.Group[] = [];
  private apples: THREE.Group[] = [];

  setup(): void {
    this.buildStage(11, { clear: 7.5, trees: 3 });
    const bigTree = makeTree('round', 1.8);
    bigTree.position.set(-5, 0, -3.5);
    this.root.add(shadowy(bigTree));

    const table = makeTable(7, 2.6, 1.1, 0xf3c78f);
    table.position.set(0, 0, 1.6);
    this.root.add(shadowy(table));
    // left plate, right plate, big middle plate (for take-away)
    [[-1.9, 1.3], [1.9, 1.3], [0, 2.6]].forEach(([x, w]) => {
      const plate = new THREE.Group();
      plate.position.set(x, 1.22, 1.6);
      const disc = mesh(new THREE.CylinderGeometry(1, 0.85, 0.12, 36), mat(PALETTE.white, { rough: 0.25 }));
      disc.scale.set(w, 1, 0.9);
      plate.add(disc);
      plate.add(mesh(new THREE.TorusGeometry(0.92, 0.05, 8, 36).rotateX(Math.PI / 2), mat(PALETTE.teal, { rough: 0.3 }), 0, 0.07, 0));
      (plate.children[1] as THREE.Mesh).scale.set(w, 1, 0.9);
      plate.visible = false;
      this.plates.push(plate);
      this.root.add(plate);
    });
    this.basket.position.set(4.6, 0, 1.8);
    this.root.add(shadowy(this.basket));

    this.bear = makeBear(1.15);
    this.bear.group.position.set(0, 0, -1.4);
    this.root.add(this.bear.group);
    this.pip.group.position.set(-4.6, 0, 1.4);
    this.pip.group.rotation.y = 0.6;
    this.root.add(this.pip.group);
    this.onUpdate((_, t) => (this.bear.head.rotation.z = Math.sin(t * 1.4) * 0.08));
    this.app.setCamera({ x: 0, y: 7, z: 11 }, { x: 0, y: 0.7, z: 1.6 });
  }

  async enter(): Promise<void> {
    await this.tell(['Benny is having a picnic! Let\'s do some apple maths together.']);
    await this.tell(['Adding means putting groups together. Taking away means some go away!'], 'benny');
    for (const round of ROUNDS) {
      if (round.op === '+') await this.addRound(round.a, round.b);
      else await this.takeRound(round.a, round.b);
      if (!this.alive) return;
    }
    await this.finish([
      'You can add and take away! That\'s real maths!',
      'Adding makes more. Taking away makes less.',
    ]);
  }

  private placeApples(plate: THREE.Group, n: number, perRow: number, delay = 0): THREE.Group[] {
    const list: THREE.Group[] = [];
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / perRow);
      const inRow = Math.min(perRow, n - row * perRow);
      const col = i % perRow;
      const a = shadowy(makeApple());
      a.position.copy(plate.position).add(new THREE.Vector3((col - (inRow - 1) / 2) * 0.62, 0.35, (row - 0.5) * 0.6 * (n > perRow ? 1 : 0)));
      a.scale.setScalar(0.01);
      void tween(0.4, (k) => a.scale.setScalar(Math.max(0.01, k)), { ease: Ease.outBack, delay: delay + i * 0.08 });
      this.root.add(a);
      list.push(a);
    }
    return list;
  }

  private showPlates(which: number[]): void {
    this.plates.forEach((p, i) => {
      const show = which.includes(i);
      if (show && !p.visible) {
        p.visible = true;
        p.scale.setScalar(0.01);
        void to(p.scale, { x: 1, y: 1, z: 1 }, 0.4, { ease: Ease.outBack });
      } else if (!show) p.visible = false;
    });
  }

  private sentence(text: string): void {
    const el = document.createElement('div');
    el.className = 'target-chip equation';
    el.innerHTML = text;
    ui.setPanel(el);
  }

  private async ask(answer: number): Promise<number> {
    const set = new Set([answer]);
    for (const d of shuffle([1, -1, 2, -2])) {
      if (set.size >= 3) break;
      if (answer + d >= 0 && answer + d <= 10) set.add(answer + d);
    }
    return ui.choices(shuffle([...set]).map((v) => ({ label: String(v), value: v })), 'numbers');
  }

  private async addRound(a: number, b: number): Promise<void> {
    this.showPlates([0, 1]);
    await wait(0.3);
    const left = this.placeApples(this.plates[0], a, 3);
    const right = this.placeApples(this.plates[1], b, 3, 0.3);
    this.apples = [...left, ...right];
    sound.play('pop');
    this.sentence(`<b>${a}</b> 🍎 + <b>${b}</b> 🍎 = <b class="q">?</b>`);
    await this.say(`Here are ${WORDS[a]} apples, and here are ${WORDS[b]} more. How many apples altogether?`, 'benny');
    const pick = await this.ask(a + b);
    if (!this.alive) return;
    if (pick !== a + b) {
      await this.wrong("Let's put them in the basket and count them all!");
    }
    await this.toBasket(this.apples, true);
    this.sentence(`<b>${a}</b> 🍎 + <b>${b}</b> 🍎 = <b class="a">${a + b}</b>`);
    if (pick === a + b) await this.correct(undefined, `Yes! ${WORDS[a]} plus ${WORDS[b]} makes ${WORDS[a + b]}!`);
    else await this.say(`${WORDS[a]} plus ${WORDS[b]} makes ${WORDS[a + b]}!`);
    await this.clearRound();
  }

  private async takeRound(a: number, b: number): Promise<void> {
    this.showPlates([2]);
    await wait(0.3);
    this.apples = this.placeApples(this.plates[2], a, 4);
    sound.play('pop');
    this.sentence(`<b>${a}</b> 🍎 − <b>${b}</b> 🐦 = <b class="q">?</b>`);
    await this.say(`Benny has ${WORDS[a]} apples. But look! A hungry bird is coming!`);
    await this.birdTakes(b);
    await this.say(`The bird took ${WORDS[b]} apples. How many apples are left?`, 'benny');
    const pick = await this.ask(a - b);
    if (!this.alive) return;
    if (pick !== a - b) await this.wrong("Let's count the apples that are left!");
    await this.toBasket(this.apples, true);
    this.sentence(`<b>${a}</b> 🍎 − <b>${b}</b> 🐦 = <b class="a">${a - b}</b>`);
    if (pick === a - b) await this.correct(undefined, `Yes! ${WORDS[a]} take away ${WORDS[b]} leaves ${WORDS[a - b]}!`);
    else await this.say(`${WORDS[a]} take away ${WORDS[b]} leaves ${WORDS[a - b]}!`);
    await this.clearRound();
  }

  private async birdTakes(n: number): Promise<void> {
    const bird = makeBird(PALETTE.blue, 1.1);
    const taken = this.apples.splice(this.apples.length - n, n);
    bird.group.position.set(-9, 5, 1.6);
    this.root.add(bird.group);
    let flapping = true;
    const flap = (t: number) => {
      if (!flapping) return;
      const s = Math.sin(t * 22) * 0.7;
      bird.wings[0].rotation.z = s;
      bird.wings[1].rotation.z = -s;
    };
    this.onUpdate((_, t) => flap(t));
    sound.play('whoosh');
    bird.group.rotation.y = Math.PI / 2;
    for (const apple of taken) {
      const p = apple.position;
      await to(bird.group.position, { x: p.x, y: p.y + 0.55, z: p.z }, 0.7, { ease: Ease.inOutCubic });
      sound.play('pop');
      bird.group.attach(apple);
    }
    await to(bird.group.position, { x: 10, y: 7 }, 1.2, { ease: Ease.inQuad });
    flapping = false;
    bird.group.removeFromParent();
  }

  private async toBasket(apples: THREE.Group[], count: boolean): Promise<void> {
    for (let i = 0; i < apples.length; i++) {
      const a = apples[i];
      const start = a.position.clone();
      const end = this.basket.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.7, 0.75 + i * 0.03, (Math.random() - 0.5) * 0.7));
      sound.play('step');
      await tween(0.35, (k) => {
        a.position.lerpVectors(start, end, k);
        a.position.y += Math.sin(k * Math.PI) * 1.2;
      }, { ease: Ease.inOutCubic });
      FX.sparkle(this.root, end.clone().add(new THREE.Vector3(0, 0.5, 0)));
      if (count) await ui.say(WORDS[i + 1]);
    }
  }

  private async clearRound(): Promise<void> {
    await wait(0.4);
    this.apples.forEach((a, i) => void tween(0.3, (k) => a.scale.setScalar(Math.max(0.01, 1 - k)), { delay: i * 0.04 }));
    await wait(0.5 + this.apples.length * 0.04);
    this.apples.forEach((a) => a.removeFromParent());
    this.apples = [];
    ui.setPanel(null);
  }
}
