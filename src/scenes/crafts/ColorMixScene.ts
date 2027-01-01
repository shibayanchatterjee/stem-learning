import * as THREE from 'three';
import { ActivityScene } from '../ActivityScene';
import { mat, uniqueMat, PALETTE } from '../../core/materials';
import { makeTable } from '../../models/props';
import { mesh, shadowy } from '../../models/world';
import { ui } from '../../core/ui';
import { sound } from '../../core/audio';
import { FX, burst } from '../../core/fx';
import { tween, to, wait, Ease } from '../../core/tween';

// Crafts 1 — "Color Mixer": primary colours (red, yellow, blue) mix into
// secondary colours (orange, green, purple). Paint the island back to life!

type Primary = 'red' | 'yellow' | 'blue';
type Mixed = 'orange' | 'green' | 'purple';

const PRIMARY_HEX: Record<Primary, number> = { red: 0xff3b47, yellow: 0xffd23f, blue: 0x2f7bff };
const MIX_HEX: Record<Mixed, number> = { orange: 0xff8a1f, green: 0x3cc65a, purple: 0x9b4fd9 };
const RECIPES: Record<Mixed, [Primary, Primary]> = {
  orange: ['red', 'yellow'],
  green: ['yellow', 'blue'],
  purple: ['red', 'blue'],
};

function mixOf(a: Primary, b: Primary): Mixed | Primary {
  if (a === b) return a;
  for (const [m, [x, y]] of Object.entries(RECIPES) as [Mixed, [Primary, Primary]][]) {
    if ((a === x && b === y) || (a === y && b === x)) return m;
  }
  return a;
}

const hexOf = (c: Mixed | Primary) => (c in MIX_HEX ? MIX_HEX[c as Mixed] : PRIMARY_HEX[c as Primary]);

const GRAY = 0xc9ccd4;

interface Paintable {
  target: Mixed;
  group: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
  intro: string;
  done: string;
}

export class ColorMixScene extends ActivityScene {
  readonly id = 'crafts-color';
  private pots = new Map<Primary, THREE.Group>();
  private potHome = new Map<Primary, THREE.Vector3>();
  private bowlLiquid!: THREE.Mesh;
  private liquidMat = uniqueMat(0xffffff, { rough: 0.15 });
  private stream!: THREE.Mesh;
  private streamMat = uniqueMat(0xffffff, { rough: 0.2 });
  private items: Paintable[] = [];
  private arrow!: THREE.Group;
  private picks: Primary[] = [];
  private busy = true;
  private resolveRound?: () => void;
  private current?: Paintable;

  setup(): void {
    this.buildStage(11, { clear: 7, trees: 5, grass: 0xa6d98f });
    const table = makeTable(8.5, 3.2, 1.2, 0xf3c78f);
    table.position.set(0, 0, 1.8);
    this.root.add(shadowy(table));

    // mixing bowl
    const bowl = new THREE.Group();
    bowl.position.set(0, 1.31, 1.0);
    const bowlGeo = new THREE.SphereGeometry(0.9, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    bowl.add(mesh(bowlGeo, mat(PALETTE.white, { rough: 0.25, side: THREE.DoubleSide }), 0, 0.75, 0));
    const rim = mesh(new THREE.TorusGeometry(0.9, 0.06, 10, 40), mat(PALETTE.white, { rough: 0.25 }), 0, 0.75, 0);
    rim.rotation.x = Math.PI / 2;
    bowl.add(rim);
    this.bowlLiquid = mesh(new THREE.CylinderGeometry(0.78, 0.5, 0.3, 32), this.liquidMat, 0, 0.3, 0);
    this.bowlLiquid.scale.set(0.01, 0.01, 0.01);
    bowl.add(this.bowlLiquid);
    this.root.add(bowl);

    // paint pots: one row in front of the bowl
    (['red', 'yellow', 'blue'] as Primary[]).forEach((c, i) => {
      const pot = this.makePot(PRIMARY_HEX[c]);
      const home = new THREE.Vector3(-2.6 + i * 2.6, 1.31, 2.7);
      pot.position.copy(home);
      this.potHome.set(c, home);
      this.pots.set(c, pot);
      this.root.add(pot);
      this.tap(pot, () => void this.pickPot(c));
    });

    this.stream = mesh(new THREE.CylinderGeometry(0.08, 0.08, 1, 10), this.streamMat);
    this.stream.visible = false;
    this.root.add(this.stream);

    // grey things to paint
    this.items = [this.makeFlower(), this.makeLeaves(), this.makeButterfly()];
    this.items.forEach((it, i) => {
      it.group.position.set(-4 + i * 4, 0, -2.6);
      this.root.add(it.group);
    });
    this.arrow = new THREE.Group();
    const cone = mesh(new THREE.ConeGeometry(0.3, 0.6, 16), mat(PALETTE.pink, { emissive: PALETTE.pink, emissiveIntensity: 0.4 }));
    cone.rotation.x = Math.PI;
    this.arrow.add(cone);
    this.root.add(this.arrow);
    this.onUpdate((_, t) => {
      if (this.current) {
        const p = this.current.group.position;
        this.arrow.position.set(p.x, 4.4 + Math.sin(t * 4) * 0.2, p.z);
        this.arrow.visible = true;
      } else this.arrow.visible = false;
    });

    this.pip.group.position.set(5.4, 0, 0.2);
    this.pip.group.rotation.y = -0.7;
    this.root.add(this.pip.group);
    this.app.setCamera({ x: 0, y: 7.5, z: 12 }, { x: 0, y: 1.5, z: 0.5 });
  }

  private makePot(color: number): THREE.Group {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.5, 0.45, 0.8, 28, 1, true), mat(0xe8edf5, { metal: 0.5, rough: 0.3, side: THREE.DoubleSide }), 0, 0.4, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.05, 28), mat(color, { rough: 0.15 }), 0, 0.68, 0));
    const drip = mesh(new THREE.CylinderGeometry(0.505, 0.505, 0.25, 28, 1, true), mat(color, { rough: 0.2 }), 0, 0.68, 0);
    g.add(drip);
    const label = mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 28), mat(0xe8edf5, { metal: 0.5, rough: 0.3 }), 0, 0.02, 0);
    g.add(label);
    return shadowy(g);
  }

  private makeFlower(): Paintable {
    const g = new THREE.Group();
    const mats = [uniqueMat(GRAY, { rough: 0.5 })];
    g.add(mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.4, 8), mat(0x3aa65a), 0, 1.2, 0));
    const leaf = mesh(new THREE.SphereGeometry(0.3, 12, 8), mat(0x3aa65a), 0.3, 1, 0);
    leaf.scale.set(1.5, 0.3, 0.7);
    g.add(leaf);
    const head = new THREE.Group();
    head.position.y = 2.6;
    head.rotation.x = 0.4;
    head.add(mesh(new THREE.SphereGeometry(0.3, 16, 12), mat(0x7a4a22, { rough: 0.8 })));
    for (let i = 0; i < 8; i++) {
      const p = mesh(new THREE.SphereGeometry(0.32, 14, 10), mats[0]);
      const a = (i / 8) * Math.PI * 2;
      p.position.set(Math.cos(a) * 0.55, Math.sin(a) * 0.55, -0.05);
      p.scale.set(1, 0.55, 0.25);
      p.rotation.z = a;
      head.add(p);
    }
    g.add(head);
    return { target: 'orange', group: shadowy(g), mats, intro: 'This flower lost its color! It wants to be ORANGE.', done: 'Red and yellow make orange!' };
  }

  private makeLeaves(): Paintable {
    const g = new THREE.Group();
    const mats = [uniqueMat(GRAY, { rough: 0.7, flat: true }), uniqueMat(GRAY, { rough: 0.7, flat: true })];
    g.add(mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.6, 8), mat(PALETTE.woodDark), 0, 0.8, 0));
    [
      [0, 2.2, 0, 1.05, 0],
      [0.7, 1.8, 0.2, 0.75, 1],
      [-0.65, 1.85, 0, 0.8, 1],
      [0.1, 2.85, -0.1, 0.7, 0],
    ].forEach(([x, y, z, s, m]) => g.add(mesh(new THREE.IcosahedronGeometry(s, 1), mats[m], x, y, z)));
    return { target: 'green', group: shadowy(g), mats, intro: 'This tree wants its leaves to be GREEN again.', done: 'Yellow and blue make green!' };
  }

  private makeButterfly(): Paintable {
    const g = new THREE.Group();
    const mats = [uniqueMat(GRAY, { rough: 0.45, side: THREE.DoubleSide })];
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 2, 8), mat(PALETTE.woodDark), 0, 1, 0));
    const fly = new THREE.Group();
    fly.position.y = 2.5;
    const body = mesh(new THREE.CapsuleGeometry(0.1, 0.7, 6, 10), mat(0x2b2b3a));
    fly.add(body);
    const wings: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      for (const [y, s] of [
        [0.18, 0.62],
        [-0.25, 0.45],
      ]) {
        const geo = new THREE.CircleGeometry(s, 24);
        geo.translate(s * 0.9 * side, 0, 0);
        const w = mesh(geo, mats[0], 0, y, 0);
        w.scale.y = 0.8;
        wings.push(w);
        fly.add(w);
      }
    }
    for (const side of [-1, 1]) {
      const ant = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 6), mat(0x2b2b3a), side * 0.08, 0.55, 0);
      ant.rotation.z = -side * 0.4;
      fly.add(ant);
    }
    g.add(fly);
    this.onUpdate((_, t) => {
      const flap = Math.sin(t * 6) * 0.5;
      wings.forEach((w, i) => (w.rotation.y = (i < 2 ? 1 : -1) * flap));
    });
    return { target: 'purple', group: shadowy(g), mats, intro: 'The butterfly wants PURPLE wings!', done: 'Red and blue make purple!' };
  }

  async enter(): Promise<void> {
    await this.tell([
      'Welcome to the Rainbow Studio! Oh no, the island has lost its colors!',
      'We only have three paints: red, yellow and blue. These are called primary colors.',
      'If we mix two of them together, we make a brand new color! Let\'s try!',
    ]);
    for (const item of this.items) {
      this.current = item;
      await this.playRound(item);
      if (!this.alive) return;
    }
    this.current = undefined;
    await this.finish([
      'We brought the colors back! Look how beautiful!',
      'Red, yellow and blue are primary colors. Mixing them makes orange, green and purple!',
    ]);
  }

  private async playRound(item: Paintable): Promise<void> {
    this.picks = [];
    ui.setPanel(this.targetChip(item.target));
    await this.say(`${item.intro} Tap two paint pots to mix them.`);
    this.busy = false;
    await new Promise<void>((r) => (this.resolveRound = r));
    ui.setPanel(null);
  }

  private targetChip(target: Mixed): HTMLElement {
    const el = document.createElement('div');
    el.className = 'target-chip';
    const css = '#' + MIX_HEX[target].toString(16).padStart(6, '0');
    el.innerHTML = `<span class="swatch" style="background:${css}"></span> Make <b style="color:${css}">${target.toUpperCase()}</b>`;
    return el;
  }

  private async pickPot(color: Primary): Promise<void> {
    if (this.busy || !this.current) return;
    this.busy = true;
    this.picks.push(color);
    await this.pour(color);
    if (this.picks.length === 1) {
      void this.say(`${color[0].toUpperCase() + color.slice(1)}! Now pick another color.`);
      this.busy = false;
      return;
    }
    const [a, b] = this.picks;
    const result = mixOf(a, b);
    const item = this.current;
    if (result === item.target) {
      await this.paint(item);
      await this.correct(undefined, `${item.done} Hooray!`);
      await this.emptyBowl();
      this.resolveRound?.();
      return;
    }
    if (a === b) {
      await this.wrong(`${a[0].toUpperCase() + a.slice(1)} and ${a} is still ${a}! Let's pick two different colors.`);
    } else {
      await this.wrong(`${a[0].toUpperCase() + a.slice(1)} and ${b} make ${result}! But we need ${item.target}. Let's try again.`);
    }
    await this.emptyBowl();
    this.picks = [];
    this.busy = false;
  }

  private async pour(color: Primary): Promise<void> {
    const pot = this.pots.get(color)!;
    const home = this.potHome.get(color)!;
    const fromRight = home.x >= 0;
    const above = new THREE.Vector3(fromRight ? 1.2 : -1.2, 2.9, 1.0);
    await to(pot.position, { x: above.x, y: above.y, z: above.z }, 0.5, { ease: Ease.inOutCubic });
    const tilt = fromRight ? 1.9 : -1.9;
    await to(pot.rotation, { z: tilt }, 0.35);
    // paint stream into the bowl
    sound.play('pour');
    this.streamMat.color.set(PRIMARY_HEX[color]);
    this.stream.position.set(fromRight ? 0.35 : -0.35, 2.4, 1.0);
    this.stream.scale.set(1, 0.01, 1);
    this.stream.visible = true;
    await tween(0.3, (k) => {
      this.stream.scale.y = Math.max(0.01, k * 1.2);
      this.stream.position.y = 2.75 - k * 0.6;
    });
    const first = this.picks.length === 1;
    const startColor = this.liquidMat.color.clone();
    const endColor = new THREE.Color(first ? PRIMARY_HEX[color] : hexOf(mixOf(this.picks[0], color)));
    if (first) startColor.copy(endColor);
    const s0 = this.bowlLiquid.scale.x;
    const s1 = first ? 0.75 : 1;
    await tween(0.9, (k) => {
      this.liquidMat.color.copy(startColor).lerp(endColor, k);
      this.bowlLiquid.scale.set(s0 + (s1 - s0) * k, s0 + (s1 - s0) * k, s0 + (s1 - s0) * k);
    });
    this.stream.visible = false;
    if (!first) FX.sparkle(this.root, new THREE.Vector3(0, 2.4, 1.0), endColor.getHex());
    await to(pot.rotation, { z: 0 }, 0.3);
    await to(pot.position, { x: home.x, y: home.y, z: home.z }, 0.5, { ease: Ease.inOutCubic });
  }

  private async paint(item: Paintable): Promise<void> {
    const color = new THREE.Color(MIX_HEX[item.target]);
    const from = new THREE.Color(GRAY);
    const p = item.group.position.clone().add(new THREE.Vector3(0, 2.4, 0));
    // a blob of paint flies from the bowl to the item
    const blob = mesh(new THREE.SphereGeometry(0.3, 16, 12), mat(color.getHex(), { rough: 0.2 }), 0, 2.4, 1.0);
    this.root.add(blob);
    const start = blob.position.clone();
    sound.play('whoosh');
    await tween(0.6, (k) => {
      blob.position.lerpVectors(start, p, k);
      blob.position.y += Math.sin(k * Math.PI) * 2;
    }, { ease: Ease.inOutCubic });
    blob.removeFromParent();
    FX.sparkle(this.root, p, color.getHex());
    burst(this.root, p, { count: 40, colors: [color.getHex(), 0xffffff], speed: 2.5, up: 4, gravity: 7, life: 1.4 });
    sound.play('sparkle');
    await tween(0.8, (k) => item.mats.forEach((m) => m.color.copy(from).lerp(color, k)));
    await tween(0.5, (k) => item.group.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.15), { ease: Ease.linear });
  }

  private async emptyBowl(): Promise<void> {
    const s = this.bowlLiquid.scale.x;
    await tween(0.4, (k) => this.bowlLiquid.scale.setScalar(Math.max(0.01, s * (1 - k))));
    await wait(0.1);
  }
}
