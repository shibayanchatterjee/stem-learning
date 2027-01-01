import * as THREE from 'three';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BaseScene } from './Scene';
import { clearTweens, to, tween, updateTweens, Ease } from './tween';
import { clearFx, updateFx } from './fx';
import { ui } from './ui';
import { progress } from './progress';
import { sound } from './audio';
import { makeCloud, makeSky, makeIsland, makeTree } from '../models/world';

export class App {
  readonly renderer: THREE.WebGLRenderer;
  readonly world = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 900);
  readonly sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  private labels = new CSS2DRenderer();
  private clock = new THREE.Clock();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private ambientClouds = new THREE.Group();
  private current?: BaseScene;
  private switching = false;
  private elapsed = 0;

  /** Camera pose before aspect correction; tween these to move the camera. */
  readonly camPos = new THREE.Vector3(0, 10, 20);
  readonly camLook = new THREE.Vector3(0, 0, 0);
  sway = 0.25;

  /** Factory for the hub scene, injected by main.ts to avoid import cycles. */
  home!: () => BaseScene;

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = 'gl';
    container.appendChild(this.renderer.domElement);

    this.labels.domElement.className = 'labels';
    container.appendChild(this.labels.domElement);

    this.buildEnvironment();
    this.bindInput();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  private buildEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.world.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.world.environmentIntensity = 0.45;
    this.world.fog = new THREE.Fog(0xcfe8ff, 70, 260);

    this.world.add(makeSky());

    const hemi = new THREE.HemisphereLight(0xd6ecff, 0x9fd27f, 1.25);
    this.world.add(hemi);

    this.sun.position.set(14, 26, 12);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -24;
    sc.right = 24;
    sc.top = 24;
    sc.bottom = -24;
    sc.near = 1;
    sc.far = 80;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    this.world.add(this.sun, this.sun.target);

    // Drifting clouds and far-away floating islands give depth to every scene.
    for (let i = 0; i < 16; i++) {
      const c = makeCloud(1.5 + Math.random() * 2.5);
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
      const r = 55 + Math.random() * 45;
      c.position.set(Math.cos(a) * r, -18 + Math.random() * 40, Math.sin(a) * r);
      this.ambientClouds.add(c);
    }
    for (let i = 0; i < 5; i++) {
      const isle = makeIsland(3 + Math.random() * 3, 4 + Math.random() * 3);
      const tree = makeTree(Math.random() > 0.5 ? 'round' : 'pine');
      tree.position.set(0.5, 0, 0.3);
      isle.add(tree);
      const a = (i / 5) * Math.PI * 2 + 0.5;
      const r = 70 + Math.random() * 30;
      isle.position.set(Math.cos(a) * r, -6 + Math.random() * 18, Math.sin(a) * r);
      isle.userData.bob = Math.random() * 6;
      this.ambientClouds.add(isle);
    }
    this.world.add(this.ambientClouds);
  }

  private bindInput(): void {
    const el = this.renderer.domElement;
    const setPointer = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };
    const findTap = (): { obj: THREE.Object3D; hit: THREE.Intersection } | null => {
      if (!this.current || this.switching) return null;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.current.tappables, true);
      for (const hit of hits) {
        let o: THREE.Object3D | null = hit.object;
        while (o) {
          if (o.userData.onTap) return { obj: o, hit };
          o = o.parent;
        }
      }
      return null;
    };
    el.addEventListener('pointerdown', (e) => {
      setPointer(e);
      const found = findTap();
      if (found) found.obj.userData.onTap(found.hit);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      setPointer(e);
      el.style.cursor = findTap() ? 'pointer' : 'default';
    });
  }

  private resize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.labels.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Moves the camera to a new pose (instantly when dur is 0). */
  setCamera(pos: THREE.Vector3Like, look: THREE.Vector3Like, dur = 0): Promise<void> {
    if (dur <= 0) {
      this.camPos.copy(pos);
      this.camLook.copy(look);
      return Promise.resolve();
    }
    return Promise.all([
      to(this.camPos, { x: pos.x, y: pos.y, z: pos.z }, dur, { ease: Ease.inOutCubic }),
      to(this.camLook, { x: look.x, y: look.y, z: look.z }, dur, { ease: Ease.inOutCubic }),
    ]).then(() => undefined);
  }

  private applyCamera(): void {
    // Portrait screens (tablets held upright) need the camera further back.
    const aspectScale = Math.max(1, 1.5 / this.camera.aspect);
    const offset = this.camPos.clone().sub(this.camLook).multiplyScalar(aspectScale);
    const t = this.elapsed;
    offset.x += Math.sin(t * 0.25) * this.sway * offset.length() * 0.04;
    offset.y += Math.sin(t * 0.33) * this.sway * 0.3;
    this.camera.position.copy(this.camLook).add(offset);
    this.camera.lookAt(this.camLook);
  }

  private frame(): void {
    const dt = Math.min(this.clock.getDelta(), 1 / 20);
    this.elapsed += dt;
    updateTweens(dt);
    updateFx(dt);
    this.ambientClouds.rotation.y += dt * 0.006;
    for (const c of this.ambientClouds.children) {
      if (c.userData.bob !== undefined) c.position.y += Math.sin(this.elapsed * 0.5 + c.userData.bob) * dt * 0.3;
    }
    this.current?.update(dt, this.elapsed);
    this.applyCamera();
    this.renderer.render(this.world, this.camera);
    this.labels.render(this.world, this.camera);
  }

  /** Fades to a new scene. */
  async go(next: BaseScene): Promise<void> {
    if (this.switching) return;
    this.switching = true;
    sound.stopSpeaking();
    await ui.fade(true);
    if (this.current) {
      this.current.exit();
      this.world.remove(this.current.root);
    }
    clearTweens();
    clearFx();
    ui.reset();
    this.sway = 0.25;
    this.current = next;
    next.setup();
    this.world.add(next.root);
    this.applyCamera();
    // Fade-in runs on CSS, so it is safe to start the scene's flow right away.
    void ui.fade(false);
    this.switching = false;
    void next.enter();
  }

  goHome(): void {
    void this.go(this.home());
  }

  /** Called by activities when they finish. */
  async complete(activityId: string, stars: number, replay: () => BaseScene): Promise<void> {
    progress.setStars(activityId, stars);
    ui.setStars(progress.total());
    sound.play('win');
    const choice = await ui.celebrate(stars);
    if (choice === 'replay') void this.go(replay());
    else this.goHome();
  }

  /** Small helper so scenes can run a frame-based animation. */
  animate(dur: number, fn: (k: number) => void, ease = Ease.linear): Promise<void> {
    return tween(dur, fn, { ease });
  }
}
