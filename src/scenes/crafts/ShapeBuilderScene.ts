import * as THREE from 'three';
import { ActivityScene, shuffle } from '../ActivityScene';
import { mat, uniqueMat, PALETTE } from '../../core/materials';
import { roundedBox, shapeGeometry, makeTable, type ShapeKind } from '../../models/props';
import { mesh, shadowy } from '../../models/world';
import { sound } from '../../core/audio';
import { FX } from '../../core/fx';
import { tween, to, wait, Ease } from '../../core/tween';

// Crafts 2 — "Shape Builder": recognise circles, squares, triangles and
// rectangles, and combine them into pictures (house, rocket, car).

interface Piece {
  kind: ShapeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  color: number;
  z?: number;
  role: string;
}

interface Picture {
  name: string;
  intro: string;
  done: string;
  pieces: Piece[];
  celebrate: 'bounce' | 'launch' | 'drive';
}

const PICTURES: Picture[] = [
  {
    name: 'house', intro: "Let's build a house!", done: 'We built a cozy house!', celebrate: 'bounce',
    pieces: [
      { kind: 'square', x: 0, y: -0.75, w: 2.4, h: 2.4, color: PALETTE.yellow, role: 'walls' },
      { kind: 'triangle', x: 0, y: 1.15, w: 3.2, h: 1.4, color: PALETTE.red, role: 'roof' },
      { kind: 'rectangle', x: 0.5, y: -1.35, w: 0.7, h: 1.2, color: PALETTE.woodDark, z: 0.2, role: 'door' },
      { kind: 'circle', x: -0.55, y: -0.45, w: 0.7, h: 0.7, color: 0x7fd8ff, z: 0.2, role: 'window' },
    ],
  },
  {
    name: 'rocket', intro: 'Now, a rocket ship!', done: 'Our rocket is ready for space! 3, 2, 1, blast off!', celebrate: 'launch',
    pieces: [
      { kind: 'rectangle', x: 0, y: -0.35, w: 1.3, h: 2.5, color: PALETTE.white, role: 'body' },
      { kind: 'triangle', x: 0, y: 1.5, w: 1.3, h: 1.2, color: PALETTE.red, role: 'nose' },
      { kind: 'circle', x: 0, y: 0.2, w: 0.7, h: 0.7, color: 0x7fd8ff, z: 0.2, role: 'window' },
      { kind: 'triangle', x: -0.95, y: -1.2, w: 0.7, h: 0.9, color: PALETTE.purple, role: 'fin' },
      { kind: 'triangle', x: 0.95, y: -1.2, w: 0.7, h: 0.9, color: PALETTE.purple, role: 'other fin' },
    ],
  },
  {
    name: 'car', intro: "Let's build a car!", done: 'Vroom vroom! Our car can drive!', celebrate: 'drive',
    pieces: [
      { kind: 'rectangle', x: 0, y: -0.55, w: 3.6, h: 1.1, color: PALETTE.blue, role: 'body' },
      { kind: 'square', x: -0.2, y: 0.5, w: 1.2, h: 1.2, color: 0x7fd8ff, z: -0.1, role: 'window' },
      { kind: 'circle', x: -1.1, y: -1.2, w: 0.95, h: 0.95, color: 0x2b3245, z: 0.2, role: 'wheel' },
      { kind: 'circle', x: 1.1, y: -1.2, w: 0.95, h: 0.95, color: 0x2b3245, z: 0.2, role: 'other wheel' },
    ],
  },
];

const TRAY: { kind: ShapeKind; color: number }[] = [
  { kind: 'circle', color: PALETTE.orange },
  { kind: 'square', color: PALETTE.green },
  { kind: 'triangle', color: PALETTE.pink },
  { kind: 'rectangle', color: PALETTE.blue },
];

const TRAY_SIZE: Record<ShapeKind, [number, number]> = {
  circle: [0.95, 0.95],
  square: [0.9, 0.9],
  triangle: [1.05, 0.95],
  rectangle: [0.6, 1.1],
  star: [1, 1],
  heart: [1, 1],
};

export class ShapeBuilderScene extends ActivityScene {
  readonly id = 'crafts-shapes';
  private board = new THREE.Group();
  private picture = new THREE.Group();
  private tiles: { kind: ShapeKind; obj: THREE.Mesh; home: THREE.Vector3 }[] = [];
  private ghost?: THREE.Mesh;
  private ghostMat = uniqueMat(0xffd23f, { transparent: true, opacity: 0.6, emissive: 0xffb000, emissiveIntensity: 0.6 });
  private faintMat = uniqueMat(0x9aa8c7, { transparent: true, opacity: 0.22 });
  private busy = true;
  private wanted?: Piece;
  private resolvePiece?: () => void;

  setup(): void {
    this.buildStage(11, { clear: 7, trees: 5, grass: 0x9edc7a });
    // easel with a big drawing board
    const easel = new THREE.Group();
    easel.position.set(0, 0, -1.6);
    const legMat = mat(PALETTE.wood, { rough: 0.8 });
    for (const x of [-2.6, 2.6]) {
      const leg = mesh(roundedBox(0.25, 6.6, 0.25, 0.08), legMat, x, 3.2, 0);
      leg.rotation.z = x > 0 ? 0.05 : -0.05;
      easel.add(leg);
    }
    const back = mesh(roundedBox(0.25, 6, 0.25, 0.08), legMat, 0, 3, -1.2);
    back.rotation.x = -0.25;
    easel.add(back);
    easel.add(mesh(roundedBox(6.4, 0.25, 0.6, 0.08), legMat, 0, 1.1, 0.2));
    easel.add(mesh(roundedBox(6.2, 4.8, 0.2, 0.15), mat(0xfffdf6, { rough: 0.9 }), 0, 3.6, 0.1));
    this.root.add(shadowy(easel));
    this.board.position.set(0, 3.6, -1.35);
    this.board.add(this.picture);
    this.root.add(this.board);

    // tray table with the shape tiles
    const table = makeTable(6.4, 2.2, 1.0, 0xf3c78f);
    table.position.set(0, 0, 3.0);
    this.root.add(shadowy(table));
    TRAY.forEach((t, i) => {
      const [w, h] = TRAY_SIZE[t.kind];
      const tile = mesh(shapeGeometry(t.kind, w, h, 0.25), mat(t.color, { rough: 0.35 }));
      const home = new THREE.Vector3(-2.3 + i * 1.53, 1.75, 3.0);
      tile.position.copy(home);
      tile.rotation.x = -0.35;
      this.root.add(tile);
      this.tiles.push({ kind: t.kind, obj: tile, home });
      this.tap(tile, () => void this.pickTile(t.kind));
    });
    this.onUpdate((_, t) => {
      this.ghostMat.opacity = 0.35 + Math.sin(t * 5) * 0.2;
      this.ghostMat.emissiveIntensity = 0.5 + Math.sin(t * 5) * 0.3;
      if (!this.busy) this.tiles.forEach((tile, i) => (tile.obj.position.y = tile.home.y + Math.sin(t * 3 + i) * 0.06));
    });

    this.pip.group.position.set(-4.8, 0, 1.4);
    this.pip.group.rotation.y = 0.6;
    this.root.add(this.pip.group);
    this.app.setCamera({ x: 0, y: 5.5, z: 13 }, { x: 0, y: 2.4, z: 0.5 });
  }

  async enter(): Promise<void> {
    await this.tell([
      'Welcome to the Shape Studio! Artists use shapes to make pictures.',
      'Look at the glowing space on the board. Find the shape that fits, and tap it!',
    ]);
    for (const pic of PICTURES) {
      await this.buildPicture(pic);
      if (!this.alive) return;
    }
    await this.finish([
      'Wow! You know your shapes: circles, squares, triangles and rectangles!',
      'Shapes are everywhere. Can you spot some shapes around you?',
    ]);
  }

  private async buildPicture(pic: Picture): Promise<void> {
    this.picture.clear();
    this.picture.position.set(0, 0, 0);
    this.picture.scale.setScalar(1);
    // faint outlines of every piece so the child sees the whole picture coming
    const outlines = pic.pieces.map((p) => {
      const o = new THREE.Mesh(shapeGeometry(p.kind, p.w, p.h, 0.04), this.faintMat);
      o.position.set(p.x, p.y, 0.15 + (p.z ?? 0));
      this.picture.add(o);
      return o;
    });
    await this.say(pic.intro);
    for (let i = 0; i < pic.pieces.length; i++) {
      const piece = pic.pieces[i];
      outlines[i].visible = false;
      this.ghost = new THREE.Mesh(shapeGeometry(piece.kind, piece.w, piece.h, 0.05), this.ghostMat);
      this.ghost.position.set(piece.x, piece.y, 0.2 + (piece.z ?? 0));
      this.picture.add(this.ghost);
      this.wanted = piece;
      // Alternate between naming the shape and pure visual matching.
      const line = i % 2 === 0
        ? `The ${piece.role} needs a ${piece.kind.toUpperCase()}. Can you find the ${piece.kind}?`
        : `Which shape fits the ${piece.role}? Look at the glowing space.`;
      await this.say(line);
      this.busy = false;
      await new Promise<void>((r) => (this.resolvePiece = r));
      if (!this.alive) return;
    }
    this.wanted = undefined;
    await this.celebratePicture(pic);
  }

  private async pickTile(kind: ShapeKind): Promise<void> {
    if (this.busy || !this.wanted) return;
    this.busy = true;
    const tile = this.tiles.find((t) => t.kind === kind)!;
    const want = this.wanted;
    if (kind !== want.kind) {
      void tween(0.5, (k) => (tile.obj.rotation.z = Math.sin(k * Math.PI * 4) * 0.3 * (1 - k)), { ease: Ease.linear });
      await this.wrong(`That's a ${kind}. We need a shape like the glowing one. Try again!`);
      this.busy = false;
      return;
    }
    // a new piece flies from the tile to its place on the board
    const piece = mesh(shapeGeometry(want.kind, want.w, want.h, 0.2), mat(want.color, { rough: 0.35 }));
    const startWorld = tile.obj.position.clone();
    const startLocal = this.picture.worldToLocal(startWorld.clone());
    const end = new THREE.Vector3(want.x, want.y, 0.2 + (want.z ?? 0));
    piece.position.copy(startLocal);
    piece.scale.setScalar(0.4);
    this.picture.add(piece);
    sound.play('whoosh');
    await tween(0.7, (k) => {
      piece.position.lerpVectors(startLocal, end, k);
      piece.position.z += Math.sin(k * Math.PI) * 1.5;
      piece.scale.setScalar(0.4 + 0.6 * k);
      piece.rotation.y = (1 - k) * Math.PI * 2;
    }, { ease: Ease.inOutCubic });
    piece.rotation.set(0, 0, 0);
    this.ghost?.removeFromParent();
    sound.play('build');
    FX.sparkle(this.root, this.picture.localToWorld(end.clone()), want.color);
    await this.correct(undefined, `Yes! A ${want.kind}!`);
    this.resolvePiece?.();
  }

  private async celebratePicture(pic: Picture): Promise<void> {
    sound.play('sparkle');
    FX.confetti(this.root, new THREE.Vector3(0, 5, -1));
    const p = this.picture;
    if (pic.celebrate === 'bounce') {
      await tween(0.8, (k) => p.scale.setScalar(1 + Math.sin(k * Math.PI * 2) * 0.08), { ease: Ease.linear });
    } else if (pic.celebrate === 'launch') {
      sound.play('launch');
      await to(p.position, { y: 0.3 }, 0.3);
      await to(p.position, { y: 7 }, 1.2, { ease: Ease.inQuad });
      p.position.y = -6;
      await to(p.position, { y: 0 }, 1, { ease: Ease.outBack });
    } else {
      sound.play('whoosh');
      await to(p.position, { x: 8 }, 0.9, { ease: Ease.inQuad });
      p.position.x = -8;
      await to(p.position, { x: 0 }, 0.9, { ease: Ease.outBack });
    }
    void this.pip.celebrate();
    await this.say(pic.done);
    await wait(0.3);
    // shuffle the tray a bit so position isn't a clue
    const order = shuffle(this.tiles.map((t) => t.home.x));
    this.tiles.forEach((t, i) => {
      t.home.x = order[i];
      void to(t.obj.position, { x: order[i] }, 0.5, { ease: Ease.inOutCubic });
    });
    await to(p.scale, { x: 0.01, y: 0.01, z: 0.01 }, 0.4, { ease: Ease.inQuad });
  }
}
