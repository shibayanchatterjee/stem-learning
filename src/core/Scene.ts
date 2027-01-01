import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { App } from './App';

export type TapHandler = (hit: THREE.Intersection) => void;

/**
 * A scene owns a root group added to the shared world (sky, lights and
 * clouds live in App). Lifecycle: constructor -> setup() (sync building)
 * -> enter() (async story flow) -> exit().
 */
export abstract class BaseScene {
  readonly root = new THREE.Group();
  readonly tappables: THREE.Object3D[] = [];
  alive = true;
  private updaters: ((dt: number, t: number) => void)[] = [];

  constructor(protected app: App) {}

  /** Build the 3D content. Called before the fade-in. */
  abstract setup(): void;

  /** Start the story / gameplay flow. Called after the fade-in. */
  abstract enter(): void | Promise<void>;

  update(dt: number, t: number): void {
    for (const u of this.updaters) u(dt, t);
  }

  /** Register a per-frame callback that lives as long as the scene. */
  onUpdate(fn: (dt: number, t: number) => void): void {
    this.updaters.push(fn);
  }

  exit(): void {
    this.alive = false;
    this.root.traverse((o) => {
      if (o instanceof CSS2DObject) o.element.remove();
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
  }

  /** Makes an object (and its children) respond to taps. */
  tap(obj: THREE.Object3D, fn: TapHandler): void {
    obj.userData.onTap = fn;
    if (!this.tappables.includes(obj)) this.tappables.push(obj);
  }

  untap(obj: THREE.Object3D): void {
    delete obj.userData.onTap;
    const i = this.tappables.indexOf(obj);
    if (i >= 0) this.tappables.splice(i, 1);
  }

  /** Floating HTML label attached to a 3D object. */
  label(html: string, className = 'label3d', onClick?: () => void): CSS2DObject {
    const el = document.createElement('div');
    el.className = className;
    el.innerHTML = html;
    if (onClick) {
      el.classList.add('clickable');
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        onClick();
      });
    }
    return new CSS2DObject(el);
  }
}
