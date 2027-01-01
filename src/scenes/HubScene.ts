import * as THREE from 'three';
import { BaseScene } from '../core/Scene';
import { Pip } from '../models/pip';
import { makeIsland, makeGrass, makeTree, makeFlower, makeBush, makeRock, scatter, shadowy, mesh } from '../models/world';
import { makeRocket, makeCrystal, makeBird, type Rocket, type Bird } from '../models/props';
import { makeWorkshop, makeStudio, makeGarden, makeLab, type Landmark } from '../models/landmarks';
import { mat, PALETTE } from '../core/materials';
import { ZONES, zoneComplete, zoneStars, type ZoneDef, type ZoneId } from '../content';
import { progress } from '../core/progress';
import { ui } from '../core/ui';
import { sound } from '../core/audio';
import { FX } from '../core/fx';
import { tween, to, wait, Ease } from '../core/tween';
import type { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';

// Wonder Island: the story hub. Pip's rocket needs four power crystals,
// one from each STEM zone. Completing a zone's activities earns its crystal.

const ZONE_POS: Record<ZoneId, THREE.Vector3> = {
  robotics: new THREE.Vector3(-8.5, 0, -4.5),
  crafts: new THREE.Vector3(8.5, 0, -4.5),
  math: new THREE.Vector3(-8.5, 0, 5.5),
  science: new THREE.Vector3(8.5, 0, 5.5),
};
const ROCKET_POS = new THREE.Vector3(0, 0, -1.5);
const HOME_CAM = { pos: new THREE.Vector3(0, 16, 25), look: new THREE.Vector3(0, 0.8, 0.5) };

export class HubScene extends BaseScene {
  private pip = new Pip(1);
  private rocket!: Rocket;
  private landmarks: Landmark[] = [];
  private labels = new Map<ZoneId, CSS2DObject>();
  private sockets = new Map<ZoneId, { pos: THREE.Vector3; crystal?: THREE.Group }>();
  private birds: Bird[] = [];
  private busy = true;

  setup(): void {
    ui.showHud(true);
    ui.showHome(false);
    ui.setStars(progress.total());

    const island = makeIsland(16, 12);
    this.root.add(island);
    this.root.add(makeGrass(500, 15.5, 3.5));
    const avoid = [
      ...Object.values(ZONE_POS).map((p) => ({ x: p.x, z: p.z, r: 4.2 })),
      { x: 0, z: -1.5, r: 4.5 },
      { x: 0, z: 6, r: 3 },
      { x: 0, z: 16, r: 9 },
    ];
    scatter(this.root, 9, 12.5, 15, (i) => makeTree(i % 4 === 3 ? 'pine' : i % 5 === 0 ? 'candy' : 'round', 0.9 + Math.random() * 0.5), avoid);
    scatter(this.root, 8, 6, 15, () => makeBush(0.8 + Math.random() * 0.5), avoid);
    const flowerColors = [PALETTE.pink, PALETTE.yellow, 0xffffff, PALETTE.purple, PALETTE.red];
    scatter(this.root, 40, 3.5, 15.3, (i) => makeFlower(flowerColors[i % 5], 1 + Math.random() * 0.6), avoid);
    scatter(this.root, 6, 10, 15, () => makeRock(0.3 + Math.random() * 0.4), avoid);

    // stepping-stone paths from the rocket to each zone
    const stoneMat = mat(0xf2e6cf, { rough: 0.9 });
    const stoneGeo = new THREE.CylinderGeometry(0.45, 0.5, 0.12, 12);
    for (const p of Object.values(ZONE_POS)) {
      const steps = 8;
      for (let i = 1; i < steps; i++) {
        const k = i / steps;
        const s = new THREE.Mesh(stoneGeo, stoneMat);
        s.position.set(p.x * k + (Math.random() - 0.5) * 0.3, 0.04, ROCKET_POS.z + (p.z - ROCKET_POS.z) * k + (Math.random() - 0.5) * 0.3);
        s.receiveShadow = true;
        this.root.add(s);
      }
    }

    // launch pad, rocket and crystal sockets
    this.root.add(mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.3, 40), mat(0xd5dbe6, { metal: 0.3, rough: 0.4 }), ROCKET_POS.x, 0.15, ROCKET_POS.z));
    const padRing = mesh(new THREE.TorusGeometry(3.4, 0.08, 8, 64), mat(PALETTE.yellow, { emissive: PALETTE.yellow, emissiveIntensity: 0.6 }), ROCKET_POS.x, 0.3, ROCKET_POS.z);
    padRing.rotation.x = Math.PI / 2;
    this.root.add(padRing);
    this.rocket = makeRocket(1.05);
    this.rocket.group.position.copy(ROCKET_POS).setY(0.3);
    this.root.add(this.rocket.group);
    const order: ZoneId[] = ['robotics', 'crafts', 'science', 'math'];
    order.forEach((id, i) => {
      const a = Math.PI * 0.75 - (i * Math.PI) / 2;
      const pos = new THREE.Vector3(ROCKET_POS.x + Math.cos(a) * 2.75, 0.3, ROCKET_POS.z + Math.sin(a) * 2.75);
      const zone = ZONES.find((z) => z.id === id)!;
      const ped = mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.7, 16), mat(PALETTE.white, { rough: 0.4 }), pos.x, 0.65, pos.z);
      const cup = mesh(new THREE.TorusGeometry(0.3, 0.07, 8, 20), mat(zone.crystal, { emissive: zone.crystal, emissiveIntensity: 0.5 }), pos.x, 1.02, pos.z);
      cup.rotation.x = Math.PI / 2;
      this.root.add(ped, cup);
      const socket: { pos: THREE.Vector3; crystal?: THREE.Group } = { pos: new THREE.Vector3(pos.x, 1.6, pos.z) };
      if (progress.data.crystalsPlaced.includes(id)) socket.crystal = this.addCrystal(zone, socket.pos);
      this.sockets.set(id, socket);
    });

    // zone landmarks with floating name signs
    const makers: Record<ZoneId, () => Landmark> = { robotics: makeWorkshop, crafts: makeStudio, math: makeGarden, science: makeLab };
    for (const zone of ZONES) {
      const lm = makers[zone.id]();
      const p = ZONE_POS[zone.id];
      lm.group.position.copy(p);
      lm.group.rotation.y = Math.atan2(-p.x, 26 - p.z) * 0.8;
      this.root.add(lm.group);
      this.landmarks.push(lm);
      this.tap(lm.group, () => void this.openZone(zone));
      const label = this.label(this.labelHtml(zone), 'label3d zone-label', () => void this.openZone(zone));
      label.element.style.setProperty('--zc', zone.color);
      label.position.set(p.x, 5.6, p.z);
      this.root.add(label);
      this.labels.set(zone.id, label);
    }

    // birds circling overhead
    for (let i = 0; i < 3; i++) {
      const b = makeBird([PALETTE.blue, PALETTE.pink, PALETTE.yellow][i], 0.9);
      this.birds.push(b);
      this.root.add(b.group);
    }

    this.pip.group.position.set(0, 0, 3.6);
    this.root.add(this.pip.group);
    shadowy(this.root, true, true);

    this.onUpdate((dt, t) => {
      this.pip.update(dt);
      this.landmarks.forEach((l) => l.animate(dt, t));
      for (const s of this.sockets.values()) {
        if (s.crystal) {
          s.crystal.rotation.y += dt * 1.2;
          s.crystal.position.y = s.pos.y + Math.sin(t * 2 + s.pos.x) * 0.12;
        }
      }
      this.birds.forEach((b, i) => {
        const a = t * 0.35 + (i * Math.PI * 2) / 3;
        const r = 11 + i * 1.5;
        b.group.position.set(Math.cos(a) * r, 9 + Math.sin(t + i) * 0.8, Math.sin(a) * r - 2);
        b.group.rotation.y = -a;
        const flap = Math.sin(t * 12 + i) * 0.6;
        b.wings[0].rotation.z = flap;
        b.wings[1].rotation.z = -flap;
      });
    });
    this.app.setCamera(HOME_CAM.pos, HOME_CAM.look);
    this.app.sway = 0.6;
  }

  private labelHtml(zone: ZoneDef): string {
    const stars = zoneStars(zone);
    const max = zone.activities.length * 3;
    const done = zoneComplete(zone) ? '<span class="gem">💎</span>' : '';
    return `<span class="zl-icon">${zone.icon}</span><span class="zl-text"><b>${zone.name}</b><small>⭐ ${stars} / ${max}</small></span>${done}`;
  }

  private addCrystal(zone: ZoneDef, at: THREE.Vector3): THREE.Group {
    const c = makeCrystal(zone.crystal, 0.75);
    c.position.copy(at);
    this.root.add(c);
    return c;
  }

  async enter(): Promise<void> {
    if (!progress.data.introSeen) {
      await this.intro();
    } else {
      const fresh = ZONES.filter((z) => zoneComplete(z) && !progress.data.crystalsPlaced.includes(z.id));
      for (const zone of fresh) await this.awardCrystal(zone);
      if (progress.data.crystalsPlaced.length === ZONES.length && !progress.data.finaleSeen) {
        await this.finale();
      } else {
        const left = ZONES.length - progress.data.crystalsPlaced.length;
        void ui.say(
          left === ZONES.length
            ? 'Where shall we go? Tap a place on the island!'
            : left > 0
              ? `${left} more ${left === 1 ? 'crystal' : 'crystals'} to find! Where shall we go next?`
              : 'Welcome back, STEM star! Tap a place to play again!',
        );
      }
    }
    this.busy = false;
  }

  // ---------------------------------------------------------------- story beats

  private async intro(): Promise<void> {
    this.busy = true;
    const r = this.rocket.group;
    this.pip.group.visible = false;
    r.position.set(ROCKET_POS.x - 6, 26, ROCKET_POS.z);
    r.rotation.z = -0.5;
    this.rocket.flame.visible = true;
    sound.play('launch');
    const trail = setInterval(() => {
      if (!this.alive) return clearInterval(trail);
      FX.smoke(this.root, r.position.clone().add(new THREE.Vector3(0, 0.2, 0)), 3);
    }, 90);
    await Promise.all([
      to(r.position, { x: ROCKET_POS.x, y: 0.3 }, 2.4, { ease: Ease.inQuad }),
      to(r.rotation, { z: 0 }, 2.4, { ease: Ease.outCubic }),
    ]);
    clearInterval(trail);
    this.rocket.flame.visible = false;
    sound.play('bump');
    FX.smoke(this.root, ROCKET_POS.clone().setY(0.5), 26);
    await tween(0.8, (k) => (r.rotation.z = Math.sin(k * Math.PI * 5) * 0.12 * (1 - k)), { ease: Ease.linear });
    // Pip pops out
    this.pip.group.visible = true;
    this.pip.group.position.copy(ROCKET_POS).setY(2);
    this.pip.group.scale.setScalar(0.01);
    sound.play('pop');
    await Promise.all([
      to(this.pip.group.scale, { x: 1, y: 1, z: 1 }, 0.5, { ease: Ease.outBack }),
      to(this.pip.group.position, { y: 0, z: 3.6 }, 0.7, { ease: Ease.outBounce }),
    ]);
    this.pip.wave(2.5);
    await ui.story([
      'Whoa! What a bumpy landing!',
      'Hi there! I am Pip, a little robot explorer from the stars!',
      'My rocket ran out of power and crashed here on Wonder Island.',
      'To fly home I need four magic power crystals. They are hidden in four special places on this island!',
      'Each place has fun challenges. Finish them to win a crystal.',
      'Will you help me? Tap a place on the island to start!',
    ]);
    progress.data.introSeen = true;
    progress.save();
    ui.hideDialog();
  }

  private async awardCrystal(zone: ZoneDef): Promise<void> {
    const p = ZONE_POS[zone.id];
    await this.app.setCamera(new THREE.Vector3(p.x * 0.7, 10, p.z + 15), new THREE.Vector3(p.x * 0.6, 3.5, p.z * 0.5), 1.2);
    const socket = this.sockets.get(zone.id)!;
    const crystal = makeCrystal(zone.crystal, 0.75);
    const label = this.labels.get(zone.id)!;
    label.visible = false;
    crystal.position.set(p.x, 5.2, p.z + 1.5);
    crystal.scale.setScalar(0.01);
    this.root.add(crystal);
    sound.play('sparkle');
    await to(crystal.scale, { x: 1, y: 1, z: 1 }, 0.6, { ease: Ease.outBack });
    FX.sparkle(this.root, crystal.position.clone(), zone.crystal);
    void this.pip.celebrate();
    await ui.say(`You found the ${zone.name} crystal!`);
    const start = crystal.position.clone();
    sound.play('whoosh');
    await tween(1.4, (k) => {
      crystal.position.lerpVectors(start, socket.pos, k);
      crystal.position.y += Math.sin(k * Math.PI) * 3;
      crystal.rotation.y = k * Math.PI * 4;
    }, { ease: Ease.inOutCubic });
    socket.crystal = crystal;
    sound.play('ding');
    FX.sparkle(this.root, socket.pos.clone(), zone.crystal);
    progress.data.crystalsPlaced.push(zone.id);
    progress.save();
    label.element.innerHTML = this.labelHtml(zone);
    label.visible = true;
    await this.app.setCamera(HOME_CAM.pos, HOME_CAM.look, 1.2);
  }

  private async finale(): Promise<void> {
    await ui.say('All four crystals! My rocket has power again!', { tap: true });
    const r = this.rocket.group;
    await this.pip.moveTo(ROCKET_POS.x, ROCKET_POS.z + 1.2, 4);
    await to(this.pip.group.scale, { x: 0.01, y: 0.01, z: 0.01 }, 0.3);
    this.pip.group.visible = false;
    // crystals beam into the rocket
    for (const s of this.sockets.values()) {
      if (!s.crystal) continue;
      const c = s.crystal;
      const from = c.position.clone();
      void tween(0.8, (k) => {
        c.position.lerpVectors(from, ROCKET_POS.clone().setY(2.5), k);
        c.scale.setScalar(0.75 * (1 - k * 0.7));
      }, { ease: Ease.inQuad });
    }
    await wait(0.9);
    sound.play('launch');
    this.rocket.flame.visible = true;
    const smoke = setInterval(() => {
      if (!this.alive) return clearInterval(smoke);
      FX.smoke(this.root, r.position.clone().setY(r.position.y + 0.1), 4);
    }, 80);
    void this.app.setCamera(new THREE.Vector3(0, 12, 22), new THREE.Vector3(0, 9, -1.5), 3);
    await to(r.position, { y: 16 }, 3, { ease: Ease.inQuad });
    clearInterval(smoke);
    FX.confetti(this.root, new THREE.Vector3(0, 14, -1));
    sound.play('win');
    await ui.say('Wheee! Thank you, my friend! You are a true STEM star!', { tap: true });
    // ...and Pip decides to come back and stay
    await to(r.position, { y: 0.3 }, 2.5, { ease: Ease.outCubic });
    this.rocket.flame.visible = false;
    for (const s of this.sockets.values()) {
      if (!s.crystal) continue;
      s.crystal.position.copy(s.pos);
      s.crystal.scale.setScalar(0.75);
    }
    this.pip.group.visible = true;
    this.pip.group.position.set(0, 0, 3.6);
    await to(this.pip.group.scale, { x: 1, y: 1, z: 1 }, 0.5, { ease: Ease.outBack });
    await this.app.setCamera(HOME_CAM.pos, HOME_CAM.look, 1.5);
    this.pip.wave(2);
    await ui.say('Wonder Island is so much fun, I want to stay and play more with you! Try to earn all the stars!', { tap: true });
    progress.data.finaleSeen = true;
    progress.save();
    ui.hideDialog();
  }

  // ---------------------------------------------------------------- zone menu

  private async openZone(zone: ZoneDef): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    sound.play('click');
    const p = ZONE_POS[zone.id];
    const dir = new THREE.Vector3(-p.x, 0, -p.z + ROCKET_POS.z).normalize();
    const stand = p.clone().add(dir.multiplyScalar(3.4));
    void this.app.setCamera(new THREE.Vector3(p.x * 0.75, 7.5, p.z + 12), new THREE.Vector3(p.x * 0.85, 2, p.z), 1.1);
    await this.pip.moveTo(stand.x, stand.z, 6);
    await this.pip.faceFront();
    void ui.say(zone.arrive);
    const choice = await ui.zoneMenu(
      zone,
      zone.activities.map((a) => ({ title: a.title, icon: a.icon, skill: a.skill, stars: progress.stars(a.id) })),
    );
    if (!this.alive) return;
    if (choice !== null) {
      void this.app.go(zone.activities[choice].make(this.app));
      return;
    }
    ui.hideDialog();
    void this.app.setCamera(HOME_CAM.pos, HOME_CAM.look, 1);
    await this.pip.moveTo(0, 3.6, 6);
    await this.pip.faceFront();
    this.busy = false;
  }
}
