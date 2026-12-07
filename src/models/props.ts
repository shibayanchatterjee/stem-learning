import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mat, glow, PALETTE, textTexture } from '../core/materials';
import { mesh, shadowy } from './world';

// Reusable procedural props shared by several scenes.

export function roundedBox(w: number, h: number, d: number, r = 0.08, seg = 3): RoundedBoxGeometry {
  return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2));
}

// ---------------------------------------------------------------- shapes

export type ShapeKind = 'circle' | 'square' | 'triangle' | 'rectangle' | 'star' | 'heart';

export function shape2D(kind: ShapeKind, w = 1, h = w): THREE.Shape {
  const s = new THREE.Shape();
  switch (kind) {
    case 'circle':
      s.absarc(0, 0, w / 2, 0, Math.PI * 2, false);
      break;
    case 'square':
    case 'rectangle': {
      const r = Math.min(w, h) * 0.08;
      const x = -w / 2;
      const y = -h / 2;
      s.moveTo(x + r, y);
      s.lineTo(x + w - r, y);
      s.quadraticCurveTo(x + w, y, x + w, y + r);
      s.lineTo(x + w, y + h - r);
      s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      s.lineTo(x + r, y + h);
      s.quadraticCurveTo(x, y + h, x, y + h - r);
      s.lineTo(x, y + r);
      s.quadraticCurveTo(x, y, x + r, y);
      break;
    }
    case 'triangle':
      s.moveTo(-w / 2, -h / 2);
      s.lineTo(w / 2, -h / 2);
      s.lineTo(0, h / 2);
      s.closePath();
      break;
    case 'star':
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? w / 2 : w / 4.6;
        const a = Math.PI / 2 + (i * Math.PI) / 5;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) s.moveTo(x, y);
        else s.lineTo(x, y);
      }
      s.closePath();
      break;
    case 'heart': {
      const k = w / 2;
      s.moveTo(0, -k * 0.9);
      s.bezierCurveTo(-k * 1.6, k * 0.1, -k * 0.6, k * 1.2, 0, k * 0.45);
      s.bezierCurveTo(k * 0.6, k * 1.2, k * 1.6, k * 0.1, 0, -k * 0.9);
      break;
    }
  }
  return s;
}

export function extrude(shape: THREE.Shape, depth = 0.2, bevel = 0.05): THREE.ExtrudeGeometry {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 32,
  });
  g.center();
  return g;
}

export function shapeGeometry(kind: ShapeKind, w = 1, h = w, depth = 0.2): THREE.ExtrudeGeometry {
  return extrude(shape2D(kind, w, h), depth);
}

// ---------------------------------------------------------------- mechanical

export function gearGeometry(teeth = 10, rOuter = 1, rInner = 0.8, hole = 0.3, depth = 0.25): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts: [number, number][] = [
      [rInner, a],
      [rOuter, a + step * 0.15],
      [rOuter, a + step * 0.45],
      [rInner, a + step * 0.6],
    ];
    pts.forEach(([r, an], j) => {
      const x = Math.cos(an) * r;
      const y = Math.sin(an) * r;
      if (i === 0 && j === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    });
  }
  s.closePath();
  const h = new THREE.Path();
  h.absarc(0, 0, hole, 0, Math.PI * 2, true);
  s.holes.push(h);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 16 });
  g.center();
  return g;
}

export function makeGear(color: THREE.ColorRepresentation = PALETTE.orange, size = 1, teeth = 10): THREE.Mesh {
  return mesh(gearGeometry(teeth, size, size * 0.8, size * 0.28, size * 0.25), mat(color, { rough: 0.35, metal: 0.3 }));
}

function boltShape(s = 1): THREE.Shape {
  const sh = new THREE.Shape();
  const p: [number, number][] = [
    [0.1, 0.5],
    [-0.25, -0.05],
    [0.0, -0.05],
    [-0.1, -0.5],
    [0.25, 0.08],
    [0.0, 0.08],
  ];
  p.forEach(([x, y], i) => (i ? sh.lineTo(x * s, y * s) : sh.moveTo(x * s, y * s)));
  sh.closePath();
  return sh;
}

export function makeBattery(scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 28), mat(PALETTE.green, { rough: 0.3 }), 0, 0.45, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.325, 0.325, 0.25, 28), mat(PALETTE.navy, { rough: 0.3 }), 0, 0.2, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 16), mat(0xffc94d, { metal: 0.8, rough: 0.25 }), 0, 0.96, 0));
  const bolt = mesh(extrude(boltShape(0.55), 0.04, 0.02), glow(PALETTE.yellow, 1.6), 0, 0.55, 0.33);
  g.add(bolt);
  g.scale.setScalar(scale);
  return g;
}

export function makeCrystal(color: THREE.ColorRepresentation, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.5, 0),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.1,
      roughness: 0.1,
      metalness: 0.1,
      transparent: true,
      opacity: 0.88,
      flatShading: true,
    }),
  );
  outer.scale.set(1, 1.6, 1);
  const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.25, 0), glow(0xffffff, 2));
  inner.scale.set(1, 1.6, 1);
  g.add(outer, inner);
  const light = new THREE.PointLight(color, 4, 6, 1.5);
  g.add(light);
  g.scale.setScalar(scale);
  return g;
}

// ---------------------------------------------------------------- rocket

export interface Rocket {
  group: THREE.Group;
  flame: THREE.Mesh;
}

export function makeRocket(scale = 1): Rocket {
  const g = new THREE.Group();
  const profile = [
    [0, 0],
    [0.7, 0],
    [0.95, 0.6],
    [1.05, 1.6],
    [1.0, 2.6],
    [0.8, 3.4],
    [0.45, 4.0],
    [0, 4.3],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const body = mesh(new THREE.LatheGeometry(profile, 40), mat(PALETTE.white, { rough: 0.3 }), 0, 0.5, 0);
  g.add(body);
  const noseBand = mesh(new THREE.CylinderGeometry(0.62, 0.86, 0.5, 40), mat(PALETTE.red, { rough: 0.35 }), 0, 3.95, 0);
  g.add(noseBand);
  const stripe = mesh(new THREE.CylinderGeometry(1.07, 1.07, 0.25, 40), mat(PALETTE.teal, { rough: 0.35 }), 0, 1.9, 0);
  g.add(stripe);
  // porthole
  const rim = mesh(new THREE.TorusGeometry(0.38, 0.08, 12, 32), mat(0xd9dee8, { metal: 0.6, rough: 0.25 }), 0, 3.0, 0.98);
  rim.rotation.x = -0.08;
  const glass = mesh(new THREE.CircleGeometry(0.36, 32), mat(0x7fd8ff, { emissive: 0x2aa7ff, emissiveIntensity: 0.5, rough: 0.05 }), 0, 3.0, 0.97);
  glass.rotation.x = -0.08;
  g.add(rim, glass);
  // fins
  const fin = new THREE.Shape();
  fin.moveTo(0, 0);
  fin.lineTo(0.9, -0.5);
  fin.lineTo(0.9, -1.1);
  fin.lineTo(0, -0.2);
  fin.lineTo(0, 1.2);
  fin.closePath();
  const finGeo = extrude(fin, 0.14, 0.04);
  for (let i = 0; i < 3; i++) {
    const f = mesh(finGeo, mat(PALETTE.red, { rough: 0.35 }));
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const holder = new THREE.Group();
    holder.rotation.y = a;
    f.position.set(1.25, 1.0, 0);
    holder.add(f);
    g.add(holder);
  }
  g.add(mesh(new THREE.CylinderGeometry(0.45, 0.65, 0.5, 24), mat(0x5b6478, { metal: 0.7, rough: 0.3 }), 0, 0.3, 0));
  const flameGeo = new THREE.ConeGeometry(0.5, 1.8, 20);
  flameGeo.rotateX(Math.PI);
  const flame = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xffa630, transparent: true, opacity: 0.9 }));
  flame.position.y = -0.8;
  flame.visible = false;
  g.add(flame);
  g.scale.setScalar(scale);
  shadowy(g);
  return { group: g, flame };
}

// ---------------------------------------------------------------- food & friends

const appleGeo = new THREE.SphereGeometry(0.3, 20, 16);
export function makeApple(color: THREE.ColorRepresentation = PALETTE.red): THREE.Group {
  const g = new THREE.Group();
  const body = mesh(appleGeo, mat(color, { rough: 0.25 }));
  body.scale.set(1, 0.92, 1);
  g.add(body);
  g.add(mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.16, 6), mat(PALETTE.woodDark), 0, 0.3, 0));
  const leaf = mesh(new THREE.SphereGeometry(0.08, 8, 6), mat(0x3ddc84), 0.08, 0.33, 0);
  leaf.scale.set(1.4, 0.3, 0.7);
  leaf.rotation.z = -0.5;
  g.add(leaf);
  return g;
}

export function makeBasket(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const wicker = mat(0xd49a5a, { rough: 0.9, side: THREE.DoubleSide });
  g.add(mesh(new THREE.CylinderGeometry(0.95, 0.72, 0.75, 24, 3, true), wicker, 0, 0.38, 0));
  g.add(mesh(new THREE.CircleGeometry(0.72, 24).rotateX(-Math.PI / 2), wicker, 0, 0.02, 0));
  const rim = mesh(new THREE.TorusGeometry(0.95, 0.07, 8, 32), mat(0xb5793d, { rough: 0.8 }), 0, 0.76, 0);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  for (let i = 0; i < 3; i++) {
    const band = mesh(new THREE.TorusGeometry(0.76 + i * 0.08, 0.025, 6, 32), mat(0xb5793d, { rough: 0.8 }), 0, 0.2 + i * 0.2, 0);
    band.rotation.x = Math.PI / 2;
    g.add(band);
  }
  g.scale.setScalar(scale);
  return g;
}

export interface Bear {
  group: THREE.Group;
  head: THREE.Group;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
}

/** Benny the bear, the garden friend in the maths zone. */
export function makeBear(scale = 1): Bear {
  const g = new THREE.Group();
  const fur = mat(0xb9784a, { rough: 0.9 });
  const light = mat(0xf2cfa2, { rough: 0.9 });
  const black = mat(0x1d1d24, { rough: 0.2 });
  const body = mesh(new THREE.SphereGeometry(0.75, 24, 18), fur, 0, 0.85, 0);
  body.scale.set(1, 1.1, 0.95);
  const belly = mesh(new THREE.SphereGeometry(0.5, 20, 14), light, 0, 0.8, 0.38);
  belly.scale.set(1, 1.1, 0.6);
  g.add(body, belly);
  for (const x of [-0.4, 0.4]) {
    const leg = mesh(new THREE.SphereGeometry(0.28, 14, 10), fur, x, 0.22, 0.25);
    leg.scale.set(1, 0.8, 1.2);
    g.add(leg);
  }
  const armL = mesh(new THREE.CapsuleGeometry(0.16, 0.4, 6, 10), fur, -0.72, 1.0, 0.1);
  armL.rotation.z = 0.6;
  const armR = mesh(new THREE.CapsuleGeometry(0.16, 0.4, 6, 10), fur, 0.72, 1.0, 0.1);
  armR.rotation.z = -0.6;
  g.add(armL, armR);
  const head = new THREE.Group();
  head.position.y = 1.85;
  head.add(mesh(new THREE.SphereGeometry(0.55, 24, 18), fur));
  const snout = mesh(new THREE.SphereGeometry(0.24, 16, 12), light, 0, -0.1, 0.45);
  snout.scale.set(1.2, 0.85, 0.9);
  head.add(snout);
  head.add(mesh(new THREE.SphereGeometry(0.08, 12, 8), black, 0, -0.02, 0.66));
  for (const x of [-0.2, 0.2]) {
    head.add(mesh(new THREE.SphereGeometry(0.07, 12, 8), black, x, 0.12, 0.48));
    head.add(mesh(new THREE.SphereGeometry(0.022, 8, 6), mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.6 }), x + 0.02, 0.15, 0.545));
    const ear = mesh(new THREE.SphereGeometry(0.18, 14, 10), fur, x * 2.1, 0.42, 0);
    head.add(ear);
    head.add(mesh(new THREE.SphereGeometry(0.1, 10, 8), light, x * 2.1, 0.42, 0.1));
    const cheek = mesh(new THREE.CircleGeometry(0.07, 16), mat(PALETTE.pink, { emissive: PALETTE.pink, emissiveIntensity: 0.3 }), x * 1.6, -0.08, 0.5);
    head.add(cheek);
  }
  g.add(head);
  g.scale.setScalar(scale);
  shadowy(g);
  return { group: g, head, armL, armR };
}

export interface Bird {
  group: THREE.Group;
  wings: THREE.Mesh[];
}

export function makeBird(color: THREE.ColorRepresentation = PALETTE.blue, scale = 1): Bird {
  const g = new THREE.Group();
  const body = mesh(new THREE.SphereGeometry(0.35, 18, 14), mat(color, { rough: 0.5 }));
  body.scale.set(1, 0.9, 1.15);
  g.add(body);
  g.add(mesh(new THREE.SphereGeometry(0.25, 16, 12), mat(color, { rough: 0.5 }), 0, 0.28, 0.25));
  const beak = mesh(new THREE.ConeGeometry(0.08, 0.2, 10), mat(PALETTE.orange), 0, 0.25, 0.52);
  beak.rotation.x = Math.PI / 2;
  g.add(beak);
  for (const x of [-0.1, 0.1]) g.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), mat(0x111111), x, 0.35, 0.44));
  const wings: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const geo = new THREE.SphereGeometry(0.28, 12, 8);
    geo.translate(0.25 * side, 0, 0);
    const w = mesh(geo, mat(new THREE.Color(color).offsetHSL(0, 0, -0.1), { rough: 0.5 }), 0.15 * side, 0.08, 0);
    w.scale.set(1, 0.25, 0.7);
    wings.push(w);
    g.add(w);
  }
  g.add(mesh(new THREE.SphereGeometry(0.12, 10, 8), mat(color), 0, 0.05, -0.4));
  g.scale.setScalar(scale);
  return { group: g, wings };
}

// ---------------------------------------------------------------- furniture & signs

export function makeTable(w = 4, d = 2, h = 1.1, color: THREE.ColorRepresentation = PALETTE.wood): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(roundedBox(w, 0.22, d, 0.08), mat(color, { rough: 0.7 }), 0, h, 0));
  const legGeo = new THREE.CylinderGeometry(0.09, 0.07, h, 10);
  for (const [x, z] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    g.add(mesh(legGeo, mat(PALETTE.woodDark, { rough: 0.8 }), x * (w / 2 - 0.25), h / 2, z * (d / 2 - 0.25)));
  }
  return g;
}

/** A wooden block with a number/emoji decal on its front face. */
export function makeNumberBlock(text: string, color: string, size = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(roundedBox(size, size, size, size * 0.15), mat(color, { rough: 0.5 })));
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(size * 0.85, size * 0.85),
    new THREE.MeshStandardMaterial({ map: textTexture(text, { fg: '#ffffff' }), transparent: true, roughness: 0.6 }),
  );
  face.position.z = size / 2 + 0.01;
  g.add(face);
  return g;
}

export function makeSign(text: string, opts: { bg?: string; fg?: string; w?: number; h?: number } = {}): THREE.Group {
  const g = new THREE.Group();
  const w = opts.w ?? 2.2;
  const h = opts.h ?? 1.1;
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.4, 8), mat(PALETTE.woodDark), 0, 0.7, 0));
  g.add(mesh(roundedBox(w, h, 0.14, 0.1), mat(PALETTE.wood, { rough: 0.8 }), 0, 1.4 + h / 2, 0));
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 0.92, h * 0.86),
    new THREE.MeshStandardMaterial({
      map: textTexture(text, { bg: opts.bg ?? '#fff7e6', fg: opts.fg ?? '#5a3a1a', w: Math.round(256 * (w / h)), h: 256, radius: 30, size: 150 }),
      roughness: 0.8,
    }),
  );
  face.position.set(0, 1.4 + h / 2, 0.075);
  g.add(face);
  return g;
}
