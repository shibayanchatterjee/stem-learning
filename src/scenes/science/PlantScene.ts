import * as THREE from 'three';
import { ActivityScene } from '../ActivityScene';
import { mat, glow, PALETTE } from '../../core/materials';
import { makeTable } from '../../models/props';
import { mesh, shadowy, makeCloud } from '../../models/world';
import { ui } from '../../core/ui';
import { sound } from '../../core/audio';
import { FX, burst } from '../../core/fx';
import { tween, to, wait, Ease } from '../../core/tween';

// Science 2 — "Grow a Sunflower": what living plants need
// (soil, water, sunlight, air) and the stages of growth.

interface Step {
  question: string;
  options: { label: string; value: string }[];
  answer: string;
  wrongWhy: Record<string, string>;
  success: string;
}

const STEPS: Step[] = [
  {
    question: 'This little seed wants to grow! First it needs a cozy home. Where should we plant it?',
    options: [
      { label: '🟫 Soil', value: 'soil' },
      { label: '🍬 Candy jar', value: 'candy' },
      { label: '🧊 Ice cubes', value: 'ice' },
    ],
    answer: 'soil',
    wrongWhy: { candy: 'Candy is yummy for us, but seeds cannot grow in candy!', ice: 'Brrr! Ice is too cold for a seed to grow.' },
    success: 'Yes! Seeds grow in soil. Soil gives plants food and holds their roots.',
  },
  {
    question: 'The seed is thirsty! What should we give it to drink?',
    options: [
      { label: '💧 Water', value: 'water' },
      { label: '🥤 Fizzy drink', value: 'soda' },
      { label: '🥛 Milk', value: 'milk' },
    ],
    answer: 'water',
    wrongWhy: { soda: 'Fizzy drinks are full of sugar. Plants need plain water.', milk: 'Milk is great for our bones, but plants drink water.' },
    success: 'Yes! Plants drink water through their roots. Look, a little sprout!',
  },
  {
    question: 'Plants make their food from light. What does our sprout need now?',
    options: [
      { label: '☀️ Sunshine', value: 'sun' },
      { label: '🌑 A dark box', value: 'dark' },
      { label: '🎈 Balloons', value: 'balloon' },
    ],
    answer: 'sun',
    wrongWhy: { dark: 'In the dark a plant cannot make its food. It needs light!', balloon: 'Balloons are fun, but they do not help plants grow.' },
    success: 'Yes! Sunshine gives plants energy. Watch it grow!',
  },
  {
    question: 'Plants also breathe! What do the leaves need?',
    options: [
      { label: '💨 Fresh air', value: 'air' },
      { label: '🧱 Bricks', value: 'bricks' },
      { label: '🎮 Video games', value: 'games' },
    ],
    answer: 'air',
    wrongWhy: { bricks: 'Bricks would squash our plant!', games: 'Ha ha! Plants do not play games. They need air.' },
    success: 'Yes! Leaves take in air. Now something magical will happen...',
  },
];

export class PlantScene extends ActivityScene {
  readonly id = 'science-plant';
  private pot = new THREE.Group();
  private soil!: THREE.Mesh;
  private seed!: THREE.Mesh;
  private plant = new THREE.Group();
  private stem!: THREE.Mesh;
  private leaves: THREE.Mesh[] = [];
  private flower = new THREE.Group();
  private sun = new THREE.Group();
  private cloud = makeCloud(1.15);
  private sunLight = new THREE.PointLight(0xffe7a0, 0, 30, 1);
  private bees: THREE.Group[] = [];

  setup(): void {
    this.buildStage(11, { clear: 7, trees: 5, avoid: [{ x: 0, z: -9, r: 6 }] });
    const table = makeTable(3.4, 2.4, 1.0, 0xf3c78f);
    table.position.set(0, 0, 0.8);
    this.root.add(shadowy(table));

    // terracotta pot (starts empty)
    this.pot.position.set(0, 1.11, 0.8);
    const clay = mat(0xd8794a, { rough: 0.8 });
    this.pot.add(mesh(new THREE.CylinderGeometry(0.85, 0.6, 1.2, 32, 1, true), mat(0xd8794a, { rough: 0.8, side: THREE.DoubleSide }), 0, 0.6, 0));
    this.pot.add(mesh(new THREE.CircleGeometry(0.6, 32).rotateX(-Math.PI / 2), clay, 0, 0.02, 0));
    const rim = mesh(new THREE.TorusGeometry(0.88, 0.12, 12, 36), mat(0xc4683c, { rough: 0.8 }), 0, 1.2, 0);
    rim.rotation.x = Math.PI / 2;
    this.pot.add(rim);
    this.soil = mesh(new THREE.CylinderGeometry(0.82, 0.62, 1, 32), mat(0x6b4226, { rough: 1 }), 0, 0.55, 0);
    this.soil.scale.set(1, 0.01, 1);
    this.soil.visible = false;
    this.pot.add(this.soil);
    this.seed = mesh(new THREE.SphereGeometry(0.12, 12, 8), mat(0x8a5a2b, { rough: 0.6 }), 0, 3, 0);
    this.seed.scale.set(1, 1.4, 1);
    this.seed.visible = false;
    this.pot.add(this.seed);
    this.root.add(shadowy(this.pot));

    // plant parts (grown later)
    this.plant.position.set(0, 2.15, 0.8);
    const stemGeo = new THREE.CylinderGeometry(0.06, 0.09, 1, 10);
    stemGeo.translate(0, 0.5, 0);
    this.stem = mesh(stemGeo, mat(0x3aa65a, { rough: 0.6 }));
    this.stem.scale.set(1, 0.001, 1);
    this.plant.add(this.stem);
    const leafGeo = new THREE.SphereGeometry(0.3, 14, 10);
    leafGeo.translate(0.3, 0, 0);
    for (let i = 0; i < 6; i++) {
      const leaf = mesh(leafGeo, mat(i % 2 ? 0x4cbb3b : 0x5fcf4a, { rough: 0.6 }));
      leaf.scale.set(0.001, 0.001, 0.001);
      leaf.position.y = 0.25 + Math.floor(i / 2) * 0.7;
      leaf.rotation.y = (i % 2 ? Math.PI : 0) + Math.floor(i / 2) * 0.6;
      leaf.rotation.z = 0.35;
      leaf.userData.final = new THREE.Vector3(1.3, 0.25, 0.7);
      this.leaves.push(leaf);
      this.plant.add(leaf);
    }
    // sunflower head
    this.flower.add(mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.16, 32).rotateX(Math.PI / 2), mat(0x6b3d1e, { rough: 0.9 })));
    for (let i = 0; i < 16; i++) {
      const petal = mesh(new THREE.SphereGeometry(0.22, 10, 8), mat(PALETTE.yellow, { rough: 0.45 }));
      const a = (i / 16) * Math.PI * 2;
      petal.position.set(Math.cos(a) * 0.65, Math.sin(a) * 0.65, -0.02);
      petal.scale.set(1.5, 0.55, 0.2);
      petal.rotation.z = a;
      this.flower.add(petal);
    }
    this.flower.scale.setScalar(0.001);
    this.flower.rotation.x = -0.2;
    this.plant.add(this.flower);
    this.root.add(this.plant);

    // sky helpers: sun hidden behind a cloud
    this.sun.position.set(4.2, 6.4, -5);
    this.sun.add(mesh(new THREE.SphereGeometry(1, 24, 16), glow(0xffd23f, 1.3)));
    for (let i = 0; i < 10; i++) {
      const ray = mesh(new THREE.ConeGeometry(0.18, 0.7, 8), glow(0xffe066, 1.2));
      const a = (i / 10) * Math.PI * 2;
      ray.position.set(Math.cos(a) * 1.45, Math.sin(a) * 1.45, 0);
      ray.rotation.z = a - Math.PI / 2;
      this.sun.add(ray);
    }
    this.sun.add(this.sunLight);
    this.sun.scale.setScalar(0.8);
    this.root.add(this.sun);
    this.cloud.position.set(4.1, 6.3, -3.9);
    this.root.add(this.cloud);

    this.pip.group.position.set(-3.2, 0, -0.2);
    this.pip.group.rotation.y = 0.6;
    this.root.add(this.pip.group);
    this.onUpdate((dt, t) => {
      this.sun.rotation.z += dt * 0.3;
      this.plant.rotation.z = Math.sin(t * 1.3) * 0.03;
      this.bees.forEach((b, i) => {
        const a = t * 1.6 + i * 2.1;
        b.position.set(Math.cos(a) * 1.6, this.plant.position.y + 3 + Math.sin(t * 3 + i) * 0.3, this.plant.position.z + Math.sin(a) * 1.6);
        b.rotation.y = -a;
      });
    });
    this.app.setCamera({ x: 0, y: 5, z: 10.5 }, { x: 0.6, y: 3, z: 0 });
  }

  async enter(): Promise<void> {
    await this.tell([
      'Welcome to the Garden Lab! Plants are living things, just like us.',
      'Let\'s help a tiny seed grow into a big, tall sunflower!',
    ]);
    for (let i = 0; i < STEPS.length; i++) {
      await this.playStep(STEPS[i], i);
      if (!this.alive) return;
    }
    await this.bloom();
    await this.quiz();
    await this.finish([
      'Plants need soil, water, sunlight and air to grow.',
      'You are a super gardener!',
    ]);
  }

  private async playStep(step: Step, index: number): Promise<void> {
    await this.say(step.question);
    const used = new Set<string>();
    for (;;) {
      const choice = await ui.choices(step.options.map((o) => ({ ...o, disabled: used.has(o.value), wide: true })));
      if (!this.alive) return;
      if (choice === step.answer) break;
      used.add(choice);
      await this.wrong(step.wrongWhy[choice]);
      await this.say('Try another one!');
    }
    await this.grow(index);
    await this.correct(undefined, step.success);
  }

  private async grow(index: number): Promise<void> {
    switch (index) {
      case 0: {
        // soil pours in, then the seed drops and is tucked in
        this.soil.visible = true;
        sound.play('pour');
        burst(this.pot, new THREE.Vector3(0, 2, 0), {
          kind: 'drop', count: 40, colors: [0x6b4226, 0x8a5a36], speed: 0.6, up: 0.5, gravity: 9, life: 0.7,
        });
        await to(this.soil.scale, { y: 1 }, 1, { ease: Ease.outCubic });
        this.seed.visible = true;
        this.seed.position.y = 3;
        await to(this.seed.position, { y: 1.1 }, 0.6, { ease: Ease.outBounce });
        sound.play('pop');
        await to(this.seed.position, { y: 0.95 }, 0.4);
        break;
      }
      case 1: {
        // watering can tilts over the pot
        const can = this.makeCan();
        can.position.set(1.6, 3.4, 0.8);
        this.root.add(can);
        await to(can.rotation, { z: 0.7 }, 0.4);
        sound.play('pour');
        for (let i = 0; i < 6; i++) {
          burst(this.root, new THREE.Vector3(0.45, 3.1, 0.8), {
            kind: 'drop', count: 8, colors: [0x7fd3ff, 0xbfe9ff], speed: 0.4, up: 0.2, gravity: 10, life: 0.6,
          });
          await wait(0.15);
        }
        await to(can.rotation, { z: 0 }, 0.3);
        void to(can.scale, { x: 0.01, y: 0.01, z: 0.01 }, 0.3).then(() => can.removeFromParent());
        this.seed.visible = false;
        sound.play('grow');
        await to(this.stem.scale, { y: 0.5 }, 0.8, { ease: Ease.outBack });
        await this.popLeaves(0, 2);
        break;
      }
      case 2: {
        sound.play('whoosh');
        await to(this.cloud.position, { x: 9.5 }, 1.2, { ease: Ease.inOutCubic });
        void to(this.sun.scale, { x: 1.1, y: 1.1, z: 1.1 }, 0.8, { ease: Ease.outBack });
        await tween(0.8, (k) => (this.sunLight.intensity = k * 40));
        FX.sparkle(this.root, this.sun.position.clone(), 0xffe066);
        sound.play('grow');
        await to(this.stem.scale, { y: 1.4 }, 1, { ease: Ease.outBack });
        await this.popLeaves(2, 4);
        break;
      }
      case 3: {
        // a breeze of little leaves blows past
        sound.play('whoosh');
        for (let i = 0; i < 3; i++) {
          burst(this.root, new THREE.Vector3(-5, 3 + i * 0.6, 0.8), {
            kind: 'confetti', count: 10, colors: [0xbff5c8, 0xffffff], speed: 5, up: 0.5, gravity: 0, life: 1.4, drag: 0,
          });
          await wait(0.2);
        }
        sound.play('grow');
        await to(this.stem.scale, { y: 2.3 }, 1, { ease: Ease.outBack });
        await this.popLeaves(4, 6);
        break;
      }
    }
  }

  private async popLeaves(from: number, toIndex: number): Promise<void> {
    for (let i = from; i < toIndex; i++) {
      const leaf = this.leaves[i];
      const f = leaf.userData.final as THREE.Vector3;
      sound.play('pop');
      await tween(0.35, (k) => leaf.scale.set(f.x * k, f.y * k, f.z * k), { ease: Ease.outBack });
    }
  }

  private makeCan(): THREE.Group {
    const g = new THREE.Group();
    const m = mat(PALETTE.teal, { rough: 0.35, metal: 0.2 });
    g.add(mesh(new THREE.CylinderGeometry(0.4, 0.45, 0.7, 24), m));
    const spout = mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.9, 10), m, -0.6, 0.15, 0);
    spout.rotation.z = Math.PI / 3;
    g.add(spout);
    g.add(mesh(new THREE.TorusGeometry(0.28, 0.05, 8, 20, Math.PI), m, 0.1, 0.4, 0));
    return shadowy(g);
  }

  private async bloom(): Promise<void> {
    await this.say('Days go by... and the plant grows a flower bud. Then...');
    this.flower.position.y = 2.35;
    sound.play('grow');
    await tween(1.2, (k) => this.flower.scale.setScalar(Math.max(0.001, k)), { ease: Ease.outElastic });
    const top = this.plant.localToWorld(new THREE.Vector3(0, 2.4, 0));
    FX.confetti(this.root, top);
    sound.play('sparkle');
    for (let i = 0; i < 2; i++) {
      const bee = this.makeBee();
      this.bees.push(bee);
      this.root.add(bee);
    }
    await this.say('A beautiful sunflower! Look, the bees came to visit!');
  }

  private makeBee(): THREE.Group {
    const g = new THREE.Group();
    const body = mesh(new THREE.SphereGeometry(0.16, 14, 10), mat(PALETTE.yellow, { rough: 0.4 }));
    body.scale.set(1.3, 1, 1);
    g.add(body);
    for (const x of [-0.05, 0.1]) {
      const stripe = mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.05, 14), mat(0x222222), x, 0, 0);
      stripe.rotation.z = Math.PI / 2;
      g.add(stripe);
    }
    for (const z of [-0.12, 0.12]) {
      const wing = mesh(new THREE.SphereGeometry(0.1, 10, 8), mat(0xffffff, { transparent: true, opacity: 0.7 }), 0, 0.15, z);
      wing.scale.set(1, 0.3, 0.6);
      g.add(wing);
    }
    return g;
  }

  private async quiz(): Promise<void> {
    await this.say('Quiz time! Which one does a plant NOT need?');
    const used = new Set<string>();
    for (;;) {
      const pick = await ui.choices(
        [
          { label: '💧 Water', value: 'water', disabled: used.has('water') },
          { label: '🍭 Candy', value: 'candy', disabled: used.has('candy') },
          { label: '☀️ Sunlight', value: 'sun', disabled: used.has('sun') },
        ].map((o) => ({ ...o, wide: true })),
      );
      if (!this.alive) return;
      if (pick === 'candy') {
        await this.correct(undefined, 'Right! Plants do not need candy. That one is just for us... sometimes!');
        return;
      }
      used.add(pick);
      await this.wrong(`Plants DO need ${pick === 'sun' ? 'sunlight' : 'water'}! Try again.`);
    }
  }
}
