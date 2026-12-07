import * as THREE from 'three';
import { ActivityScene, shuffle } from '../ActivityScene';
import { mat, glow, uniqueMat, PALETTE } from '../../core/materials';
import { roundedBox, makeBattery, makeGear } from '../../models/props';
import { mesh, shadowy } from '../../models/world';
import { sound } from '../../core/audio';
import { FX } from '../../core/fx';
import { tween, to, wait, Ease } from '../../core/tween';

// Robotics 2 — "Build a Robot": learn what each robot part does
// (motors/wheels move, battery powers, claws grab, cameras see, a computer thinks).

type PartId = 'wheels' | 'battery' | 'arms' | 'head' | 'chip' | 'speaker' | 'lamp';

interface PartInfo {
  name: string;
  does: string;
  question?: string;
  slot?: THREE.Vector3;
  displayScale: number;
}

const PARTS: Record<PartId, PartInfo> = {
  wheels: {
    name: 'wheels', does: 'roll and move around', displayScale: 0.8,
    question: 'First, our robot needs to MOVE. Which part helps a robot roll around?', slot: new THREE.Vector3(0, 0.38, 0),
  },
  battery: {
    name: 'battery', does: 'get energy to work', displayScale: 1,
    question: 'Robots need energy to work. Which part gives our robot POWER?', slot: new THREE.Vector3(0, 0.95, 0.55),
  },
  arms: {
    name: 'claw arms', does: 'grab and pick things up', displayScale: 0.7,
    question: 'Our robot wants to be a helper. Which part can GRAB things?', slot: new THREE.Vector3(0, 1.45, 0),
  },
  head: {
    name: 'camera head', does: 'see where it is going', displayScale: 0.8,
    question: 'Now our robot needs to SEE. Which part has camera eyes?', slot: new THREE.Vector3(0, 2.3, 0),
  },
  chip: {
    name: 'computer chip', does: 'think and follow code', displayScale: 1,
    question: 'Last one! Every robot needs a BRAIN to think. Which part is the computer brain?', slot: new THREE.Vector3(0, 2.74, 0),
  },
  speaker: { name: 'speaker', does: 'talk and make sounds', displayScale: 0.9 },
  lamp: { name: 'lamp', does: 'shine light in the dark', displayScale: 0.9 },
};

const ORDER: PartId[] = ['wheels', 'battery', 'arms', 'head', 'chip'];

function makePart(id: PartId): THREE.Group {
  const g = new THREE.Group();
  const metal = mat(0xc8d0de, { metal: 0.6, rough: 0.3 });
  const dark = mat(0x2b3245, { rough: 0.5 });
  switch (id) {
    case 'wheels': {
      const axle = mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.5, 12), metal);
      axle.rotation.z = Math.PI / 2;
      g.add(axle);
      g.add(mesh(roundedBox(0.9, 0.3, 0.7, 0.1), mat(PALETTE.orange, { rough: 0.4 }), 0, 0.12, 0));
      for (const x of [-0.75, 0.75]) {
        const tire = mesh(new THREE.TorusGeometry(0.3, 0.13, 12, 24), dark, x, 0, 0);
        tire.rotation.y = Math.PI / 2;
        const hub = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.18, 16), mat(PALETTE.yellow, { rough: 0.3 }), x, 0, 0);
        hub.rotation.z = Math.PI / 2;
        g.add(tire, hub);
      }
      break;
    }
    case 'battery': {
      const b = makeBattery(0.55);
      b.rotation.x = 0;
      b.position.y = -0.25;
      g.add(b);
      break;
    }
    case 'arms':
      for (const side of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.x = 0.75 * side;
        const upper = mesh(new THREE.CapsuleGeometry(0.11, 0.5, 6, 10), metal, 0.2 * side, -0.1, 0);
        upper.rotation.z = (Math.PI / 2.6) * side;
        const joint = mesh(new THREE.SphereGeometry(0.15, 14, 10), mat(PALETTE.orange), 0.45 * side, -0.25, 0);
        const fore = mesh(new THREE.CapsuleGeometry(0.1, 0.4, 6, 10), metal, 0.45 * side, -0.55, 0);
        arm.add(upper, joint, fore);
        for (const f of [-1, 1]) {
          const finger = mesh(new THREE.BoxGeometry(0.06, 0.25, 0.08), mat(PALETTE.red), 0.45 * side + f * 0.09, -0.88, 0);
          finger.rotation.z = f * 0.35;
          arm.add(finger);
        }
        g.add(arm);
      }
      g.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.5, 12).rotateZ(Math.PI / 2), metal));
      break;
    case 'head': {
      g.add(mesh(roundedBox(1.1, 0.75, 0.8, 0.22), mat(0x9fb1cc, { metal: 0.3, rough: 0.35 })));
      for (const x of [-0.25, 0.25]) {
        const lens = mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.2, 24), dark, x, 0.05, 0.45);
        lens.rotation.x = Math.PI / 2;
        const glass = mesh(new THREE.SphereGeometry(0.12, 16, 12), glow(0x5ff6ff, 1.4), x, 0.05, 0.55);
        glass.scale.z = 0.5;
        g.add(lens, glass);
      }
      g.add(mesh(roundedBox(0.4, 0.08, 0.05, 0.03), glow(0x5ff6ff, 1), 0, -0.22, 0.41));
      break;
    }
    case 'chip': {
      g.add(mesh(roundedBox(0.8, 0.12, 0.8, 0.05), mat(0x1f7a4a, { rough: 0.4 })));
      g.add(mesh(roundedBox(0.45, 0.08, 0.45, 0.04), mat(0x222831, { rough: 0.3 }), 0, 0.09, 0));
      g.add(mesh(new THREE.BoxGeometry(0.2, 0.02, 0.2), glow(0x7dffb0, 2), 0, 0.14, 0));
      const pinGeo = new THREE.BoxGeometry(0.06, 0.04, 0.14);
      for (let i = 0; i < 4; i++) {
        for (const s of [-1, 1]) {
          g.add(mesh(pinGeo, mat(0xffc94d, { metal: 0.8, rough: 0.2 }), -0.27 + i * 0.18, 0, s * 0.45));
          const p2 = mesh(pinGeo, mat(0xffc94d, { metal: 0.8, rough: 0.2 }), s * 0.45, 0, -0.27 + i * 0.18);
          p2.rotation.y = Math.PI / 2;
          g.add(p2);
        }
      }
      g.rotation.x = 0.0;
      break;
    }
    case 'speaker': {
      const box = mesh(roundedBox(0.8, 0.9, 0.5, 0.12), mat(PALETTE.purple, { rough: 0.4 }));
      const cone = mesh(new THREE.CylinderGeometry(0.28, 0.12, 0.12, 24), dark, 0, 0.05, 0.26);
      cone.rotation.x = Math.PI / 2;
      g.add(box, cone, mesh(new THREE.SphereGeometry(0.08, 12, 8), metal, 0, 0.05, 0.32));
      break;
    }
    case 'lamp': {
      g.add(mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.3, 16), metal, 0, -0.3, 0));
      g.add(mesh(new THREE.SphereGeometry(0.33, 20, 16), glow(0xfff1a8, 1.2), 0, 0.1, 0));
      break;
    }
  }
  return shadowy(g);
}

export class BuildBotScene extends ActivityScene {
  readonly id = 'robotics-build';
  private robot = new THREE.Group();
  private torso!: THREE.Mesh;
  private stand!: THREE.Mesh;
  private pads: THREE.Vector3[] = [new THREE.Vector3(-3.4, 0.55, 2.6), new THREE.Vector3(0, 0.55, 3.6), new THREE.Vector3(3.4, 0.55, 2.6)];
  private onPads: { id: PartId; obj: THREE.Group }[] = [];
  private eyeLights: THREE.MeshStandardMaterial = uniqueMat(0x444a5a, { emissive: 0x000000 });
  private used = new Set<PartId>();
  private busy = false;
  private round = 0;
  private resolveRound?: () => void;

  setup(): void {
    this.buildStage(11, { clear: 7, trees: 4 });
    // assembly pad with glowing ring
    this.root.add(mesh(new THREE.CylinderGeometry(1.8, 2, 0.3, 40), mat(0x5b6478, { metal: 0.5, rough: 0.35 }), 0, 0.15, -0.5));
    const ring = mesh(new THREE.TorusGeometry(1.85, 0.06, 8, 48), glow(0x5ff6ff, 1.5), 0, 0.3, -0.5);
    ring.rotation.x = Math.PI / 2;
    this.root.add(ring);
    // display pedestals
    for (const p of this.pads) {
      this.root.add(mesh(new THREE.CylinderGeometry(0.7, 0.85, 0.5, 28), mat(PALETTE.white, { rough: 0.35 }), p.x, 0.25, p.z));
      const r = mesh(new THREE.TorusGeometry(0.72, 0.04, 8, 32), glow(PALETTE.yellow, 1.2), p.x, 0.52, p.z);
      r.rotation.x = Math.PI / 2;
      this.root.add(r);
    }
    // robot torso waiting on the pad
    this.robot.position.set(0, 0.3, -0.5);
    this.torso = mesh(roundedBox(1.2, 1.1, 0.9, 0.25), mat(0x9fb1cc, { metal: 0.3, rough: 0.35 }), 0, 1.15, 0);
    this.robot.add(this.torso);
    this.stand = mesh(new THREE.CylinderGeometry(0.25, 0.4, 0.62, 16), mat(PALETTE.yellow, { metal: 0.3, rough: 0.4 }), 0, 0.31, 0);
    this.robot.add(this.stand);
    this.robot.add(mesh(roundedBox(0.6, 0.24, 0.08, 0.06), this.eyeLights, 0, 1.45, 0.44));
    this.root.add(this.robot);
    // decor gears
    [[-6, 2.6, -4], [6, 2.2, -4]].forEach(([x, y, z], i) => {
      const g = makeGear(i ? PALETTE.teal : PALETTE.orange, 1.2, 10);
      g.position.set(x, y, z);
      this.root.add(g);
      this.onUpdate((dt) => (g.rotation.z += dt * (i ? -0.5 : 0.5)));
    });
    this.pip.group.position.set(-4.5, 0, -0.8);
    this.pip.group.rotation.y = 0.6;
    this.root.add(this.pip.group);
    this.onUpdate((dt, t) => {
      this.onPads.forEach((p, i) => {
        p.obj.rotation.y += dt * 0.8;
        p.obj.position.y = this.pads[i].y + 0.4 + Math.sin(t * 2 + i) * 0.1;
      });
    });
    this.app.setCamera({ x: 0, y: 7, z: 12.5 }, { x: 0, y: 1.2, z: 1.2 });
  }

  async enter(): Promise<void> {
    await this.tell([
      'Welcome to the Robot Lab! Let\'s build a helper robot together!',
      'Robots are made of parts. Each part has a special job.',
    ]);
    for (this.round = 0; this.round < ORDER.length; this.round++) {
      await this.playRound(ORDER[this.round]);
      if (!this.alive) return;
    }
    await this.wakeUp();
    await this.finish([
      'Robots have parts to move, get power, grab, see and think.',
      'Just like you have legs, food for energy, hands, eyes and a brain!',
    ]);
  }

  private async playRound(target: PartId): Promise<void> {
    const pool = (['wheels', 'battery', 'arms', 'head', 'chip', 'speaker', 'lamp'] as PartId[]).filter(
      (id) => id !== target && !this.used.has(id),
    );
    const options = shuffle([target, ...shuffle(pool).slice(0, 2)]);
    await this.showOptions(options);
    await this.say(PARTS[target].question!);
    await new Promise<void>((resolve) => {
      this.resolveRound = resolve;
      this.onPads.forEach((p) => this.tap(p.obj, () => void this.choose(p.id, target)));
    });
  }

  private async showOptions(ids: PartId[]): Promise<void> {
    for (const old of this.onPads) {
      this.untap(old.obj);
      void to(old.obj.scale, { x: 0.01, y: 0.01, z: 0.01 }, 0.25).then(() => old.obj.removeFromParent());
    }
    this.onPads = ids.map((id, i) => {
      const obj = makePart(id);
      obj.position.copy(this.pads[i]).add(new THREE.Vector3(0, 0.4, 0));
      obj.scale.setScalar(0.01);
      const s = PARTS[id].displayScale;
      void tween(0.5, (k) => obj.scale.setScalar(Math.max(0.01, k * s)), { ease: Ease.outBack, delay: 0.1 * i });
      this.root.add(obj);
      return { id, obj };
    });
    sound.play('pop');
    await wait(0.5);
  }

  private async choose(id: PartId, target: PartId): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const entry = this.onPads.find((p) => p.id === id)!;
    if (id !== target) {
      const obj = entry.obj;
      void tween(0.5, (k) => (obj.rotation.z = Math.sin(k * Math.PI * 4) * 0.3 * (1 - k)), { ease: Ease.linear });
      await this.wrong(`That's the ${PARTS[id].name}. It helps a robot ${PARTS[id].does}. Try another one!`);
      this.busy = false;
      return;
    }
    // correct: the part flies onto the robot
    this.onPads.forEach((p) => this.untap(p.obj));
    this.onPads = this.onPads.filter((p) => p !== entry);
    this.used.add(id);
    const obj = entry.obj;
    const slot = this.robot.localToWorld(PARTS[id].slot!.clone());
    const start = obj.position.clone();
    const startRot = obj.rotation.y;
    const targetRot = Math.round(startRot / (Math.PI * 2)) * Math.PI * 2;
    const s0 = obj.scale.x;
    sound.play('whoosh');
    await tween(0.8, (k) => {
      obj.position.lerpVectors(start, slot, k);
      obj.position.y += Math.sin(k * Math.PI) * 2;
      obj.rotation.y = startRot + (targetRot - startRot) * k;
      obj.scale.setScalar(s0 + (1 - s0) * k);
    }, { ease: Ease.inOutCubic });
    obj.rotation.set(0, 0, 0);
    this.robot.attach(obj);
    obj.position.copy(PARTS[id].slot!);
    sound.play('build');
    FX.sparkle(this.root, slot, PALETTE.yellow);
    void tween(0.3, (k) => this.robot.scale.set(1 + Math.sin(k * Math.PI) * 0.08, 1 - Math.sin(k * Math.PI) * 0.05, 1), { ease: Ease.linear });
    if (id === 'wheels') this.stand.visible = false;
    if (id === 'battery') {
      this.eyeLights.emissive.set(0x3ddc84);
      this.eyeLights.emissiveIntensity = 1.2;
    }
    if (id === 'chip') {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.35, roughness: 0.05 }),
      );
      dome.position.copy(PARTS.chip.slot!).add(new THREE.Vector3(0, -0.05, 0));
      dome.scale.setScalar(0.01);
      this.robot.add(dome);
      void to(dome.scale, { x: 1, y: 1, z: 1 }, 0.4, { ease: Ease.outBack });
    }
    await this.correct(undefined, `Yes! The ${PARTS[id].name} help${id === 'wheels' || id === 'arms' ? '' : 's'} our robot ${PARTS[id].does}!`);
    this.busy = false;
    this.resolveRound?.();
  }

  private async wakeUp(): Promise<void> {
    for (const old of this.onPads) {
      this.untap(old.obj);
      void to(old.obj.scale, { x: 0.01, y: 0.01, z: 0.01 }, 0.25);
    }
    this.onPads = [];
    await this.say('Our robot is ready! Let\'s turn it on. 3... 2... 1...');
    sound.play('launch');
    this.eyeLights.emissive.set(0x5ff6ff);
    this.eyeLights.emissiveIntensity = 2;
    FX.sparkle(this.root, new THREE.Vector3(0, 3.5, -0.5), 0x5ff6ff);
    // a happy little dance: roll forward, spin, roll back
    const p = this.robot.position;
    await to(p, { z: 1.2 }, 0.8, { ease: Ease.inOutCubic });
    await tween(1, (k) => (this.robot.rotation.y = k * Math.PI * 2), { ease: Ease.inOutCubic });
    await to(p, { z: -0.5 }, 0.8, { ease: Ease.inOutCubic });
    void this.pip.celebrate();
    await this.say('Beep boop! Hello! I am Robo Buddy! Thank you for building me!');
  }
}
