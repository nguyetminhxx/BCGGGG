(() => {
  'use strict';

  const fxCanvas = document.getElementById('fxCanvas');
  const balloonCanvas = document.getElementById('balloonsCanvas');
  const fxCtx = fxCanvas.getContext('2d');
  const bCtx = balloonCanvas.getContext('2d');

  const heroCard = document.getElementById('heroCard');
  const cardSheen = document.getElementById('cardSheen');
  const btnBurst = document.getElementById('btnBurst');
  const btnAudio = document.getElementById('btnAudio');
  const audioIcon = document.getElementById('audioIcon');

  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  let lastTime = performance.now();
  let cannonTimer = 0;
  let fireworkTimer = 0;
  let balloonTimer = 0;

  // =========================================================
  // CANVAS SIZING
  // =========================================================
  function resizeCanvases() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    [fxCanvas, balloonCanvas].forEach((canvas) => {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    });

    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // =========================================================
  // WEB AUDIO (MUSIC BOX + POP/FIREWORK FX)
  // =========================================================
  class BirthdayAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.melodyStarted = false;
      this.melodyTimer = null;
      this.noteIndex = 0;
      this.melody = [
        [392.0, 0.45], [392.0, 0.3], [440.0, 0.75], [392.0, 0.75], [523.25, 0.75], [493.88, 1.4],
        [392.0, 0.45], [392.0, 0.3], [440.0, 0.75], [392.0, 0.75], [587.33, 0.75], [523.25, 1.4],
        [392.0, 0.45], [392.0, 0.3], [783.99, 0.75], [659.25, 0.75], [523.25, 0.75], [493.88, 0.75], [440.0, 1.2],
        [698.46, 0.45], [698.46, 0.3], [659.25, 0.75], [523.25, 0.75], [587.33, 0.75], [523.25, 1.65],
      ];
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    isReady() {
      return this.ctx && this.ctx.state === 'running';
    }

    playChime(freq, durationSec) {
      if (!this.enabled) return;
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.085, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec + 0.25);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + durationSec + 0.3);
    }

    playPop(pitch = 480) {
      if (!this.enabled) return;
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.09);

      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    }

    startMelody() {
      this.stopMelody();
      if (!this.enabled) return;
      this.ensureContext();
      this.melodyStarted = true;

      const step = () => {
        if (!this.enabled) return;
        const [freq, beats] = this.melody[this.noteIndex];
        const ms = beats * 520;
        if (this.isReady()) {
          this.playChime(freq, beats * 0.5);
          this.noteIndex = (this.noteIndex + 1) % this.melody.length;
          this.melodyTimer = setTimeout(step, ms + (this.noteIndex === 0 ? 1000 : 0));
        } else {
          this.melodyTimer = setTimeout(step, 350);
        }
      };
      step();
    }

    stopMelody() {
      if (this.melodyTimer) {
        clearTimeout(this.melodyTimer);
        this.melodyTimer = null;
      }
    }

    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled) this.startMelody();
      else this.stopMelody();
      return this.enabled;
    }
  }

  const audio = new BirthdayAudio();

  // =========================================================
  // FULLSCREEN FIREWORKS & TWO-SIDED CONFETTI ENGINE
  // =========================================================
  const rockets = [];
  const sparks = [];
  const confetti = [];

  const BRIGHT_COLORS = [
    '#ff2a85',
    '#ff595e',
    '#ff9f1c',
    '#ffca3a',
    '#06d6a0',
    '#1982c4',
    '#00bbf9',
    '#8338ec',
    '#f15bb5',
  ];

  const FW_PALETTES = [
    ['#ff2a85', '#ff75b5', '#ffca3a'],
    ['#ff595e', '#ff9f1c', '#ffe066'],
    ['#00bbf9', '#06d6a0', '#8338ec'],
    ['#8338ec', '#ff2a85', '#00bbf9'],
    ['#ff9f1c', '#ff2a85', '#06d6a0'],
  ];

  function launchFirework(targetX = null, targetY = null) {
    const startX = width * (0.06 + Math.random() * 0.88);
    const startY = height + 12;
    const tx = targetX ?? width * (0.06 + Math.random() * 0.88);
    const ty = targetY ?? height * (0.08 + Math.random() * 0.56);

    const dx = tx - startX;
    const dy = ty - startY;
    const flightTime = 0.45 + Math.random() * 0.34;
    const gravity = 310;

    const vx = dx / flightTime;
    const vy = (dy - 0.5 * gravity * flightTime * flightTime) / flightTime;

    const palette = FW_PALETTES[Math.floor(Math.random() * FW_PALETTES.length)];
    const styles = ['chrysanthemum', 'ring', 'heart', 'double'];
    const style = styles[Math.floor(Math.random() * styles.length)];

    rockets.push({
      x: startX,
      y: startY,
      vx,
      vy,
      gravity,
      age: 0,
      flightTime,
      color: palette[0],
      palette,
      style,
      trail: [],
    });
  }

  function explodeFirework(x, y, palette, style) {
    audio.playPop(340 + Math.random() * 140);

    if (style === 'heart') {
      const count = 72;
      const scale = 5.5 + Math.random() * 3;
      for (let i = 0; i < count; i++) {
        const t = (Math.PI * 2 * i) / count;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        sparks.push({
          x,
          y,
          vx: hx * scale + (Math.random() - 0.5) * 18,
          vy: hy * scale + (Math.random() - 0.5) * 18,
          gravity: 130,
          drag: 0.955,
          life: 0,
          maxLife: 1.05 + Math.random() * 0.35,
          size: 3.4,
          color: palette[i % palette.length],
          trail: [],
        });
      }
      return;
    }

    if (style === 'ring') {
      const ringCount = 54;
      const speed = 155 + Math.random() * 90;
      for (let i = 0; i < ringCount; i++) {
        const a = (Math.PI * 2 * i) / ringCount;
        sparks.push({
          x,
          y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed * 0.85,
          gravity: 145,
          drag: 0.96,
          life: 0,
          maxLife: 1.0 + Math.random() * 0.3,
          size: 3.4,
          color: palette[i % palette.length],
          trail: [],
        });
      }
      return;
    }

    const count = style === 'double' ? 96 : 68;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const base = style === 'double' && i % 2 === 0 ? 115 : 225;
      const speed = (0.35 + Math.random() * 0.82) * base;
      sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 165,
        drag: 0.956,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.45,
        size: 2.8 + Math.random() * 2.2,
        color: palette[i % palette.length],
        trail: [],
      });
    }
  }

  function fireSideCannon(side, yRatio = 0.78, count = 80) {
    const isLeft = side === 'left';
    const originX = isLeft ? -10 : width + 10;
    const originY = height * yRatio;
    const baseAngle = isLeft ? -0.68 : Math.PI + 0.68;
    const speedScale = Math.max(0.75, Math.min(1.35, width / 1100));

    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 0.75;
      const angle = baseAngle + spread;
      const speed = (460 + Math.random() * 580) * speedScale;
      const isStreamer = Math.random() > 0.76;

      confetti.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - Math.random() * 140,
        w: isStreamer ? 14 + Math.random() * 10 : 8 + Math.random() * 7,
        h: isStreamer ? 5 + Math.random() * 3 : 11 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 11,
        flip: Math.random() * Math.PI * 2,
        flipSpeed: 4 + Math.random() * 8,
        flutterPhase: Math.random() * Math.PI * 2,
        color: BRIGHT_COLORS[Math.floor(Math.random() * BRIGHT_COLORS.length)],
        shape: Math.random() > 0.85 ? 'circle' : 'rect',
        life: 0,
        maxLife: 3.4 + Math.random() * 1.6,
      });
    }
  }

  function fireGrandBarrage() {
    fireSideCannon('left', 0.78, 90);
    fireSideCannon('right', 0.78, 90);
    setTimeout(() => {
      fireSideCannon('left', 0.45, 65);
      fireSideCannon('right', 0.45, 65);
    }, 220);

    // Launch a full-width wave of fireworks across the whole screen
    for (let i = 0; i < 9; i++) {
      setTimeout(() => {
        const tx = width * (0.07 + (i / 8) * 0.86 + (Math.random() - 0.5) * 0.06);
        const ty = height * (0.1 + Math.random() * 0.48);
        launchFirework(tx, ty);
      }, i * 130);
    }
  }

  function updateAndDrawFx(dt, nowSec) {
    fxCtx.clearRect(0, 0, width, height);

    // Firework rockets
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.age += dt;
      r.trail.push({ x: r.x, y: r.y });
      if (r.trail.length > 4) r.trail.shift();

      r.vy += r.gravity * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;

      if (r.trail.length > 1) {
        fxCtx.globalAlpha = 0.55;
        fxCtx.strokeStyle = r.color;
        fxCtx.lineWidth = 2.4;
        fxCtx.lineCap = 'round';
        fxCtx.beginPath();
        fxCtx.moveTo(r.trail[0].x, r.trail[0].y);
        for (let t = 1; t < r.trail.length; t++) {
          fxCtx.lineTo(r.trail[t].x, r.trail[t].y);
        }
        fxCtx.stroke();
        fxCtx.globalAlpha = 1;
      }

      fxCtx.fillStyle = '#ffffff';
      fxCtx.beginPath();
      fxCtx.arc(r.x, r.y, 3.5, 0, Math.PI * 2);
      fxCtx.fill();

      if (r.age >= r.flightTime) {
        explodeFirework(r.x, r.y, r.palette, r.style);
        rockets.splice(i, 1);
      }
    }

    // Firework sparks (crisp vivid colors on bright backdrop)
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        sparks.splice(i, 1);
        continue;
      }

      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 6) p.trail.shift();

      const damp = Math.pow(p.drag, dt * 60);
      p.vx *= damp;
      p.vy = p.vy * damp + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const progress = p.life / p.maxLife;
      fxCtx.globalAlpha = Math.max(0, 1 - progress);

      if (p.trail.length > 1) {
        fxCtx.strokeStyle = p.color;
        fxCtx.lineWidth = p.size * 0.85;
        fxCtx.lineCap = 'round';
        fxCtx.beginPath();
        fxCtx.moveTo(p.trail[0].x, p.trail[0].y);
        for (let t = 1; t < p.trail.length; t++) {
          fxCtx.lineTo(p.trail[t].x, p.trail[t].y);
        }
        fxCtx.stroke();
      }

      fxCtx.fillStyle = p.color;
      fxCtx.beginPath();
      fxCtx.arc(p.x, p.y, p.size * (1 - progress * 0.45), 0, Math.PI * 2);
      fxCtx.fill();
    }

    // Confetti pieces
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.life += dt;
      if (c.life >= c.maxLife || c.y > height + 50) {
        confetti.splice(i, 1);
        continue;
      }

      c.vx *= Math.pow(0.968, dt * 60);
      c.vy = c.vy * Math.pow(0.975, dt * 60) + 330 * dt;
      c.x += (c.vx + Math.sin(nowSec * 4 + c.flutterPhase) * 28) * dt;
      c.y += c.vy * dt;
      c.rot += c.rotSpeed * dt;
      c.flip += c.flipSpeed * dt;

      const scaleY = Math.cos(c.flip);
      const alpha = Math.min(1, (1 - c.life / c.maxLife) * 2.5);

      fxCtx.save();
      fxCtx.globalAlpha = alpha;
      fxCtx.translate(c.x, c.y);
      fxCtx.rotate(c.rot);
      fxCtx.scale(1, Math.abs(scaleY) < 0.18 ? 0.18 : scaleY);
      fxCtx.fillStyle = c.color;

      if (c.shape === 'circle') {
        fxCtx.beginPath();
        fxCtx.arc(0, 0, c.w * 0.45, 0, Math.PI * 2);
        fxCtx.fill();
      } else {
        fxCtx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      }
      fxCtx.restore();
    }

    fxCtx.globalAlpha = 1;
  }

  // =========================================================
  // FULLSCREEN FLOATING BALLOONS
  // =========================================================
  const balloons = [];
  const BALLOON_THEMES = [
    { light: '#ffd1e8', mid: '#ff5fa2', dark: '#d62872' },
    { light: '#fff3b0', mid: '#ffc300', dark: '#e08e00' },
    { light: '#c7f9cc', mid: '#38d399', dark: '#139a6a' },
    { light: '#caf0f8', mid: '#4cc9f0', dark: '#0096c7' },
    { light: '#e5d4ff', mid: '#9b5de5', dark: '#6930c3' },
    { light: '#ffd6cc', mid: '#ff758f', dark: '#e63946' },
    { light: '#ffffff', mid: '#ffe6f2', dark: '#e598b8' },
  ];

  function spawnBalloon(initialSpread = false) {
    const theme = BALLOON_THEMES[Math.floor(Math.random() * BALLOON_THEMES.length)];
    const r = 22 + Math.random() * 19;
    const baseX = width * (0.03 + Math.random() * 0.94);
    const y = initialSpread
      ? height * (0.12 + Math.random() * 0.95)
      : height + r * 2.4 + Math.random() * 90;

    balloons.push({
      baseX,
      x: baseX,
      y,
      r,
      vy: -(58 + Math.random() * 64),
      swayAmp: 12 + Math.random() * 20,
      swayFreq: 1.0 + Math.random() * 1.0,
      phase: Math.random() * Math.PI * 2,
      theme,
    });
  }

  function populateFullscreenBalloons(count = 32, initialSpread = false) {
    for (let i = 0; i < count; i++) {
      if (initialSpread) {
        spawnBalloon(true);
      } else {
        setTimeout(() => spawnBalloon(false), i * 85);
      }
    }
  }

  function tryPopBalloon(px, py) {
    for (let i = balloons.length - 1; i >= 0; i--) {
      const b = balloons[i];
      const dx = px - b.x;
      const dy = (py - b.y) * 0.85;
      if (dx * dx + dy * dy <= (b.r + 12) * (b.r + 12)) {
        balloons.splice(i, 1);
        audio.playPop(540);
        explodeFirework(b.x, b.y, [b.theme.mid, b.theme.light, '#ffca3a'], 'ring');
        return true;
      }
    }
    return false;
  }

  function updateAndDrawBalloons(dt, nowSec) {
    bCtx.clearRect(0, 0, width, height);

    for (let i = balloons.length - 1; i >= 0; i--) {
      const b = balloons[i];
      b.y += b.vy * dt;
      b.x = b.baseX + Math.sin(nowSec * b.swayFreq + b.phase) * b.swayAmp;

      if (b.y < -b.r * 3.5) {
        balloons.splice(i, 1);
        continue;
      }

      const tilt = Math.cos(nowSec * b.swayFreq + b.phase) * 0.08;
      const rx = b.r;
      const ry = b.r * 1.18;

      bCtx.save();
      bCtx.translate(b.x, b.y);
      bCtx.rotate(tilt);

      bCtx.shadowColor = 'rgba(180, 70, 120, 0.16)';
      bCtx.shadowBlur = 14;
      bCtx.shadowOffsetY = 8;

      // String
      bCtx.beginPath();
      bCtx.moveTo(0, ry + 4);
      const s1 = Math.sin(nowSec * 3 + b.phase) * 9;
      const s2 = Math.cos(nowSec * 2.4 + b.phase) * 11;
      bCtx.bezierCurveTo(s1, ry + 24, s2, ry + 48, s1 * 0.6, ry + 70);
      bCtx.strokeStyle = 'rgba(210, 110, 155, 0.55)';
      bCtx.lineWidth = 1.5;
      bCtx.stroke();

      // Balloon Body
      bCtx.save();
      bCtx.scale(1, 1.18);
      const grad = bCtx.createRadialGradient(-rx * 0.34, -rx * 0.36, rx * 0.08, 0, 0, rx * 1.05);
      grad.addColorStop(0, b.theme.light);
      grad.addColorStop(0.45, b.theme.mid);
      grad.addColorStop(1, b.theme.dark);

      bCtx.fillStyle = grad;
      bCtx.beginPath();
      bCtx.arc(0, 0, rx, 0, Math.PI * 2);
      bCtx.fill();

      // Glossy Shine
      bCtx.shadowColor = 'transparent';
      bCtx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      bCtx.beginPath();
      bCtx.ellipse(-rx * 0.32, -rx * 0.36, rx * 0.17, rx * 0.3, -0.5, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();

      // Knot
      bCtx.shadowColor = 'transparent';
      bCtx.fillStyle = b.theme.dark;
      bCtx.beginPath();
      bCtx.moveTo(-4, ry + 4);
      bCtx.lineTo(4, ry + 4);
      bCtx.lineTo(0, ry - 1);
      bCtx.closePath();
      bCtx.fill();

      bCtx.restore();
    }
  }

  // =========================================================
  // 3D PORTRAIT PARALLAX
  // =========================================================
  let targetTiltX = 0;
  let targetTiltY = 0;
  let currentTiltX = 0;
  let currentTiltY = 0;
  let pointerActive = false;

  function updateHero3D(nowSec) {
    if (!pointerActive) {
      targetTiltX = Math.sin(nowSec * 1.2) * 5.5;
      targetTiltY = Math.cos(nowSec * 0.9) * 8;
    }

    currentTiltX += (targetTiltX - currentTiltX) * 0.1;
    currentTiltY += (targetTiltY - currentTiltY) * 0.1;
    heroCard.style.transform = `rotateX(${currentTiltX.toFixed(2)}deg) rotateY(${currentTiltY.toFixed(2)}deg)`;
  }

  window.addEventListener('pointermove', (e) => {
    pointerActive = true;
    const nx = (e.clientX / width) * 2 - 1;
    const ny = (e.clientY / height) * 2 - 1;
    targetTiltY = nx * 18;
    targetTiltX = -ny * 14;

    const sheenX = ((nx + 1) * 50).toFixed(1);
    const sheenY = ((ny + 1) * 50).toFixed(1);
    cardSheen.style.background = `radial-gradient(circle at ${sheenX}% ${sheenY}%, rgba(255, 255, 255, 0.42), transparent 58%)`;
  });

  window.addEventListener('pointerleave', () => {
    pointerActive = false;
  });

  // =========================================================
  // INTERACTIONS & IMMEDIATE START
  // =========================================================
  heroCard.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.ensureContext();
    fireGrandBarrage();
  });

  btnBurst.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.ensureContext();
    fireGrandBarrage();
    populateFullscreenBalloons(14, false);
  });

  btnAudio.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOn = audio.toggle();
    btnAudio.setAttribute('aria-pressed', String(isOn));
    audioIcon.textContent = isOn ? '🎵' : '🔇';
  });

  window.addEventListener('pointerdown', (e) => {
    // Unlock audio cleanly on first interaction if browser suspended autoplay
    audio.ensureContext();
    if (e.target.closest('button, .photo-3d-card')) return;
    if (!tryPopBalloon(e.clientX, e.clientY)) {
      launchFirework(e.clientX, Math.min(e.clientY, height * 0.72));
    }
  });

  // =========================================================
  // ANIMATION LOOP
  // =========================================================
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const nowSec = now / 1000;

    // Continuous full-screen fireworks
    fireworkTimer += dt;
    if (fireworkTimer >= 0.48) {
      fireworkTimer = 0;
      launchFirework();
      if (Math.random() > 0.45) {
        setTimeout(() => launchFirework(), 160);
      }
    }

    // Periodic two-sided confetti cannons
    cannonTimer += dt;
    if (cannonTimer >= 3.0) {
      cannonTimer = 0;
      fireSideCannon('left', 0.74, 48);
      fireSideCannon('right', 0.74, 48);
    }

    // Continuous full-screen balloons
    balloonTimer += dt;
    if (balloonTimer >= 0.35 && balloons.length < 44) {
      balloonTimer = 0;
      spawnBalloon(false);
    }

    updateHero3D(nowSec);
    updateAndDrawBalloons(dt, nowSec);
    updateAndDrawFx(dt, nowSec);

    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resizeCanvases);
  resizeCanvases();

  // Launch everything immediately on load!
  audio.startMelody();
  populateFullscreenBalloons(34, true);
  fireGrandBarrage();
  requestAnimationFrame(loop);
})();
