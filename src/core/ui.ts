import { sound } from './audio';

// HTML overlay: HUD, dialogue bubble, big choice buttons, modals.
// Everything is designed for small hands: huge targets, voice for every text.

export type Speaker = 'pip' | 'benny' | 'luma' | 'professor';

const PIP_SVG = `
<svg viewBox="0 0 100 100" aria-hidden="true">
  <line x1="50" y1="14" x2="50" y2="4" stroke="#1b2440" stroke-width="4" stroke-linecap="round"/>
  <circle cx="50" cy="6" r="6" fill="#ffd23f"/>
  <rect x="10" y="14" width="80" height="62" rx="22" fill="#f6f8fc" stroke="#2ec4b6" stroke-width="5"/>
  <rect x="20" y="24" width="60" height="40" rx="14" fill="#1b2440"/>
  <rect x="33" y="33" width="9" height="15" rx="4.5" fill="#5ff6ff"/>
  <rect x="58" y="33" width="9" height="15" rx="4.5" fill="#5ff6ff"/>
  <path d="M40 54 Q50 62 60 54" stroke="#5ff6ff" stroke-width="4" fill="none" stroke-linecap="round"/>
  <circle cx="27" cy="54" r="4" fill="#ff85c0" opacity=".8"/>
  <circle cx="73" cy="54" r="4" fill="#ff85c0" opacity=".8"/>
  <rect x="2" y="36" width="8" height="18" rx="4" fill="#2ec4b6"/>
  <rect x="90" y="36" width="8" height="18" rx="4" fill="#2ec4b6"/>
</svg>`;

const AVATARS: Record<Speaker, string> = {
  pip: PIP_SVG,
  benny: '<span class="emoji-avatar">🐻</span>',
  luma: '<span class="emoji-avatar">🦋</span>',
  professor: '<span class="emoji-avatar">🦉</span>',
};

export interface ChoiceItem<T> {
  label: string;
  value: T;
  color?: string;
  disabled?: boolean;
  wide?: boolean;
}

export interface ZoneCard {
  title: string;
  icon: string;
  skill: string;
  stars: number;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (html) e.innerHTML = html;
  return e;
}

class UI {
  private root!: HTMLElement;
  private hud!: HTMLElement;
  private homeBtn!: HTMLButtonElement;
  private starCount!: HTMLElement;
  private dialog!: HTMLElement;
  private avatar!: HTMLElement;
  private text!: HTMLElement;
  private nextBtn!: HTMLButtonElement;
  private choiceBox!: HTMLElement;
  private panelBox!: HTMLElement;
  private modal!: HTMLElement;
  private fader!: HTMLElement;
  private pending?: () => void;
  private lastLine = '';
  private homeHandler: () => void = () => {};
  private resetHandler: () => void = () => {};

  init(root: HTMLElement): void {
    this.root = root;

    // ----- HUD -----
    this.hud = el('div', 'hud');
    this.homeBtn = el('button', 'hud-btn home-btn', '🏝️') as HTMLButtonElement;
    this.homeBtn.title = 'Back to the island';
    this.homeBtn.addEventListener('click', () => {
      sound.play('click');
      this.homeHandler();
    });
    const right = el('div', 'hud-right');
    const stars = el('div', 'star-count', '<span class="star-icon">⭐</span><span class="n">0</span>');
    this.starCount = stars.querySelector('.n')!;
    const voiceBtn = this.toggleButton('🗣️', '🤐', 'voice', 'Narrator voice');
    const musicBtn = this.toggleButton('🎵', '🔇', 'music', 'Music');
    const gear = el('button', 'hud-btn', '⚙️') as HTMLButtonElement;
    gear.title = 'Grown-ups';
    gear.addEventListener('click', () => this.settings());
    right.append(stars, voiceBtn, musicBtn, gear);
    this.hud.append(this.homeBtn, right);

    // ----- Dialogue -----
    this.dialog = el('div', 'dialog hidden');
    this.avatar = el('div', 'avatar', PIP_SVG);
    const bubble = el('div', 'bubble');
    this.text = el('p', 'bubble-text');
    const replay = el('button', 'bubble-btn replay', '🔊') as HTMLButtonElement;
    replay.title = 'Hear it again';
    replay.addEventListener('click', (e) => {
      e.stopPropagation();
      void sound.speak(this.lastLine);
    });
    this.nextBtn = el('button', 'bubble-btn next hidden', '▶') as HTMLButtonElement;
    this.nextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.advance();
    });
    bubble.addEventListener('click', () => {
      if (!this.nextBtn.classList.contains('hidden')) this.advance();
    });
    bubble.append(this.text, replay, this.nextBtn);
    this.dialog.append(this.avatar, bubble);

    this.panelBox = el('div', 'panel hidden');
    this.choiceBox = el('div', 'choices');
    this.modal = el('div', 'modal hidden');
    this.fader = el('div', 'fader on');

    const stack = el('div', 'bottom-stack');
    stack.append(this.dialog, this.panelBox, this.choiceBox);
    root.append(this.hud, stack, this.modal, this.fader);
  }

  private toggleButton(on: string, off: string, kind: 'voice' | 'music', title: string): HTMLButtonElement {
    const b = el('button', 'hud-btn', sound.settings[kind] ? on : off) as HTMLButtonElement;
    b.title = title;
    b.addEventListener('click', () => {
      sound.unlock();
      const now = sound.toggle(kind);
      b.innerHTML = now ? on : off;
      b.classList.toggle('off', !now);
    });
    b.classList.toggle('off', !sound.settings[kind]);
    return b;
  }

  onHome(fn: () => void): void {
    this.homeHandler = fn;
  }

  onReset(fn: () => void): void {
    this.resetHandler = fn;
  }

  showHud(visible: boolean): void {
    this.hud.classList.toggle('hidden', !visible);
  }

  showHome(visible: boolean): void {
    this.homeBtn.classList.toggle('invisible', !visible);
  }

  setStars(n: number): void {
    this.starCount.textContent = String(n);
    this.starCount.parentElement!.classList.remove('bump');
    void this.starCount.parentElement!.offsetWidth;
    this.starCount.parentElement!.classList.add('bump');
  }

  // ---------- dialogue ----------

  /**
   * Shows a line in the speech bubble and reads it aloud.
   * tap=false resolves when speech ends; tap=true waits for the child to tap ▶.
   */
  say(line: string, opts: { tap?: boolean; speaker?: Speaker } = {}): Promise<void> {
    this.pending?.();
    this.pending = undefined;
    this.lastLine = line;
    this.avatar.innerHTML = AVATARS[opts.speaker ?? 'pip'];
    this.text.textContent = line;
    this.dialog.classList.remove('hidden');
    this.dialog.classList.remove('pop');
    void this.dialog.offsetWidth;
    this.dialog.classList.add('pop');
    this.avatar.classList.add('talking');
    const speech = sound.speak(line).then(() => this.avatar.classList.remove('talking'));
    if (!opts.tap) {
      this.nextBtn.classList.add('hidden');
      return new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve();
        };
        this.pending = finish;
        void speech.then(() => setTimeout(finish, 200));
      });
    }
    this.nextBtn.classList.remove('hidden');
    this.nextBtn.classList.remove('ready');
    void speech.then(() => this.nextBtn.classList.add('ready'));
    return new Promise((resolve) => {
      this.pending = resolve;
    });
  }

  private advance(): void {
    sound.play('click');
    sound.stopSpeaking();
    this.nextBtn.classList.add('hidden');
    const p = this.pending;
    this.pending = undefined;
    p?.();
  }

  /** Several lines in a row, each waiting for a tap. */
  async story(lines: string[], speaker: Speaker = 'pip'): Promise<void> {
    for (const line of lines) await this.say(line, { tap: true, speaker });
  }

  hideDialog(): void {
    this.pending = undefined;
    this.dialog.classList.add('hidden');
  }

  // ---------- choices ----------

  choices<T>(items: ChoiceItem<T>[], className = ''): Promise<T> {
    this.choiceBox.innerHTML = '';
    this.choiceBox.className = `choices show ${className}`;
    return new Promise((resolve) => {
      items.forEach((item, i) => {
        const b = el('button', `choice${item.wide ? ' wide' : ''}`, item.label) as HTMLButtonElement;
        b.style.animationDelay = `${i * 0.07}s`;
        if (item.color) b.style.setProperty('--c', item.color);
        if (item.disabled) {
          b.disabled = true;
          b.classList.add('used');
        }
        b.addEventListener('click', () => {
          sound.play('click');
          this.clearChoices();
          resolve(item.value);
        });
        this.choiceBox.appendChild(b);
      });
    });
  }

  clearChoices(): void {
    this.choiceBox.innerHTML = '';
    this.choiceBox.className = 'choices';
  }

  /** A free-form panel above the choices (e.g. the code queue). */
  setPanel(content: HTMLElement | null): void {
    this.panelBox.innerHTML = '';
    if (content) this.panelBox.appendChild(content);
    this.panelBox.classList.toggle('hidden', !content);
  }

  // ---------- modals ----------

  private openModal(card: HTMLElement): void {
    this.modal.innerHTML = '';
    this.modal.appendChild(card);
    this.modal.classList.remove('hidden');
  }

  closeModal(): void {
    this.modal.classList.add('hidden');
    this.modal.innerHTML = '';
  }

  celebrate(stars: number): Promise<'replay' | 'home'> {
    const titles = ['Good try!', 'Well done!', 'Great job!', 'Amazing!'];
    const card = el('div', 'card celebrate');
    card.innerHTML = `
      <div class="burst-bg"></div>
      <h2>${titles[stars]}</h2>
      <div class="stars">${[0, 1, 2].map((i) => `<span class="star ${i < stars ? 'on' : ''}" style="animation-delay:${0.3 + i * 0.35}s">⭐</span>`).join('')}</div>
      <div class="row"></div>`;
    const row = card.querySelector('.row')!;
    this.openModal(card);
    [0, 1, 2].forEach((i) => {
      if (i < stars) setTimeout(() => sound.play('sparkle'), 300 + i * 350);
    });
    void sound.speak(`${titles[stars]} You earned ${stars} ${stars === 1 ? 'star' : 'stars'}!`);
    return new Promise((resolve) => {
      const again = el('button', 'big-btn secondary', '🔁 Play again') as HTMLButtonElement;
      const home = el('button', 'big-btn', '🏝️ Back to island') as HTMLButtonElement;
      again.onclick = () => {
        sound.play('click');
        this.closeModal();
        resolve('replay');
      };
      home.onclick = () => {
        sound.play('click');
        this.closeModal();
        resolve('home');
      };
      row.append(again, home);
    });
  }

  zoneMenu(zone: { name: string; icon: string; color: string; blurb: string }, cards: ZoneCard[]): Promise<number | null> {
    const card = el('div', 'card zone-card');
    card.style.setProperty('--zc', zone.color);
    card.innerHTML = `
      <button class="close-btn" aria-label="Close">✖</button>
      <div class="zone-head"><span class="zone-icon">${zone.icon}</span><h2>${zone.name}</h2></div>
      <p class="zone-blurb">${zone.blurb}</p>
      <div class="activity-list"></div>`;
    const list = card.querySelector('.activity-list')!;
    this.openModal(card);
    return new Promise((resolve) => {
      card.querySelector<HTMLButtonElement>('.close-btn')!.onclick = () => {
        sound.play('click');
        this.closeModal();
        resolve(null);
      };
      cards.forEach((c, i) => {
        const b = el('button', 'activity');
        b.style.animationDelay = `${0.1 + i * 0.1}s`;
        b.innerHTML = `
          <span class="a-icon">${c.icon}</span>
          <span class="a-text"><b>${c.title}</b><small>${c.skill}</small></span>
          <span class="a-stars">${[0, 1, 2].map((s) => `<i class="${s < c.stars ? 'on' : ''}">★</i>`).join('')}</span>
          <span class="a-play">▶</span>`;
        b.onclick = () => {
          sound.play('click');
          this.closeModal();
          resolve(i);
        };
        list.appendChild(b);
      });
    });
  }

  private settings(): void {
    sound.play('click');
    const card = el('div', 'card settings-card');
    card.innerHTML = `
      <button class="close-btn" aria-label="Close">✖</button>
      <h2>For grown-ups</h2>
      <p>Wonder Island teaches early <b>robotics</b> (sequencing, robot parts), <b>crafts</b> (colour mixing, shapes),
      <b>maths</b> (counting, adding, taking away) and <b>science</b> (floating &amp; sinking, how plants grow).
      Every line is read aloud, so children who can't read yet can play on their own.</p>
      <label class="toggle"><input type="checkbox" data-k="sfx" ${sound.settings.sfx ? 'checked' : ''}/> Sound effects</label>
      <label class="toggle"><input type="checkbox" data-k="voice" ${sound.settings.voice ? 'checked' : ''}/> Narrator voice</label>
      <label class="toggle"><input type="checkbox" data-k="music" ${sound.settings.music ? 'checked' : ''}/> Music</label>
      <button class="big-btn danger">Reset progress</button>`;
    this.openModal(card);
    card.querySelector<HTMLButtonElement>('.close-btn')!.onclick = () => this.closeModal();
    card.querySelectorAll<HTMLInputElement>('input[data-k]').forEach((input) => {
      input.onchange = () => {
        sound.unlock();
        sound.toggle(input.dataset.k as 'sfx' | 'voice' | 'music');
      };
    });
    const reset = card.querySelector<HTMLButtonElement>('.danger')!;
    let armed = false;
    reset.onclick = () => {
      if (!armed) {
        armed = true;
        reset.textContent = 'Tap again to erase all stars';
        return;
      }
      this.closeModal();
      this.resetHandler();
    };
  }

  // ---------- transitions ----------

  fade(on: boolean): Promise<void> {
    this.fader.classList.toggle('on', on);
    return new Promise((r) => setTimeout(r, 450));
  }

  reset(): void {
    this.hideDialog();
    this.clearChoices();
    this.setPanel(null);
    this.closeModal();
  }

  get container(): HTMLElement {
    return this.root;
  }
}

export const ui = new UI();
