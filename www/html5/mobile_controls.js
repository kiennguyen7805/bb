import {visualPosition} from './combat_state.js';

const MOVE_KEYS = ['KeyW', 'KeyS', 'KeyA', 'KeyD'];

export function isAndroidEnv() {
  const ua = globalThis.navigator?.userAgent || '';
  return ua.includes('BangBangAndroid') || /Android/i.test(ua);
}

export function isTouchPreferred() {
  if (isAndroidEnv()) return true;
  try {
    const saved = globalThis.localStorage?.getItem('bb-mobile-ui');
    if (saved === '1') return true;
    if (saved === '0') return false;
  } catch {}
  return Boolean(globalThis.matchMedia?.('(pointer: coarse)')?.matches || 'ontouchstart' in globalThis);
}

function loadTargetMode() {
  try {
    return globalThis.localStorage?.getItem('bb-mobile-target') === 'lowhp' ? 'lowhp' : 'nearest';
  } catch {
    return 'nearest';
  }
}

export class MobileControls {
  constructor(view) {
    this.view = view;
    this.enabled = isTouchPreferred();
    this.inBattle = false;
    this.targetMode = loadTargetMode(); // 'nearest' | 'lowhp'
    this.joyPointerId = null;
    this.firePointerId = null;
    this.fireManualAim = false;
    this.skillPointers = new Map();
    this.lastAngle = 0;

    this.root = document.createElement('div');
    this.root.className = 'mobile-touch-layer';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="mobile-joy-zone" aria-label="Cần điều khiển di chuyển">
        <div class="mobile-joy-knob"></div>
      </div>
      <div class="mobile-actions">
        <button class="mobile-btn mobile-btn-target" type="button" data-action="target">Mục tiêu<small></small></button>
        <button class="mobile-btn mobile-btn-auto" type="button" data-action="auto">Auto<small>Tắt</small></button>
        <button class="mobile-btn mobile-btn-s1" type="button" data-slot="10">
          <img class="mobile-skill-img" alt="">
          <span class="mobile-skill-key">R</span>
          <span class="mobile-skill-cd"></span>
          <span class="mobile-aim-arrow"></span>
        </button>
        <button class="mobile-btn mobile-btn-s2" type="button" data-slot="1">
          <img class="mobile-skill-img" alt="">
          <span class="mobile-skill-key">E</span>
          <span class="mobile-skill-cd"></span>
          <span class="mobile-aim-arrow"></span>
        </button>
        <button class="mobile-btn mobile-btn-s3" type="button" data-slot="2">
          <img class="mobile-skill-img" alt="">
          <span class="mobile-skill-key">Space</span>
          <span class="mobile-skill-cd"></span>
          <span class="mobile-aim-arrow"></span>
        </button>
        <button class="mobile-btn mobile-btn-fire" type="button" data-action="fire">ĐÁNH</button>
      </div>
    `;

    document.body.appendChild(this.root);

    this.joyZone = this.root.querySelector('.mobile-joy-zone');
    this.joyKnob = this.root.querySelector('.mobile-joy-knob');
    this.fireBtn = this.root.querySelector('.mobile-btn-fire');
    this.autoBtn = this.root.querySelector('.mobile-btn-auto');
    this.targetBtn = this.root.querySelector('.mobile-btn-target');
    this.skillBtns = new Map(
      [...this.root.querySelectorAll('[data-slot]')].map(btn => [Number(btn.dataset.slot), btn])
    );

    this.refreshTargetLabel();
    this.setupToggleButton();
    this.bindEvents();
  }

  isAndroidMobile() {
    return isAndroidEnv() || (this.enabled && Boolean(globalThis.matchMedia?.('(pointer: coarse)')?.matches));
  }

  refreshTargetLabel() {
    const small = this.targetBtn?.querySelector('small');
    if (small) small.textContent = this.targetMode === 'lowhp' ? 'Máu % ít' : 'Gần nhất';
  }

  setupToggleButton() {
    const options = document.querySelector('.battle-options');
    if (!options) return;
    const btn = document.createElement('button');
    btn.id = 'battle-mobile-toggle';
    btn.type = 'button';
    btn.textContent = this.enabled ? 'Cảm ứng: Bật' : 'Cảm ứng: Tắt';
    btn.onclick = () => {
      this.enabled = !this.enabled;
      try { globalThis.localStorage?.setItem('bb-mobile-ui', this.enabled ? '1' : '0'); } catch {}
      this.root.hidden = !(this.enabled && this.inBattle);
      btn.textContent = this.enabled ? 'Cảm ứng: Bật' : 'Cảm ứng: Tắt';
      if (!this.enabled) this.resetTouch();
    };
    options.appendChild(btn);
  }

  bindEvents() {
    // Left Movement Joystick
    this.joyZone.addEventListener('pointerdown', e => {
      if (!this.enabled || this.joyPointerId !== null) return;
      e.preventDefault();
      e.stopPropagation();
      this.joyPointerId = e.pointerId;
      this.joyZone.setPointerCapture?.(e.pointerId);
      this.view.input.activate(performance.now());
      this.updateJoystick(e.clientX, e.clientY);
    });

    this.joyZone.addEventListener('pointermove', e => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      this.updateJoystick(e.clientX, e.clientY);
    });

    const endJoy = e => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.joyKnob.style.transform = 'translate(0px, 0px)';
      for (const k of MOVE_KEYS) this.view.input.keys.delete(k);
    };
    this.joyZone.addEventListener('pointerup', endJoy);
    this.joyZone.addEventListener('pointercancel', endJoy);

    // Right Basic Attack button (auto-aims nearest / lowest HP%, or drag to aim manually)
    this.fireBtn.addEventListener('pointerdown', e => {
      if (!this.enabled || this.firePointerId !== null) return;
      e.preventDefault();
      e.stopPropagation();
      this.firePointerId = e.pointerId;
      this.fireManualAim = false;
      this.fireBtn.setPointerCapture?.(e.pointerId);
      this.fireBtn.classList.add('is-active');
      const input = this.view.input;
      const now = performance.now();
      input.activate(now);
      if (!this.aimAtBestEnemy(now)) this.setAimAngle(this.lastAngle);
      input.heldFire = true;
      input.primaryCast(now);
    });

    this.fireBtn.addEventListener('pointermove', e => {
      if (e.pointerId !== this.firePointerId) return;
      e.preventDefault();
      const rect = this.fireBtn.getBoundingClientRect();
      const dx = e.clientX - (rect.left + rect.width / 2);
      const dy = e.clientY - (rect.top + rect.height / 2);
      if (Math.hypot(dx, dy) > 16) {
        this.fireManualAim = true;
        this.lastAngle = Math.atan2(dy, dx);
        this.setAimAngle(this.lastAngle);
      }
    });

    const endFire = e => {
      if (e.pointerId !== this.firePointerId) return;
      this.firePointerId = null;
      this.fireManualAim = false;
      this.fireBtn.classList.remove('is-active');
      this.view.input.heldFire = false;
    };
    this.fireBtn.addEventListener('pointerup', endFire);
    this.fireBtn.addEventListener('pointercancel', endFire);

    // Skill buttons: hold & drag to aim 360° freely, or quick tap to auto-aim at best enemy
    for (const [slot, btn] of this.skillBtns.entries()) {
      btn.addEventListener('pointerdown', e => {
        if (!this.enabled || this.skillPointers.has(slot)) return;
        e.preventDefault();
        e.stopPropagation();
        btn.setPointerCapture?.(e.pointerId);
        btn.classList.add('is-active');
        this.skillPointers.set(slot, {pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, dragged: false});
        this.view.input.activate(performance.now());
      });

      btn.addEventListener('pointermove', e => {
        const st = this.skillPointers.get(slot);
        if (!st || st.pointerId !== e.pointerId) return;
        e.preventDefault();
        const dx = e.clientX - st.startX;
        const dy = e.clientY - st.startY;
        if (Math.hypot(dx, dy) > 10) {
          st.dragged = true;
          this.lastAngle = Math.atan2(dy, dx);
          this.setAimAngle(this.lastAngle);
          btn.classList.add('is-aiming');
          const arrow = btn.querySelector('.mobile-aim-arrow');
          if (arrow) arrow.style.transform = `rotate(${(this.lastAngle * 180 / Math.PI).toFixed(1)}deg)`;
        }
      });

      const endSkill = e => {
        const st = this.skillPointers.get(slot);
        if (!st || st.pointerId !== e.pointerId) return;
        this.skillPointers.delete(slot);
        btn.classList.remove('is-active', 'is-aiming');
        if (e.type === 'pointercancel') return;
        const input = this.view.input;
        const now = performance.now();
        input.activate(now);
        if (!st.dragged) {
          if (!this.aimAtBestEnemy(now)) this.setAimAngle(this.lastAngle);
        }
        input.castFromButton(slot, now);
      };
      btn.addEventListener('pointerup', endSkill);
      btn.addEventListener('pointercancel', endSkill);
    }

    // Target priority toggle (Nearest vs Lowest HP%)
    this.targetBtn.addEventListener('pointerdown', e => {
      if (!this.enabled) return;
      e.preventDefault();
      e.stopPropagation();
      this.targetMode = this.targetMode === 'nearest' ? 'lowhp' : 'nearest';
      try { globalThis.localStorage?.setItem('bb-mobile-target', this.targetMode); } catch {}
      this.refreshTargetLabel();
    });

    // Auto-fire toggle
    this.autoBtn.addEventListener('pointerdown', e => {
      if (!this.enabled) return;
      e.preventDefault();
      e.stopPropagation();
      const input = this.view.input;
      const now = performance.now();
      input.activate(now);
      if (!this.aimAtBestEnemy(now)) this.setAimAngle(this.lastAngle);
      input.autoFire = !input.autoFire;
      this.autoBtn.classList.toggle('is-on', input.autoFire);
      this.autoBtn.querySelector('small').textContent = input.autoFire ? 'Bật' : 'Tắt';
    });
  }

  findBestEnemy(now, maxRange = 720) {
    const state = this.view.client.combat;
    const geometry = this.view.geometry;
    if (!state || !geometry) return null;
    const self = state.actors?.[String(state.selfObjectId)];
    if (!self || self.dead) return null;
    const myPos = visualPosition(self, now);

    const candidates = [];
    for (const actor of Object.values(state.actors || {})) {
      if (!actor || actor.camp === self.camp || actor.dead || actor.removed || actor.hp <= 0) continue;
      if (!geometry.visibleToSelf(actor, state, now)) continue;
      const pos = visualPosition(actor, now);
      const dist = Math.hypot(pos.x - myPos.x, pos.y - myPos.y);
      const hpPct = actor.maxHp > 0 ? actor.hp / actor.maxHp : 1;
      candidates.push({actor, pos, dist, hpPct});
    }
    if (!candidates.length) return null;

    const inRange = candidates.filter(c => c.dist <= maxRange);
    const pool = inRange.length ? inRange : candidates;
    if (this.targetMode === 'lowhp') {
      pool.sort((a, b) => (a.hpPct - b.hpPct) || (a.dist - b.dist));
    } else {
      pool.sort((a, b) => a.dist - b.dist);
    }
    return pool[0];
  }

  aimAtWorldPoint(worldPos, now = performance.now()) {
    const canvasRect = this.view.canvas.getBoundingClientRect();
    if (!worldPos || !canvasRect.width) return false;
    const screen = this.view.screenPoint(worldPos.x, worldPos.y);
    const clientX = Math.max(canvasRect.left + 2, Math.min(canvasRect.right - 2, canvasRect.left + screen.x));
    const clientY = Math.max(canvasRect.top + 2, Math.min(canvasRect.bottom - 2, canvasRect.top + screen.y));
    const input = this.view.input;
    input.pointerClient = {x: clientX, y: clientY};
    const current = input.current(now);
    if (current) {
      input.projectAim(current);
      input.refreshTarget(current, now);
    }
    return true;
  }

  aimAtBestEnemy(now = performance.now()) {
    const best = this.findBestEnemy(now);
    if (!best) return false;
    const state = this.view.client.combat;
    const self = state?.actors?.[String(state.selfObjectId)];
    if (self) {
      const myPos = visualPosition(self, now);
      this.lastAngle = Math.atan2(best.pos.y - myPos.y, best.pos.x - myPos.x);
    }
    return this.aimAtWorldPoint(best.pos, now);
  }

  updateJoystick(clientX, clientY) {
    const rect = this.joyZone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    this.joyKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;

    const input = this.view.input;
    for (const k of MOVE_KEYS) input.keys.delete(k);

    if (dist > 12) {
      const angle = Math.atan2(dy, dx);
      this.lastAngle = angle;
      const deg = (angle * 180) / Math.PI;
      if (deg > -67.5 && deg < 67.5) input.keys.add('KeyD');
      if (deg > 112.5 || deg < -112.5) input.keys.add('KeyA');
      if (deg > 22.5 && deg < 157.5) input.keys.add('KeyS');
      if (deg < -22.5 && deg > -157.5) input.keys.add('KeyW');

      if (this.firePointerId === null && this.skillPointers.size === 0 && !input.autoFire) {
        this.setAimAngle(angle);
      }
    }
  }

  setAimAngle(angle) {
    const state = this.view.client.combat;
    const self = state?.actors?.[String(state.selfObjectId)];
    if (!self) return;
    const pos = visualPosition(self, performance.now());
    this.aimAtWorldPoint({x: pos.x + Math.cos(angle) * 260, y: pos.y + Math.sin(angle) * 260});
  }

  syncHud() {
    if (!this.enabled || !this.inBattle || this.root.hidden) return;
    const now = performance.now();
    const input = this.view.input;
    const state = this.view.client.combat;
    const selfId = state ? String(state.selfObjectId) : null;
    const skillEntries = selfId ? (state.skills?.[selfId] || {}) : {};

    // Continuously auto-track best enemy while holding Attack (without manual drag) or Auto-fire
    if (((this.firePointerId !== null && !this.fireManualAim) || input.autoFire) && this.skillPointers.size === 0) {
      this.aimAtBestEnemy(now);
    }

    // Sync Skill 1 (R = slot 10), Skill 2 (E = slot 1), Skill 3 (Space = slot 2) icons & cooldowns from native HUD
    const hudHost = document.getElementById('robo-hud-host');
    for (const [slot, dst] of this.skillBtns.entries()) {
      const hasSlot = Boolean(skillEntries[String(slot)]);
      dst.hidden = !hasSlot;
      if (!hasSlot) continue;

      const nativeBtn = hudHost?.querySelector(`.m7-skill[data-slot="${slot}"]`);
      const nativeIcon = nativeBtn?.querySelector('.m7-skill-icon');
      const img = dst.querySelector('.mobile-skill-img');
      if (img && nativeIcon?.src && img.src !== nativeIcon.src) {
        img.src = nativeIcon.src;
      }

      const timeText = nativeBtn?.querySelector('.m7-skill-time')?.textContent?.trim() || '';
      const countText = nativeBtn?.querySelector('.m7-skill-count')?.textContent?.trim() || '';
      const cdEl = dst.querySelector('.mobile-skill-cd');
      const isCd = Boolean(timeText);
      dst.classList.toggle('is-cooldown', isCd);
      if (cdEl) {
        cdEl.textContent = isCd ? timeText : (countText ? `x${countText}` : '');
      }
    }
  }

  setInBattle(flag) {
    this.inBattle = Boolean(flag);
    this.root.hidden = !(this.enabled && this.inBattle);
    if (!this.inBattle) this.resetTouch();
  }

  resetTouch() {
    this.joyPointerId = null;
    this.firePointerId = null;
    this.fireManualAim = false;
    this.skillPointers.clear();
    this.joyKnob.style.transform = 'translate(0px, 0px)';
    this.fireBtn.classList.remove('is-active');
    for (const btn of this.skillBtns.values()) btn.classList.remove('is-active', 'is-aiming');
    for (const k of MOVE_KEYS) this.view.input.keys.delete(k);
    this.view.input.heldFire = false;
  }
}
