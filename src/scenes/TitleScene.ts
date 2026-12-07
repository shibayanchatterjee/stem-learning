import { BaseScene } from '../core/Scene';
import { Pip } from '../models/pip';
import { makeStage } from '../models/world';
import { makeRocket } from '../models/props';
import { ui } from '../core/ui';
import { sound } from '../core/audio';
import { progress } from '../core/progress';

/** Title screen: a tap here also unlocks audio (browser autoplay rules). */
export class TitleScene extends BaseScene {
  private pip = new Pip(1.4);
  private overlay?: HTMLElement;

  setup(): void {
    ui.showHud(false);
    this.root.add(makeStage(9, { clear: 4, trees: 6 }));
    const rocket = makeRocket(0.9);
    rocket.group.position.set(3.4, 0, -2.5);
    rocket.group.rotation.z = -0.08;
    this.root.add(rocket.group);
    this.pip.group.position.set(-1.6, 0, 1);
    this.pip.group.rotation.y = 0.35;
    this.root.add(this.pip.group);
    let waveIn = 1;
    this.onUpdate((dt) => {
      this.pip.update(dt);
      waveIn -= dt;
      if (waveIn < 0) {
        this.pip.wave(1.5);
        waveIn = 5;
      }
    });
    this.app.setCamera({ x: 0, y: 4.5, z: 12 }, { x: 0.5, y: 2.6, z: 0 });
    this.app.sway = 1;

    const returning = progress.data.introSeen;
    this.overlay = document.createElement('div');
    this.overlay.className = 'title-screen';
    this.overlay.innerHTML = `
      <div class="title-card">
        <h1><span class="t1">Wonder</span> <span class="t2">Island</span></h1>
        <p class="subtitle">STEM adventures with Pip the robot</p>
        <div class="subjects"><span>🤖 Robotics</span><span>🎨 Crafts</span><span>🍎 Maths</span><span>🔬 Science</span></div>
        <button class="play-btn">${returning ? '▶ Continue' : '▶ Play'}</button>
        <p class="ages">For ages 4–8 · Turn your sound on 🔊</p>
      </div>`;
    this.overlay.querySelector<HTMLButtonElement>('.play-btn')!.onclick = () => {
      sound.unlock();
      sound.play('pop');
      this.app.goHome();
    };
    ui.container.appendChild(this.overlay);
  }

  enter(): void {
    /* waits for the Play button */
  }

  exit(): void {
    this.overlay?.remove();
    super.exit();
  }
}
