import * as THREE from 'three';

// Particle bursts (confetti, sparkles, splashes, smoke) built on InstancedMesh.

interface Burst {
  mesh: THREE.InstancedMesh;
  pos: Float32Array;
  vel: Float32Array;
  rot: Float32Array;
  spin: Float32Array;
  age: number;
  life: number;
  gravity: number;
  drag: number;
  baseScale: number;
  grow: number;
}

const bursts: Burst[] = [];
const dummy = new THREE.Object3D();

const geoms = {
  confetti: new THREE.PlaneGeometry(0.14, 0.24),
  star: new THREE.OctahedronGeometry(0.09, 0),
  drop: new THREE.SphereGeometry(0.07, 8, 6),
  puff: new THREE.IcosahedronGeometry(0.35, 1),
};

export interface BurstOpts {
  count?: number;
  colors?: THREE.ColorRepresentation[];
  speed?: number;
  up?: number;
  spread?: number;
  gravity?: number;
  life?: number;
  size?: number;
  grow?: number;
  drag?: number;
  kind?: keyof typeof geoms;
}

export function burst(parent: THREE.Object3D, at: THREE.Vector3, opts: BurstOpts = {}): void {
  const count = opts.count ?? 40;
  const kind = opts.kind ?? 'confetti';
  const material =
    kind === 'puff'
      ? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.9 })
      : new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true });
  const mesh = new THREE.InstancedMesh(geoms[kind], material, count);
  mesh.frustumCulled = false;
  const colors = (opts.colors ?? [0xff5a5f, 0xffd23f, 0x3ddc84, 0x3a86ff, 0x9b5de5, 0xff85c0]).map((c) => new THREE.Color(c));
  const speed = opts.speed ?? 4;
  const spread = opts.spread ?? 1;
  const b: Burst = {
    mesh,
    pos: new Float32Array(count * 3),
    vel: new Float32Array(count * 3),
    rot: new Float32Array(count * 3),
    spin: new Float32Array(count * 3),
    age: 0,
    life: opts.life ?? 1.6,
    gravity: opts.gravity ?? 9,
    drag: opts.drag ?? 0.6,
    baseScale: opts.size ?? 1,
    grow: opts.grow ?? 0,
  };
  for (let i = 0; i < count; i++) {
    b.pos[i * 3] = at.x;
    b.pos[i * 3 + 1] = at.y;
    b.pos[i * 3 + 2] = at.z;
    const a = Math.random() * Math.PI * 2;
    const r = (0.3 + Math.random()) * speed * spread;
    b.vel[i * 3] = Math.cos(a) * r;
    b.vel[i * 3 + 1] = (opts.up ?? speed) * (0.6 + Math.random() * 0.8);
    b.vel[i * 3 + 2] = Math.sin(a) * r;
    for (let k = 0; k < 3; k++) {
      b.rot[i * 3 + k] = Math.random() * Math.PI * 2;
      b.spin[i * 3 + k] = (Math.random() - 0.5) * 12;
    }
    mesh.setColorAt(i, colors[i % colors.length]);
  }
  parent.add(mesh);
  bursts.push(b);
  stepBurst(b, 0);
}

function stepBurst(b: Burst, dt: number): void {
  b.age += dt;
  const n = b.mesh.count;
  const lifeK = Math.min(1, b.age / b.life);
  const fade = lifeK > 0.7 ? 1 - (lifeK - 0.7) / 0.3 : 1;
  const scale = b.baseScale * (1 + b.grow * lifeK) * Math.max(fade, 0.001);
  const damp = Math.exp(-b.drag * dt);
  for (let i = 0; i < n; i++) {
    const j = i * 3;
    b.vel[j + 1] -= b.gravity * dt;
    b.vel[j] *= damp;
    b.vel[j + 2] *= damp;
    b.pos[j] += b.vel[j] * dt;
    b.pos[j + 1] += b.vel[j + 1] * dt;
    b.pos[j + 2] += b.vel[j + 2] * dt;
    b.rot[j] += b.spin[j] * dt;
    b.rot[j + 1] += b.spin[j + 1] * dt;
    b.rot[j + 2] += b.spin[j + 2] * dt;
    dummy.position.set(b.pos[j], b.pos[j + 1], b.pos[j + 2]);
    dummy.rotation.set(b.rot[j], b.rot[j + 1], b.rot[j + 2]);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    b.mesh.setMatrixAt(i, dummy.matrix);
  }
  b.mesh.instanceMatrix.needsUpdate = true;
  if (b.mesh.instanceColor) b.mesh.instanceColor.needsUpdate = dt === 0;
  (b.mesh.material as THREE.Material).opacity = Math.max(0, fade) * 0.95;
}

export function updateFx(dt: number): void {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    stepBurst(b, dt);
    if (b.age >= b.life) {
      b.mesh.removeFromParent();
      (b.mesh.material as THREE.Material).dispose();
      b.mesh.dispose();
      bursts.splice(i, 1);
    }
  }
}

export function clearFx(): void {
  for (const b of bursts) {
    b.mesh.removeFromParent();
    (b.mesh.material as THREE.Material).dispose();
    b.mesh.dispose();
  }
  bursts.length = 0;
}

// Handy presets
export const FX = {
  confetti: (parent: THREE.Object3D, at: THREE.Vector3) =>
    burst(parent, at, { count: 90, speed: 3.5, up: 7, gravity: 6, life: 2.4, drag: 1.2 }),
  sparkle: (parent: THREE.Object3D, at: THREE.Vector3, color: THREE.ColorRepresentation = 0xffe066) =>
    burst(parent, at, { kind: 'star', count: 24, colors: [color, 0xffffff], speed: 2.4, up: 2.5, gravity: 1.5, life: 0.9 }),
  splash: (parent: THREE.Object3D, at: THREE.Vector3) =>
    burst(parent, at, { kind: 'drop', count: 36, colors: [0x7fd3ff, 0xbfe9ff, 0xffffff], speed: 1.6, up: 4.5, gravity: 12, life: 0.9 }),
  smoke: (parent: THREE.Object3D, at: THREE.Vector3, count = 14) =>
    burst(parent, at, {
      kind: 'puff', count, colors: [0xffffff, 0xeeeeee, 0xdddddd], speed: 1.4, up: 0.8, gravity: -0.6, life: 1.6, grow: 1.6, drag: 2,
    }),
};
