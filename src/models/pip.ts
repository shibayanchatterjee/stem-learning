import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mat, glow, uniqueMat, PALETTE } from '../core/materials';
import { tween, Ease, to } from '../core/tween';
import { sound } from '../core/audio';

/**
 * Pip: the friendly hover-robot hero. All parts are procedural.
 * `group` sits on the ground; `body` floats and carries the animations.
 */
export class Pip {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  private head = new THREE.Group();
  private eyes: THREE.Mesh[] = [];
  private mouth: THREE.Mesh;
  private bulb: THREE.Mesh;
  private ring: THREE.Mesh;
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private eyeMat = uniqueMat(0x5ff6ff, { emissive: 0x5ff6ff, emissiveIntensity: 1.8 });
  private t = Math.random() * 10;
  private blinkIn = 2;
  private hoverY = 0.55;
  private waving = 0;
  happy = 0;

  constructor(scale = 1) {
    const white = mat(PALETTE.white, { rough: 0.35 });
    const teal = mat(PALETTE.teal, { rough: 0.4 });
    const dark = mat(PALETTE.navy, { rough: 0.25 });

    // torso
    const torso = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.8, 0.75, 4, 0.25), white);
    torso.position.y = 0.45;
    const belly = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.36, 0.1, 3, 0.08), teal);
    belly.position.set(0, 0.45, 0.36);
    const heart = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), glow(0xff5a8a, 2));
    heart.position.set(0, 0.47, 0.42);
    this.body.add(torso, belly, heart);

    // head
    this.head.position.y = 1.25;
    const skull = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.9, 0.9, 5, 0.3), white);
    const screen = new THREE.Mesh(new RoundedBoxGeometry(0.98, 0.64, 0.1, 4, 0.16), dark);
    screen.position.z = 0.42;
    this.head.add(skull, screen);
    const eyeGeo = new THREE.CapsuleGeometry(0.075, 0.12, 6, 12);
    for (const x of [-0.22, 0.22]) {
      const e = new THREE.Mesh(eyeGeo, this.eyeMat);
      e.position.set(x, 0.05, 0.48);
      this.eyes.push(e);
      this.head.add(e);
    }
    this.mouth = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 8, 20, Math.PI), this.eyeMat);
    this.mouth.position.set(0, -0.14, 0.48);
    this.mouth.rotation.z = Math.PI;
    this.head.add(this.mouth);
    for (const x of [-0.36, 0.36]) {
      const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), mat(PALETTE.pink, { emissive: PALETTE.pink, emissiveIntensity: 0.5 }));
      cheek.position.set(x, -0.12, 0.475);
      this.head.add(cheek);
    }
    for (const x of [-0.64, 0.64]) {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 20), teal);
      ear.rotation.z = Math.PI / 2;
      ear.position.x = x;
      this.head.add(ear);
    }
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.35, 8), dark);
    stalk.position.y = 0.6;
    this.bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), uniqueMat(PALETTE.yellow, { emissive: PALETTE.yellow, emissiveIntensity: 1.5 }));
    this.bulb.position.y = 0.8;
    this.head.add(stalk, this.bulb);
    this.body.add(this.head);

    // arms
    const armGeo = new THREE.CapsuleGeometry(0.1, 0.35, 6, 12);
    const handGeo = new THREE.SphereGeometry(0.13, 14, 10);
    for (const [arm, side] of [
      [this.armL, -1],
      [this.armR, 1],
    ] as const) {
      arm.position.set(0.52 * side, 0.7, 0);
      const a = new THREE.Mesh(armGeo, teal);
      a.position.y = -0.22;
      const h = new THREE.Mesh(handGeo, white);
      h.position.y = -0.48;
      arm.add(a, h);
      arm.rotation.z = 0.15 * side;
      this.body.add(arm);
    }

    // hover base
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.18, 0.18, 20), dark);
    base.position.y = 0.0;
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 8, 28), glow(0x5ff6ff, 2.2));
    this.ring.rotation.x = Math.PI / 2;
    this.ring.position.y = -0.1;
    this.body.add(base, this.ring);

    this.body.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });

    // soft contact shadow on the ground
    const blob = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false }),
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.02;
    this.group.add(blob, this.body);
    this.body.position.y = this.hoverY;
    this.group.scale.setScalar(scale);
  }

  update(dt: number): void {
    this.t += dt;
    const t = this.t;
    this.body.position.y = this.hoverY + Math.sin(t * 2.2) * 0.08;
    this.ring.scale.setScalar(1 + Math.sin(t * 6) * 0.08);
    (this.bulb.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.2 + Math.sin(t * 4) * 0.6;
    this.armL.rotation.z = -0.15 - Math.sin(t * 2.2) * 0.06;
    if (this.waving > 0) {
      this.waving -= dt;
      this.armR.rotation.z = 2.4 + Math.sin(t * 14) * 0.35;
    } else {
      this.armR.rotation.z += (0.15 + Math.sin(t * 2.2) * 0.06 - this.armR.rotation.z) * Math.min(1, dt * 8);
    }
    // blinking (squash) and happy eyes (^ ^)
    this.blinkIn -= dt;
    let eyeY = 1 - this.happy * 0.6;
    if (this.blinkIn < 0) {
      eyeY = 0.1;
      if (this.blinkIn < -0.12) this.blinkIn = 2 + Math.random() * 3;
    }
    for (const e of this.eyes) e.scale.y = eyeY;
    this.mouth.scale.setScalar(1 + this.happy * 0.5);
  }

  wave(seconds = 1.6): void {
    this.waving = seconds;
  }

  async hop(height = 0.8): Promise<void> {
    sound.play('pop');
    this.happy = 1;
    await tween(0.5, (k) => {
      this.group.position.y = Math.sin(k * Math.PI) * height;
    }, { ease: Ease.linear });
    this.happy = 0;
  }

  async celebrate(): Promise<void> {
    this.happy = 1;
    sound.play('pop');
    const startRot = this.group.rotation.y;
    await tween(0.9, (k) => {
      this.group.position.y = Math.sin(k * Math.PI) * 1.2;
      this.group.rotation.y = startRot + k * Math.PI * 2;
    }, { ease: Ease.inOutSine });
    this.wave(1.2);
    setTimeout(() => (this.happy = 0), 1200);
  }

  /** Little "no" head shake for a wrong answer (never scolding). */
  async shake(): Promise<void> {
    await tween(0.6, (k) => {
      this.head.rotation.z = Math.sin(k * Math.PI * 4) * 0.25 * (1 - k);
    }, { ease: Ease.linear });
  }

  async nod(): Promise<void> {
    await tween(0.5, (k) => {
      this.head.rotation.x = Math.sin(k * Math.PI * 2) * 0.2;
    }, { ease: Ease.linear });
  }

  faceTowards(x: number, z: number, dur = 0.25): Promise<void> {
    const target = Math.atan2(x - this.group.position.x, z - this.group.position.z);
    let cur = this.group.rotation.y;
    let diff = target - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return tween(dur, (k) => {
      this.group.rotation.y = cur + diff * k;
    });
  }

  /** Turns to face the camera/player. */
  faceFront(dur = 0.3): Promise<void> {
    return this.faceTowards(this.group.position.x, this.group.position.z + 10, dur);
  }

  async moveTo(x: number, z: number, speed = 3): Promise<void> {
    await this.faceTowards(x, z, 0.2);
    const dist = Math.hypot(x - this.group.position.x, z - this.group.position.z);
    sound.play('whoosh');
    await to(this.group.position, { x, z }, Math.max(0.3, dist / speed), { ease: Ease.inOutCubic });
  }

  setEyeColor(color: THREE.ColorRepresentation): void {
    this.eyeMat.color.set(color);
    this.eyeMat.emissive.set(color);
  }
}
