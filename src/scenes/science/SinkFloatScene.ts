import * as THREE from 'three';
import { ActivityScene } from '../ActivityScene';
import { mat, glow, uniqueMat, PALETTE } from '../../core/materials';
import { roundedBox, makeApple } from '../../models/props';
import { mesh, shadowy, makeRock } from '../../models/world';
import { ui } from '../../core/ui';
import { sound } from '../../core/audio';
import { FX, burst } from '../../core/fx';
import { tween, to, wait, Ease } from '../../core/tween';

// Science 1 — "Sink or Float": predict, test, observe, explain.
// Introduces the scientific method in a child-sized way.

interface Item {
  name: string;
  floats: boolean;
  why: string;
  make: () => THREE.Group;
  size: number;
}

const TANK = { w: 6, h: 3, d: 2.6, water: 2.2, y: 1.2 };

function duck(): THREE.Group {
  const g = new THREE.Group();
  const y = mat(PALETTE.yellow, { rough: 0.3 });
  const body = mesh(new THREE.SphereGeometry(0.42, 20, 14), y);
  body.scale.set(1.2, 0.8, 1);
  g.add(body);
  g.add(mesh(new THREE.SphereGeometry(0.28, 18, 12), y, 0.3, 0.38, 0));
  const beak = mesh(new THREE.ConeGeometry(0.1, 0.25, 12), mat(PALETTE.orange), 0.62, 0.36, 0);
  beak.rotation.z = -Math.PI / 2;
  g.add(beak);
  for (const z of [-0.14, 0.14]) g.add(mesh(new THREE.SphereGeometry(0.04, 8, 6), mat(0x111111), 0.48, 0.45, z));
  const tail = mesh(new THREE.ConeGeometry(0.12, 0.3, 10), y, -0.5, 0.15, 0);
  tail.rotation.z = 0.9;
  g.add(tail);
  g.rotation.y = -Math.PI / 2;
  const holder = new THREE.Group();
  holder.add(g);
  return holder;
}

function coin(): THREE.Group {
  const g = new THREE.Group();
  const c = mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 32), mat(0xffc94d, { metal: 0.9, rough: 0.25 }));
  c.rotation.x = Math.PI / 2;
  g.add(c);
  const star = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 5), mat(0xffdf7a, { metal: 0.9, rough: 0.2 }));
  star.rotation.x = Math.PI / 2;
  g.add(star);
  return g;
}

function beachBall(): THREE.Group {
  const geo = new THREE.SphereGeometry(0.45, 24, 16);
  const colors: number[] = [];
  const pos = geo.attributes.position;
  const palette = [0xff5a5f, 0xffffff, 0x3a86ff, 0xffd23f, 0xffffff, 0x3ddc84].map((c) => new THREE.Color(c));
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getZ(i), pos.getX(i)) + Math.PI;
    const c = Math.abs(pos.getY(i)) > 0.42 ? new THREE.Color(0xffffff) : palette[Math.floor((a / (Math.PI * 2)) * 6) % 6];
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 });
  const g = new THREE.Group();
  g.add(mesh(geo, m));
  return g;
}

function key(): THREE.Group {
  const g = new THREE.Group();
  const metal = mat(0xb8c0cc, { metal: 0.9, rough: 0.25 });
  g.add(mesh(new THREE.TorusGeometry(0.18, 0.06, 10, 24), metal, -0.35, 0, 0));
  g.add(mesh(new THREE.BoxGeometry(0.6, 0.08, 0.08), metal, 0.05, 0, 0));
  g.add(mesh(new THREE.BoxGeometry(0.08, 0.16, 0.08), metal, 0.25, -0.1, 0));
  g.add(mesh(new THREE.BoxGeometry(0.08, 0.12, 0.08), metal, 0.38, -0.08, 0));
  return g;
}

function rock(): THREE.Group {
  const g = new THREE.Group();
  g.add(makeRock(0.38, 0x8d96a8));
  return g;
}

function apple(): THREE.Group {
  const g = makeApple(PALETTE.red);
  g.scale.setScalar(1.3);
  const holder = new THREE.Group();
  holder.add(g);
  return holder;
}

const ITEMS: Item[] = [
  { name: 'rock', floats: false, size: 0.35, make: rock, why: 'Rocks are heavy for their size, so they sink to the bottom.' },
  { name: 'rubber duck', floats: true, size: 0.3, make: duck, why: 'The duck is full of air, so it floats on top!' },
  { name: 'coin', floats: false, size: 0.1, make: coin, why: 'Coins are made of metal. They are small but heavy, so they sink.' },
  { name: 'apple', floats: true, size: 0.35, make: apple, why: 'Surprise! Apples have lots of air inside, so they float!' },
  { name: 'beach ball', floats: true, size: 0.42, make: beachBall, why: 'The beach ball is filled with air. It floats easily!' },
  { name: 'key', floats: false, size: 0.1, make: key, why: 'Keys are made of metal, so they sink.' },
];

export class SinkFloatScene extends ActivityScene {
  readonly id = 'science-sink';
  private surfaceY = TANK.y + TANK.water;
  private bottomY = TANK.y + 0.1;
  private claw = new THREE.Group();
  private fingers: THREE.Mesh[] = [];
  private floaters: THREE.Group[] = [];
  private sinkers: THREE.Group[] = [];
  private bob: { obj: THREE.Group; base: number; phase: number }[] = [];
  private ripple!: THREE.Mesh;
  private rippleMat = uniqueMat(0xffffff, { transparent: true, opacity: 0, emissive: 0xffffff, emissiveIntensity: 0.5 });

  setup(): void {
    this.buildStage(11, { clear: 7.5, trees: 4, avoid: [{ x: 0, z: -9, r: 5 }] });
    // tank stand
    this.root.add(mesh(roundedBox(TANK.w + 0.6, TANK.y, TANK.d + 0.6, 0.15), mat(PALETTE.wood, { rough: 0.7 }), 0, TANK.y / 2, 0));
    // water
    const water = new THREE.Mesh(
      new THREE.BoxGeometry(TANK.w - 0.1, TANK.water, TANK.d - 0.1),
      new THREE.MeshStandardMaterial({ color: 0x2b9cff, transparent: true, opacity: 0.62, roughness: 0.1, depthWrite: false, emissive: 0x0a3a80, emissiveIntensity: 0.25 }),
    );
    water.position.set(0, TANK.y + TANK.water / 2, 0);
    water.renderOrder = 2;
    this.root.add(water);
    const surface = new THREE.Mesh(
      new THREE.PlaneGeometry(TANK.w - 0.1, TANK.d - 0.1),
      new THREE.MeshStandardMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.7, roughness: 0.05, depthWrite: false, emissive: 0x6fcfff, emissiveIntensity: 0.25 }),
    );
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = this.surfaceY;
    surface.renderOrder = 3;
    this.root.add(surface);
    // glass walls
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(TANK.w, TANK.h, TANK.d),
      new THREE.MeshStandardMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.16, roughness: 0.02, depthWrite: false, side: THREE.DoubleSide }),
    );
    glass.position.set(0, TANK.y + TANK.h / 2, 0);
    glass.renderOrder = 4;
    this.root.add(glass);
    const edgeMat = mat(0xdfe8f2, { metal: 0.5, rough: 0.3 });
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        this.root.add(mesh(new THREE.BoxGeometry(0.1, TANK.h, 0.1), edgeMat, (x * TANK.w) / 2, TANK.y + TANK.h / 2, (z * TANK.d) / 2));
      }
    }
    // sand and pebbles on the bottom
    this.root.add(mesh(new THREE.BoxGeometry(TANK.w - 0.12, 0.12, TANK.d - 0.12), mat(0xf2dca4, { rough: 1 }), 0, TANK.y + 0.06, 0));
    this.ripple = mesh(new THREE.TorusGeometry(0.4, 0.04, 6, 32), this.rippleMat);
    this.ripple.castShadow = false;
    this.ripple.rotation.x = Math.PI / 2;
    this.ripple.position.y = this.surfaceY + 0.02;
    this.root.add(this.ripple);

    // little crane that holds each test object over the water (robotics cameo!)
    const crane = new THREE.Group();
    crane.add(mesh(roundedBox(0.3, 6, 0.3, 0.08), mat(PALETTE.orange, { rough: 0.4 }), 4, 3, -1.6));
    crane.add(mesh(roundedBox(4.6, 0.3, 0.3, 0.08), mat(PALETTE.orange, { rough: 0.4 }), 1.9, 6, -1.6));
    crane.add(mesh(new THREE.BoxGeometry(0.3, 0.3, 1.6), mat(PALETTE.orange, { rough: 0.4 }), 0, 6, -0.9));
    this.root.add(shadowy(crane));
    this.claw.position.set(0, 5.4, 0);
    this.claw.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 6), mat(0x333333), 0, 0.5, 0));
    this.claw.add(mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.18, 16), mat(0x5b6478, { metal: 0.6, rough: 0.3 })));
    this.claw.add(mesh(new THREE.SphereGeometry(0.08, 10, 8), glow(PALETTE.green, 1.6), 0, 0, 0.22));
    for (const s of [-1, 1]) {
      const f = mesh(new THREE.BoxGeometry(0.06, 0.45, 0.1), mat(0x5b6478, { metal: 0.6, rough: 0.3 }), s * 0.16, -0.25, 0);
      f.geometry.translate(0, -0.2, 0);
      f.position.y = -0.05;
      f.rotation.z = s * 0.25;
      this.fingers.push(f);
      this.claw.add(f);
    }
    this.root.add(this.claw);

    this.pip.group.position.set(-4.6, 0, 1.6);
    this.pip.group.rotation.y = 0.6;
    this.root.add(this.pip.group);
    this.onUpdate((dt, t) => {
      for (const b of this.bob) b.obj.position.y = b.base + Math.sin(t * 2 + b.phase) * 0.05;
      if (this.rippleMat.opacity > 0) {
        this.rippleMat.opacity = Math.max(0, this.rippleMat.opacity - dt * 0.8);
        this.ripple.scale.addScalar(dt * 3);
      }
    });
    this.app.setCamera({ x: 0, y: 6, z: 11.5 }, { x: 0, y: 2.6, z: 0 });
  }

  async enter(): Promise<void> {
    await this.tell(
      [
        'Welcome to the Discovery Lab! I am Professor Hoot.',
        'Scientists ask questions, make a guess, then test it to find out!',
        'Today\'s question: will it SINK to the bottom, or FLOAT on top of the water?',
      ],
      'professor',
    );
    for (let i = 0; i < ITEMS.length; i++) {
      await this.test(ITEMS[i], i);
      if (!this.alive) return;
    }
    await this.say('Look at our tank! The duck, the apple and the ball floated. The rock, the coin and the key sank.', 'professor');
    await this.finish(['You did a real science experiment! Great job, scientist!'], 2, 4);
  }

  private async test(item: Item, index: number): Promise<void> {
    const obj = shadowy(item.make());
    obj.position.set(this.claw.position.x, this.claw.position.y - 0.75 - item.size, 0);
    obj.scale.setScalar(0.01);
    this.root.add(obj);
    this.setFingers(0.25);
    sound.play('pop');
    await to(obj.scale, { x: 1, y: 1, z: 1 }, 0.4, { ease: Ease.outBack });
    const spin = (dt: number) => {
      if (obj.parent && obj.userData.held) obj.rotation.y += dt;
    };
    obj.userData.held = true;
    this.onUpdate(spin);
    await this.say(`Here is a ${item.name}. Do you think it will sink or float?`, 'professor');
    const guess = await ui.choices(
      [
        { label: '⬇️ Sink', value: false, color: '#3a86ff', wide: true },
        { label: '🛟 Float', value: true, color: '#ff9f1c', wide: true },
      ],
      'sinkfloat',
    );
    if (!this.alive) return;
    const right = guess === item.floats;
    await this.say(`You think it will ${guess ? 'float' : 'sink'}. Let's test it!`, 'professor');
    await this.drop(obj, item, index);
    if (right) {
      await this.correct(undefined, `It ${item.floats ? 'floats' : 'sinks'}! You guessed right! ${item.why}`);
    } else {
      this.mistakes++;
      sound.play('oops');
      await this.say(`Oh! It ${item.floats ? 'floats' : 'sinks'}! ${item.why} Scientists learn by testing!`, 'professor');
    }
  }

  private setFingers(angle: number): void {
    this.fingers.forEach((f, i) => void to(f.rotation, { z: (i ? 1 : -1) * -angle }, 0.25));
  }

  private async drop(obj: THREE.Group, item: Item, index: number): Promise<void> {
    obj.userData.held = false;
    this.setFingers(-0.5);
    sound.play('click');
    const y0 = obj.position.y;
    const hit = this.surfaceY;
    await tween(0.45, (k) => (obj.position.y = y0 + (hit - y0) * k), { ease: Ease.inQuad });
    sound.play('splash');
    FX.splash(this.root, new THREE.Vector3(obj.position.x, this.surfaceY, 0));
    this.ripple.position.x = obj.position.x;
    this.ripple.scale.setScalar(0.3);
    this.rippleMat.opacity = 0.9;

    if (item.floats) {
      // dips under then pops back up, then drifts to the left "float" side
      const rest = this.surfaceY + item.size * 0.25;
      await to(obj.position, { y: this.surfaceY - item.size * 1.2 }, 0.35, { ease: Ease.outQuad });
      await to(obj.position, { y: rest }, 0.8, { ease: Ease.outElastic });
      const slot = this.floaters.length;
      this.floaters.push(obj);
      await to(obj.position, { x: -2.2 + slot * 1.3, z: -0.3 + (slot % 2) * 0.5 }, 1.2, { ease: Ease.inOutSine });
      this.bob.push({ obj, base: rest, phase: index });
    } else {
      // sinks slowly with bubbles
      const target = this.bottomY + item.size + 0.05;
      const bubbles = setInterval(() => {
        if (!this.alive) return clearInterval(bubbles);
        burst(this.root, obj.position.clone(), {
          kind: 'drop', count: 4, colors: [0xffffff, 0xd9f4ff], speed: 0.3, up: 1.2, gravity: -1.5, life: 0.9,
        });
      }, 180);
      await to(obj.position, { y: target }, 1.8, { ease: Ease.outQuad });
      clearInterval(bubbles);
      const slot = this.sinkers.length;
      this.sinkers.push(obj);
      await to(obj.position, { x: 0.4 + slot * 0.9, z: 0.3 - (slot % 2) * 0.5 }, 0.8, { ease: Ease.inOutSine });
    }
    await wait(0.2);
  }
}
