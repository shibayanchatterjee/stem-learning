import * as THREE from 'three';

// Shared, cached "toy plastic" materials. Cached materials are never disposed
// (they are reused across scenes); only geometry is disposed on scene exit.

const cache = new Map<string, THREE.Material>();

export interface MatOpts {
  rough?: number;
  metal?: number;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  flat?: boolean;
  side?: THREE.Side;
}

export function mat(color: THREE.ColorRepresentation, opts: MatOpts = {}): THREE.MeshStandardMaterial {
  const key = JSON.stringify([new THREE.Color(color).getHex(), opts]);
  let m = cache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.rough ?? 0.5,
      metalness: opts.metal ?? 0,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 1,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
      flatShading: opts.flat ?? false,
      side: opts.side ?? THREE.FrontSide,
    });
    cache.set(key, m);
  }
  return m;
}

/** A glowing material (eyes, crystals, lights). */
export function glow(color: THREE.ColorRepresentation, intensity = 1.6): THREE.MeshStandardMaterial {
  return mat(color, { emissive: color, emissiveIntensity: intensity, rough: 0.3 });
}

/** A material you intend to animate (color changes etc.): never cached. */
export function uniqueMat(color: THREE.ColorRepresentation, opts: MatOpts = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.rough ?? 0.5,
    metalness: opts.metal ?? 0,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    flatShading: opts.flat ?? false,
    side: opts.side ?? THREE.FrontSide,
  });
}

export const PALETTE = {
  grass: 0x7ed957,
  grassDark: 0x5cbf3e,
  dirt: 0xb07a4f,
  dirtDark: 0x8a5a36,
  rock: 0x9aa3b5,
  wood: 0xc98b55,
  woodDark: 0x9c6438,
  white: 0xf6f8fc,
  teal: 0x2ec4b6,
  sky: 0x7cc8ff,
  red: 0xff5a5f,
  orange: 0xff9f1c,
  yellow: 0xffd23f,
  green: 0x3ddc84,
  blue: 0x3a86ff,
  purple: 0x9b5de5,
  pink: 0xff85c0,
  navy: 0x1b2440,
};

/** Draws text/emoji onto a canvas texture (number blocks, signs, ...). */
export function textTexture(
  text: string,
  opts: { bg?: string; fg?: string; size?: number; font?: string; w?: number; h?: number; radius?: number } = {},
): THREE.CanvasTexture {
  const w = opts.w ?? 256;
  const h = opts.h ?? 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  if (opts.bg) {
    g.fillStyle = opts.bg;
    const r = opts.radius ?? 0;
    g.beginPath();
    g.roundRect(0, 0, w, h, r);
    g.fill();
  }
  g.fillStyle = opts.fg ?? '#ffffff';
  g.font = `800 ${opts.size ?? Math.floor(h * 0.7)}px ${opts.font ?? '"Baloo 2", "Comic Sans MS", system-ui, sans-serif'}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + h * 0.04);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
