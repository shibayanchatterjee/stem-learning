import * as THREE from 'three';
import { mat, PALETTE } from '../core/materials';

// Procedural environment pieces: sky, floating islands, trees, clouds, flowers.

export function shadowy<T extends THREE.Object3D>(obj: T, cast = true, receive = true): T {
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
  return obj;
}

export function mesh(geo: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function makeSky(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(400, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x3f9dff) },
      mid: { value: new THREE.Color(0xbfe4ff) },
      bottom: { value: new THREE.Color(0xffe2c4) },
      sunDir: { value: new THREE.Vector3(0.45, 0.55, 0.4).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.55)) : mix(mid, bottom, pow(min(-h * 2.0, 1.0), 0.7));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        c += vec3(1.0, 0.9, 0.7) * (pow(s, 400.0) * 1.2 + pow(s, 12.0) * 0.18);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(geo, material);
  sky.renderOrder = -1;
  return sky;
}

/** A floating island whose grassy top sits at y = 0. */
export function makeIsland(radius: number, depth = radius * 0.9, grass: THREE.ColorRepresentation = PALETTE.grass): THREE.Group {
  const g = new THREE.Group();
  const top = mesh(new THREE.CylinderGeometry(radius, radius * 0.98, 0.6, 48), mat(grass, { rough: 0.85 }), 0, -0.3, 0);
  g.add(top);
  const lip = mesh(new THREE.TorusGeometry(radius * 0.985, 0.18, 8, 48), mat(PALETTE.grassDark, { rough: 0.9 }), 0, -0.45, 0);
  lip.rotation.x = Math.PI / 2;
  g.add(lip);
  const dirt = mesh(new THREE.CylinderGeometry(radius * 0.97, radius * 0.85, 1.3, 32), mat(PALETTE.dirt, { rough: 1 }), 0, -1.25, 0);
  g.add(dirt);

  const cone = new THREE.ConeGeometry(radius * 0.85, depth, 11, 5);
  cone.rotateX(Math.PI);
  const pos = cone.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > depth / 2 - 0.01 || y < -depth / 2 + 0.01) continue;
    pos.setX(i, pos.getX(i) * (0.8 + Math.random() * 0.35));
    pos.setZ(i, pos.getZ(i) * (0.8 + Math.random() * 0.35));
    pos.setY(i, y + (Math.random() - 0.5) * 0.4);
  }
  cone.computeVertexNormals();
  const under = mesh(cone, mat(PALETTE.dirtDark, { rough: 1, flat: true }), 0, -1.9 - depth / 2, 0);
  g.add(under);

  for (let i = 0; i < 6; i++) {
    const r = makeRock(0.3 + Math.random() * 0.5, PALETTE.dirtDark);
    const a = Math.random() * Math.PI * 2;
    r.position.set(Math.cos(a) * radius * 0.6, -2.2 - Math.random() * depth * 0.5, Math.sin(a) * radius * 0.6);
    g.add(r);
  }
  return g;
}

export function makeRock(size = 0.5, color: THREE.ColorRepresentation = PALETTE.rock): THREE.Mesh {
  const r = mesh(new THREE.DodecahedronGeometry(size, 0), mat(color, { rough: 0.9, flat: true }));
  r.scale.set(1, 0.7 + Math.random() * 0.3, 0.9);
  r.rotation.set(Math.random(), Math.random() * 6, Math.random());
  return r;
}

const FOLIAGE = [0x5fcf4a, 0x4cbb3b, 0x7ddc5a, 0x45a83a];

export function makeTree(style: 'round' | 'pine' | 'candy' = 'round', scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = mesh(new THREE.CylinderGeometry(0.16, 0.26, 1.5, 8), mat(PALETTE.woodDark, { rough: 0.9 }), 0, 0.75, 0);
  g.add(trunk);
  if (style === 'pine') {
    for (let i = 0; i < 3; i++) {
      const c = mesh(new THREE.ConeGeometry(1.1 - i * 0.28, 1.3, 8), mat(0x3aa65a, { rough: 0.8, flat: true }), 0, 1.5 + i * 0.75, 0);
      g.add(c);
    }
  } else {
    const color = style === 'candy' ? [0xff9ecf, 0xffb6dc, 0xff85c0] : FOLIAGE;
    const blobs: [number, number, number, number][] = [
      [0, 2.1, 0, 1],
      [0.6, 1.8, 0.2, 0.7],
      [-0.55, 1.85, -0.1, 0.75],
      [0.1, 2.6, -0.2, 0.65],
    ];
    blobs.forEach(([x, y, z, s], i) => {
      const b = mesh(new THREE.IcosahedronGeometry(s, 1), mat(color[i % color.length], { rough: 0.8, flat: true }), x, y, z);
      g.add(b);
    });
  }
  g.scale.setScalar(scale);
  return g;
}

export function makeBush(scale = 1): THREE.Group {
  const g = new THREE.Group();
  [
    [0, 0.35, 0, 0.5],
    [0.4, 0.3, 0.1, 0.38],
    [-0.38, 0.28, 0.05, 0.36],
  ].forEach(([x, y, z, s], i) => g.add(mesh(new THREE.IcosahedronGeometry(s, 1), mat(FOLIAGE[i], { rough: 0.8, flat: true }), x, y, z)));
  g.scale.setScalar(scale);
  return g;
}

export function makeCloud(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const m = mat(0xffffff, { rough: 1, emissive: 0xffffff, emissiveIntensity: 0.25 });
  const geo = new THREE.SphereGeometry(1, 16, 12);
  const parts: [number, number, number, number][] = [
    [0, 0, 0, 1.2],
    [1.2, -0.2, 0.1, 0.9],
    [-1.2, -0.25, 0, 0.85],
    [0.5, 0.5, -0.2, 0.8],
    [-0.5, 0.4, 0.3, 0.75],
  ];
  for (const [x, y, z, s] of parts) {
    const p = new THREE.Mesh(geo, m);
    p.position.set(x, y, z);
    p.scale.set(s, s * 0.75, s);
    g.add(p);
  }
  g.scale.setScalar(scale);
  return g;
}

export function makeFlower(color: THREE.ColorRepresentation = PALETTE.pink, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.5, 5), mat(0x3aa65a), 0, 0.25, 0));
  const head = new THREE.Group();
  head.position.y = 0.52;
  head.add(mesh(new THREE.SphereGeometry(0.08, 10, 8), mat(PALETTE.yellow)));
  const petalGeo = new THREE.SphereGeometry(0.09, 8, 6);
  for (let i = 0; i < 5; i++) {
    const p = mesh(petalGeo, mat(color, { rough: 0.6 }));
    const a = (i / 5) * Math.PI * 2;
    p.position.set(Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13);
    p.scale.set(1, 0.4, 1);
    head.add(p);
  }
  g.add(head);
  g.scale.setScalar(scale);
  return g;
}

export function makeGrass(count: number, radius: number, avoidRadius = 0): THREE.InstancedMesh {
  const geo = new THREE.ConeGeometry(0.06, 0.32, 4);
  geo.translate(0, 0.16, 0);
  const inst = new THREE.InstancedMesh(geo, mat(PALETTE.grassDark, { rough: 0.9 }), count);
  const d = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    let x = 0;
    let z = 0;
    do {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * radius;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    } while (Math.hypot(x, z) < avoidRadius);
    d.position.set(x, 0, z);
    d.rotation.set((Math.random() - 0.5) * 0.4, Math.random() * 6, (Math.random() - 0.5) * 0.4);
    d.scale.setScalar(0.6 + Math.random() * 0.9);
    d.updateMatrix();
    inst.setMatrixAt(i, d.matrix);
  }
  inst.receiveShadow = true;
  return inst;
}

/** Scatters decoration on a ring of an island, avoiding given circles. */
export function scatter(
  parent: THREE.Object3D,
  count: number,
  rMin: number,
  rMax: number,
  maker: (i: number) => THREE.Object3D,
  avoid: { x: number; z: number; r: number }[] = [],
): void {
  let placed = 0;
  let guard = 0;
  while (placed < count && guard++ < count * 40) {
    const a = Math.random() * Math.PI * 2;
    const r = rMin + Math.random() * (rMax - rMin);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (avoid.some((c) => Math.hypot(c.x - x, c.z - z) < c.r)) continue;
    const o = maker(placed);
    o.position.x = x;
    o.position.z = z;
    o.rotation.y = Math.random() * Math.PI * 2;
    parent.add(o);
    placed++;
  }
}

/** Standard decorated activity stage: an island with trees, flowers and grass. */
export interface StageOpts {
  clear?: number;
  trees?: number;
  grass?: THREE.ColorRepresentation;
  /** extra circles to keep free of trees and bushes */
  avoid?: { x: number; z: number; r: number }[];
}

export function makeStage(radius = 9, opts: StageOpts = {}): THREE.Group {
  const g = makeIsland(radius, radius * 0.8, opts.grass);
  const clear = opts.clear ?? radius * 0.6;
  g.add(makeGrass(160, radius - 0.4, clear));
  const flowerColors = [PALETTE.pink, PALETTE.yellow, 0xffffff, PALETTE.purple, PALETTE.red];
  scatter(g, opts.trees ?? 5, radius * 0.72, radius * 0.9, (i) => makeTree(i % 3 === 2 ? 'pine' : 'round', 0.8 + Math.random() * 0.4), [
    { x: 0, z: radius, r: radius * 0.9 },
    ...(opts.avoid ?? []),
  ]);
  scatter(g, 4, radius * 0.65, radius * 0.92, () => makeBush(0.8 + Math.random() * 0.5), [
    { x: 0, z: radius, r: radius * 0.5 },
    ...(opts.avoid ?? []),
  ]);
  scatter(g, 14, clear, radius * 0.95, (i) => makeFlower(flowerColors[i % flowerColors.length], 0.9 + Math.random() * 0.6));
  scatter(g, 4, clear, radius * 0.9, () => makeRock(0.25 + Math.random() * 0.3));
  return shadowy(g);
}
