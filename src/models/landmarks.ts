import * as THREE from 'three';
import { mat, glow, PALETTE } from '../core/materials';
import { roundedBox, makeGear, makeApple, makeNumberBlock, shapeGeometry } from './props';
import { mesh, shadowy, makeTree } from './world';

// The four zone landmarks on the hub island. Each returns the group plus an
// `animate` callback for its ambient motion.

export interface Landmark {
  group: THREE.Group;
  animate: (dt: number, t: number) => void;
}

/** Robotics: the Gear Workshop, with turning gears and a puffing chimney. */
export function makeWorkshop(): Landmark {
  const g = new THREE.Group();
  g.add(mesh(roundedBox(3.4, 2.4, 2.8, 0.25), mat(0x8fa3c4, { rough: 0.45, metal: 0.2 }), 0, 1.2, 0));
  const roof = mesh(new THREE.ConeGeometry(2.6, 1.5, 4), mat(PALETTE.orange, { rough: 0.5 }), 0, 3.15, 0);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1, 1, 0.85);
  g.add(roof);
  g.add(mesh(roundedBox(1.1, 1.5, 0.15, 0.1), mat(0x4a5670, { rough: 0.4 }), 0, 0.75, 1.42));
  g.add(mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.4, 14), mat(0x5b6478, { metal: 0.4, rough: 0.4 }), 1.1, 3.5, -0.4));
  const big = makeGear(PALETTE.yellow, 0.75, 10);
  big.position.set(-0.85, 1.7, 1.5);
  const small = makeGear(PALETTE.teal, 0.45, 8);
  small.position.set(0.25, 2.05, 1.5);
  g.add(big, small);
  for (const x of [-1.2, 1.2]) g.add(mesh(new THREE.SphereGeometry(0.14, 12, 10), glow(0x5ff6ff, 1.5), x, 0.5, 1.45));
  shadowy(g);
  return {
    group: g,
    animate: (dt) => {
      big.rotation.z += dt * 0.8;
      small.rotation.z -= dt * 1.35;
    },
  };
}

/** Crafts: the Rainbow Studio, a round hut under a rainbow with a giant brush. */
export function makeStudio(): Landmark {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(1.6, 1.7, 2.2, 28), mat(0xfff1e0, { rough: 0.6 }), 0, 1.1, 0));
  g.add(mesh(new THREE.ConeGeometry(2.1, 1.8, 28), mat(PALETTE.pink, { rough: 0.5 }), 0, 3.1, 0));
  g.add(mesh(new THREE.SphereGeometry(0.2, 12, 10), mat(PALETTE.yellow), 0, 4.1, 0));
  g.add(mesh(roundedBox(0.9, 1.4, 0.2, 0.1), mat(PALETTE.purple, { rough: 0.4 }), 0, 0.7, 1.6));
  // paint splats on the wall
  [[PALETTE.red, -0.9, 1.5], [PALETTE.blue, 0.95, 1.7], [PALETTE.yellow, -0.4, 2.0]].forEach(([c, x, y]) => {
    const s = mesh(new THREE.CircleGeometry(0.25, 16), mat(c, { rough: 0.3 }), x, y, 0);
    const a = Math.atan2(x, 1.2);
    s.position.set(Math.sin(a) * 1.66, y, Math.cos(a) * 1.66);
    s.rotation.y = a;
    g.add(s);
  });
  // rainbow arch
  const colors = [PALETTE.red, PALETTE.orange, PALETTE.yellow, PALETTE.green, PALETTE.blue, PALETTE.purple];
  const rainbow = new THREE.Group();
  colors.forEach((c, i) => {
    const r = mesh(new THREE.TorusGeometry(3.3 - i * 0.22, 0.12, 10, 48, Math.PI), mat(c, { rough: 0.4, emissive: c, emissiveIntensity: 0.15 }));
    rainbow.add(r);
  });
  rainbow.position.set(0, 0, -1.2);
  g.add(rainbow);
  // giant paint brush
  const brush = new THREE.Group();
  brush.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.4, 10), mat(PALETTE.wood), 0, 1.2, 0));
  brush.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.35, 12), mat(0xd9dee8, { metal: 0.7, rough: 0.3 }), 0, 2.5, 0));
  brush.add(mesh(new THREE.ConeGeometry(0.2, 0.6, 12), mat(PALETTE.blue), 0, 2.95, 0));
  brush.position.set(2.1, 0, 0.8);
  brush.rotation.z = -0.25;
  g.add(brush);
  // a palette leaning on the hut
  const pal = mesh(shapeGeometry('heart', 1.0, 1.0, 0.08), mat(0xf3c78f, { rough: 0.6 }), -1.9, 0.6, 1);
  pal.rotation.set(-0.3, 0.6, 0);
  g.add(pal);
  shadowy(g);
  return {
    group: g,
    animate: (_, t) => {
      brush.rotation.z = -0.25 + Math.sin(t * 1.5) * 0.06;
    },
  };
}

/** Maths: the Number Garden, an apple tree with stacked number blocks. */
export function makeGarden(): Landmark {
  const g = new THREE.Group();
  const tree = makeTree('round', 1.5);
  g.add(tree);
  const apples: THREE.Group[] = [];
  [[0.7, 3.0, 0.9], [-0.7, 2.7, 0.9], [0.1, 3.7, 0.9], [1.1, 2.6, 0.2], [-1.0, 3.3, 0.2]].forEach(([x, y, z]) => {
    const a = makeApple();
    a.position.set(x, y, z);
    apples.push(a);
    g.add(a);
  });
  const blocks: [string, string, number, number, number][] = [
    ['1', '#ff5a5f', 1.4, 0.45, 1.2],
    ['2', '#3a86ff', 2.35, 0.45, 1.0],
    ['3', '#3ddc84', 1.9, 1.35, 1.1],
  ];
  blocks.forEach(([t, c, x, y, z]) => {
    const b = makeNumberBlock(t, c, 0.9);
    b.position.set(x, y, z);
    b.rotation.y = -0.3;
    g.add(b);
  });
  // little fence
  for (let i = 0; i < 6; i++) {
    g.add(mesh(roundedBox(0.15, 0.8, 0.15, 0.05), mat(0xfff7e6), -2.3 + i * 0.5, 0.4, 2.0));
  }
  g.add(mesh(roundedBox(2.8, 0.12, 0.1, 0.04), mat(0xfff7e6), -1.05, 0.55, 2.0));
  shadowy(g);
  return {
    group: g,
    animate: (_, t) => apples.forEach((a, i) => (a.rotation.z = Math.sin(t * 2 + i) * 0.12)),
  };
}

/** Science: the Discovery Lab, an observatory dome with a bubbling beaker. */
export function makeLab(): Landmark {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(1.8, 1.9, 1.8, 32), mat(PALETTE.white, { rough: 0.4 }), 0, 0.9, 0));
  g.add(mesh(new THREE.SphereGeometry(1.8, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x7fb8ff, { rough: 0.3, metal: 0.3 }), 0, 1.8, 0));
  const slit = mesh(roundedBox(0.5, 1.6, 0.4, 0.1), mat(0x1b2440), 0, 2.6, 1.2);
  slit.rotation.x = -0.6;
  g.add(slit);
  const scope = mesh(new THREE.CylinderGeometry(0.15, 0.22, 1.6, 14), mat(0xd9dee8, { metal: 0.7, rough: 0.3 }), 0, 3.4, 1.2);
  scope.rotation.x = 0.9;
  g.add(scope);
  g.add(mesh(roundedBox(0.9, 1.3, 0.2, 0.1), mat(PALETTE.teal, { rough: 0.4 }), 0, 0.65, 1.85));
  // big beaker with bubbling potion
  const beaker = new THREE.Group();
  beaker.position.set(2.2, 0, 0.9);
  beaker.add(
    mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 1.5, 24, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.3, roughness: 0.05, side: THREE.DoubleSide }),
      0, 0.75, 0,
    ),
  );
  beaker.add(mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 24), glow(0x3ddc84, 0.6), 0, 0.46, 0));
  const bubbles: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const b = mesh(new THREE.SphereGeometry(0.08 + Math.random() * 0.06, 10, 8), glow(0xb9ffd0, 0.8), (Math.random() - 0.5) * 0.6, 1, (Math.random() - 0.5) * 0.6);
    b.userData.phase = Math.random();
    bubbles.push(b);
    beaker.add(b);
  }
  g.add(beaker);
  shadowy(g);
  return {
    group: g,
    animate: (_, t) => {
      bubbles.forEach((b) => {
        const k = (t * 0.4 + b.userData.phase) % 1;
        b.position.y = 0.95 + k * 1.2;
        b.scale.setScalar(1 - k * 0.6);
      });
    },
  };
}
