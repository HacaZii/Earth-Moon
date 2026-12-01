(() => {
  'use strict';

  /* =====================================================================
   *  Перелёт Земля — Луна  ·  учебная браузерная игра
   *  Чистые HTML + CSS + JavaScript, без библиотек и внешних файлов.
   *  Модель упрощённая: гравитация только от Земли и Луны, плоская сцена.
   * ===================================================================== */

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const stage = $('stage');
  const canvas = $('scene');
  const ctx = canvas.getContext('2d');
  const hudEl = $('hud');

  const elTime = $('t-time');
  const elSpeed = $('t-speed');
  const elMoon = $('t-moon');
  const elDist = $('t-dist');
  const elDv = $('t-dv');
  const elFuel = $('fuel-bar');
  const elStatus = $('status');
  const elGoal = $('goal');
  const elToast = $('toast');
  const chipNum = $('chip-num');
  const chipName = $('chip-name');

  const powerInput = $('power');
  const angleInput = $('angle');
  const vPower = $('v-power');
  const vAngle = $('v-angle');
  const burnPowerInput = $('burn-power');
  const burnDirInput = $('burn-dir');
  const vBurnPower = $('v-burn-power');
  const vBurnDir = $('v-burn-dir');
  const dvBudgetHint = $('dv-budget-hint');
  const btnBurn = $('burn');
  const btnLaunch = $('launch');
  const btnPause = $('pause');
  const btnSpeed = $('speed');
  const btnReset = $('reset');
  const btnAssist = $('assist');
  const elAssistLabel = $('assist-label');
  const elAssistMult = $('assist-mult');
  const elKeyHint = $('key-hint');

  const btnHelp = $('btn-help');
  const btnSound = $('btn-sound');
  const btnToggleHud = $('toggle-hud');
  const btnToggleUi = $('toggle-ui');
  const btnShowUi = $('show-ui');
  const btnZoomIn = $('zoom-in');
  const btnZoomOut = $('zoom-out');
  const btnZoomReset = $('zoom-reset');
  const btnChip = $('mission-chip');

  const menuEl = $('menu');
  const helpEl = $('help');
  const resultEl = $('result');
  const resultCard = $('result-card');

  // ---------- Константы мира и симуляции ----------
  const WORLD = {
    earth: { x: 0, y: 0, r: 6, mass: 400 },
    moon: { orbitR: 100, r: 2.5, mass: 25 },
    startAlt: 12,
  };
  const DT = 0.005;              // шаг «живой» симуляции (velocity Verlet)
  const PRED_DT = 0.015;         // шаг для пунктира-подсказки
  const MAX_STEPS_PER_FRAME = 700;
  const BASE_TIME_SCALE = 2;     // 1 реальная секунда = 2 игровые при скорости ×1
  const SPEEDS = [0.5, 1, 2, 4];
  const MAP_BOUND = 190;         // радиус карты вокруг Земли
  const SHIP_R = 0.8;
  const DIST_UNIT_LABEL = 'у.е.';
  const POWER_MAX = 10;
  const ANGLE_MAX = 25;
  const TRAIL_STEP = 0.15;
  const TRAIL_MAX = 5000;

  // Подсказка траектории: ширина горизонта и множитель очков
  const ASSIST = [
    { id: 'full', label: 'Полная', horizon: Infinity, mult: 1 },
    { id: 'short', label: 'Короткая', horizon: 8, mult: 1.25 },
    { id: 'off', label: 'Выкл', horizon: 0, mult: 1.5 },
  ];

  // ---------- Миссии ----------
  // omega — угловая скорость Луны по орбите (рад/с), sats — спутники на орбитах вокруг Земли,
  // vmax — максимальная скорость входа в зону (0 — без ограничения),
  // star2 / star3 — пороги ΔV для второй и третьей звезды.
  const SATS_BELT = [
    { r: 26, w: 0.25, phase: 5.7, size: 3 },
    { r: 38, w: -0.14, phase: 1.56, size: 3 },
    { r: 49, w: -0.21, phase: 1.45, size: 3 },
  ];

  const MISSIONS = [
    {
      id: 'm1', name: 'Учебный полёт',
      brief: 'Большая зона и запас топлива. Пунктир покажет, куда полетит аппарат.',
      goal: 'Влетите в зелёную зону у Луны. Пунктир показывает путь: подберите угол так, чтобы он прошёл через зону.',
      zone: 10, budget: 3.0, limit: 45, omega: 0, sats: [], vmax: 0,
      defaults: { power: 9.0, angle: 9.0 }, assist: 0, star2: 1.5, star3: 0.05,
      view: { x0: -16, x1: 118, y0: -32, y1: 32 },
    },
    {
      id: 'm2', name: 'Классика',
      brief: 'Зона меньше, топлива меньше, подсказка короче.',
      goal: 'Попадите в зону у Луны. Чем меньше потратите ΔV, тем больше звёзд.',
      zone: 6, budget: 2.0, limit: 45, omega: 0, sats: [], vmax: 0,
      defaults: { power: 9.0, angle: 10.0 }, assist: 1, star2: 1.0, star3: 0.05,
      view: { x0: -16, x1: 116, y0: -32, y1: 32 },
    },
    {
      id: 'm3', name: 'Спутниковый пояс',
      brief: 'Вокруг Земли летают спутники. Не врежьтесь в них!',
      goal: 'Спутники движутся по орбитам. Если на пути спутник — измените силу или угол: он окажется в другом месте.',
      zone: 6, budget: 2.0, limit: 45, omega: 0, sats: SATS_BELT, vmax: 0,
      defaults: { power: 9.5, angle: 12.0 }, assist: 1, star2: 1.0, star3: 0.05,
      view: { x0: -58, x1: 118, y0: -58, y1: 58 },
    },
    {
      id: 'm4', name: 'Бегущая Луна',
      brief: 'Луна движется по орбите: летите на упреждение.',
      goal: 'Луна смещается вверх по своей орбите. Цельтесь туда, где она будет, когда аппарат долетит.',
      zone: 6, budget: 2.0, limit: 45, omega: 0.012, sats: [], vmax: 0,
      defaults: { power: 9.5, angle: 13.0 }, assist: 1, star2: 1.0, star3: 0.05,
      view: { x0: -16, x1: 116, y0: -40, y1: 48 },
    },
    {
      id: 'm5', name: 'Мягкий вход',
      brief: 'В зону нужно войти медленно: придётся тормозить.',
      goal: 'Войдите в зону на скорости не выше 3.2. Притормозите импульсом «Тормоз» заранее — до входа в зону.',
      zone: 7, budget: 2.0, limit: 45, omega: 0, sats: [], vmax: 3.2,
      defaults: { power: 8.6, angle: 22.0 }, assist: 1, star2: 1.3, star3: 0.8,
      view: { x0: -16, x1: 118, y0: -34, y1: 34 },
    },
    {
      id: 'm6', name: 'Экспертный',
      brief: 'Движущаяся Луна, спутники, малая зона и мало топлива.',
      goal: 'Всё сразу: подвижная Луна, два спутника, маленькая зона. Подсказка по умолчанию выключена.',
      zone: 5, budget: 1.5, limit: 45, omega: 0.01, sats: [SATS_BELT[0], SATS_BELT[1]], vmax: 0,
      defaults: { power: 9.5, angle: 13.0 }, assist: 2, star2: 0.75, star3: 0.05,
      view: { x0: -42, x1: 118, y0: -42, y1: 48 },
    },
  ];

  // ---------- Сохранение ----------
  const STORE_KEY = 'earth-moon-v2';
  function loadStore() {
    const d = { missions: {}, assist: {}, sound: true, helpSeen: false, hudCollapsed: false, uiHidden: false, current: 0 };
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          Object.assign(d, o);
          if (!d.missions || typeof d.missions !== 'object') d.missions = {};
          if (!d.assist || typeof d.assist !== 'object') d.assist = {};
        }
      }
    } catch { /* localStorage может быть недоступен */ }
    return d;
  }
  let store = loadStore();
  function saveStore() { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch { /* ignore */ } }

  // ---------- Состояние ----------
  let mi = 0;
  let M = MISSIONS[0];

  const state = {
    mode: 'ready',          // ready | flying | success | fail
    paused: false,
    time: 0, dv: 0, distance: 0,
    ship: null,
    launched: false,
    trail: [],              // плоский массив x0,y0,x1,y1,...
    ghost: [],
    particles: [],
    acc: 0,
    speedIdx: 1,
    assistIdx: 0,
    result: null,
    shake: 0,
    pred: null,
    predWhatIf: null,
    predDirty: true,
    lastLaunch: { power: 9, angle: 9 },
  };

  const view = {
    w: 300, h: 300, dpr: 1,
    scale: 1, baseScale: 1, zoom: 1,
    cx: 150, cy: 150, midX: 50, midY: 0,
    px: 0, py: 0,          // сдвиг (панорамирование) в пикселях
  };

  // ---------- Утилиты ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;

  function setStatus(text, kind) {
    elStatus.textContent = text;
    elStatus.classList.remove('success', 'fail', 'paused');
    if (kind) elStatus.classList.add(kind);
  }

  let toastTimer = 0;
  function toast(text, ms = 2600) {
    elToast.textContent = text;
    elToast.classList.remove('hidden');
    // перезапуск анимации
    elToast.style.animation = 'none'; void elToast.offsetWidth; elToast.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.add('hidden'), ms);
  }

  function buzz(pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch { /* ignore */ } }

  // ---------- Звук (синтез через Web Audio, файлов нет) ----------
  let actx = null;
  function audio() {
    if (!store.sound) return null;
    try {
      if (!actx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        actx = new AC();
      }
      if (actx.state === 'suspended') actx.resume();
      return actx;
    } catch { return null; }
  }
  function tone(freq, dur, type = 'sine', vol = 0.1, slideTo = 0, delay = 0) {
    const c = audio(); if (!c) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  function noise(dur, vol = 0.12, freq = 900, delay = 0) {
    const c = audio(); if (!c) return;
    const t0 = c.currentTime + delay;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = c.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(t0);
  }
  const sfx = {
    click() { tone(620, 0.05, 'square', 0.03); },
    launch() { noise(0.8, 0.16, 700); tone(90, 0.8, 'sawtooth', 0.06, 240); },
    burn() { noise(0.28, 0.13, 1400); },
    star(i) { tone(660 + i * 180, 0.22, 'triangle', 0.1, 0, 0); },
    success() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.1, 0, i * 0.11)); },
    fail() { noise(0.7, 0.18, 380); tone(170, 0.7, 'sawtooth', 0.08, 45); },
    lost() { tone(300, 0.7, 'sine', 0.08, 90); },
  };

  // =====================================================================
  //  ФИЗИКА
  // =====================================================================
  const _m = { x: 0, y: 0, vx: 0, vy: 0 };

  // Положение и скорость Луны в момент t (Луна может двигаться по круговой орбите)
  function moonAt(t, o = _m) {
    const a = M.omega * t;
    const R = WORLD.moon.orbitR;
    const c = Math.cos(a), s = Math.sin(a);
    o.x = R * c; o.y = R * s;
    o.vx = -R * M.omega * s; o.vy = R * M.omega * c;
    return o;
  }

  function satAt(s, t, o) {
    const a = s.phase + s.w * t;
    o.x = s.r * Math.cos(a); o.y = s.r * Math.sin(a);
    return o;
  }

  // Ускорение от Земли и Луны (закон обратных квадратов)
  function accelAt(x, y, t, out) {
    const m = moonAt(t);
    let dx = WORLD.earth.x - x, dy = WORLD.earth.y - y;
    const d2 = dx * dx + dy * dy;
    const invE = WORLD.earth.mass / ((d2 * Math.sqrt(d2)) || 1e-9);
    let ax = dx * invE, ay = dy * invE;
    dx = m.x - x; dy = m.y - y;
    const dm2 = dx * dx + dy * dy;
    const invM = WORLD.moon.mass / ((dm2 * Math.sqrt(dm2)) || 1e-9);
    ax += dx * invM; ay += dy * invM;
    out.ax = ax; out.ay = ay;
  }

  function makeBody(x, y, vx, vy, t) {
    const b = { x, y, vx, vy, t, px: x, py: y, ax: 0, ay: 0, minMoon: Infinity };
    accelAt(x, y, t, b);
    return b;
  }

  function launchBody(power, angleDeg) {
    const rad = angleDeg * DEG;
    // 0° — прямо к Луне (вправо); + уводит аппарат от Земли (вниз по экрану)
    return makeBody(WORLD.earth.x, WORLD.earth.y - WORLD.startAlt,
      Math.cos(rad) * power, -Math.sin(rad) * power, 0);
  }

  // Один шаг velocity Verlet
  function stepBody(b, dt) {
    b.px = b.x; b.py = b.y;
    b.vx += b.ax * dt * 0.5; b.vy += b.ay * dt * 0.5;
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.t += dt;
    accelAt(b.x, b.y, b.t, b);
    b.vx += b.ax * dt * 0.5; b.vy += b.ay * dt * 0.5;
  }

  // Пересечение отрезка пути с кругом (чтобы не «проскочить сквозь» тело)
  function segmentHitsCircle(x1, y1, x2, y2, cx, cy, r) {
    const dx = x2 - x1, dy = y2 - y1;
    const fx = x1 - cx, fy = y1 - cy;
    const a = dx * dx + dy * dy;
    if (a < 1e-12) return (fx * fx + fy * fy) <= r * r;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - r * r;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return false;
    const sq = Math.sqrt(disc);
    const t1 = (-b - sq) / (2 * a);
    const t2 = (-b + sq) / (2 * a);
    return (t1 >= 0 && t1 <= 1) || (t2 >= 0 && t2 <= 1) || (t1 <= 0 && t2 >= 1);
  }

  const _s = { x: 0, y: 0 };
  // Исход шага: null — полёт продолжается, иначе { kind, code, ... }
  function checkBody(b) {
    const m = moonAt(b.t);
    const dm = Math.hypot(b.x - m.x, b.y - m.y);
    if (dm < b.minMoon) b.minMoon = dm;

    if (segmentHitsCircle(b.px, b.py, b.x, b.y, WORLD.earth.x, WORLD.earth.y, WORLD.earth.r)) {
      return { kind: 'fail', code: 'earth' };
    }
    for (let i = 0; i < M.sats.length; i++) {
      const s = M.sats[i];
      satAt(s, b.t, _s);
      if (Math.hypot(b.x - _s.x, b.y - _s.y) < s.size + SHIP_R) {
        return { kind: 'fail', code: 'sat' };
      }
    }
    if (segmentHitsCircle(b.px, b.py, b.x, b.y, m.x, m.y, M.zone)) {
      const sp = Math.hypot(b.vx - m.vx, b.vy - m.vy);   // скорость относительно Луны
      if (M.vmax && sp > M.vmax) return { kind: 'fail', code: 'fast', speed: sp };
      return { kind: 'success', code: 'moon', speed: sp };
    }
    if (Math.hypot(b.x - WORLD.earth.x, b.y - WORLD.earth.y) > MAP_BOUND) {
      return { kind: 'fail', code: 'bounds' };
    }
    if (b.t > M.limit) return { kind: 'fail', code: 'time' };
    return null;
  }

  // Прогноз траектории от тела b0 на horizon секунд (используется только для подсказки)
  function predict(b0, horizon) {
    const b = Object.assign({}, b0);
    b.minMoon = Infinity; b.px = b.x; b.py = b.y;
    const pts = [b.x, b.y];
    const tEnd = horizon === Infinity ? M.limit : Math.min(M.limit, b.t + horizon);
    let end = null, bestD = Infinity, best = null, n = 0;
    while (b.t < tEnd) {
      stepBody(b, PRED_DT);
      const m = moonAt(b.t);
      const d = Math.hypot(b.x - m.x, b.y - m.y);
      if (d < bestD) { bestD = d; best = { x: b.x, y: b.y, mx: m.x, my: m.y }; }
      const o = checkBody(b);
      if (!(n++ & 1) || o) pts.push(b.x, b.y);
      if (o) { end = o; end.x = b.x; end.y = b.y; break; }
    }
    return { pts, end, minMoon: bestD, best, t: b.t };
  }

  function launchParams() {
    return { power: parseFloat(powerInput.value), angle: parseFloat(angleInput.value) };
  }

  function burnVector() {
    const rem = M.budget - state.dv;
    const power = Math.min(parseFloat(burnPowerInput.value), Math.max(0, rem));
    const rad = parseFloat(burnDirInput.value) * DEG;
    return { dvx: Math.cos(rad) * power, dvy: Math.sin(rad) * power, power };
  }

  function recomputePrediction() {
    state.predDirty = false;
    state.pred = null; state.predWhatIf = null;
    const assist = ASSIST[state.assistIdx];
    if (assist.horizon === 0) return;
    if (state.mode === 'ready') {
      const p = launchParams();
      state.pred = predict(launchBody(p.power, p.angle), assist.horizon);
    } else if (state.mode === 'flying') {
      state.pred = predict(state.ship, assist.horizon);
      const bv = burnVector();
      if (bv.power > 0.005) {
        const b = Object.assign({}, state.ship);
        b.vx += bv.dvx; b.vy += bv.dvy;
        state.predWhatIf = predict(b, assist.horizon);
      }
    }
  }

  // =====================================================================
  //  МИССИИ, ОЧКИ, ПРОГРЕСС
  // =====================================================================
  function isUnlocked(i) {
    if (i === 0) return true;
    const p = store.missions[MISSIONS[i - 1].id];
    return !!(p && p.stars >= 1);
  }

  function starsFor(dv) {
    let s = 1;
    if (dv <= M.star2 + 1e-6) s = 2;
    if (dv <= M.star3 + 1e-6) s = 3;
    return s;
  }

  function computeScore(time, dv) {
    const base = 1000;
    const fuel = Math.round(500 * (1 - dv / M.budget));
    const speed = Math.max(0, Math.round(300 - 8 * time));
    const mult = ASSIST[state.assistIdx].mult;
    const total = Math.round((base + fuel + speed) * mult / 10) * 10;
    return { base, fuel, speed, mult, total };
  }

  function starCriteriaText(m) {
    const f = (v) => v <= 0.06 ? 'без коррекций' : 'ΔV ≤ ' + v.toFixed(2).replace(/\.?0+$/, '');
    return `★ долететь · ★★ ${f(m.star2)} · ★★★ ${f(m.star3)}`;
  }

  function loadMission(i) {
    mi = clamp(i, 0, MISSIONS.length - 1);
    M = MISSIONS[mi];
    store.current = mi; saveStore();
    state.assistIdx = (store.assist[M.id] !== undefined) ? store.assist[M.id] : M.assist;
    state.ghost = [];
    view.zoom = 1; view.px = 0; view.py = 0;
    powerInput.value = M.defaults.power;
    angleInput.value = M.defaults.angle;
    burnPowerInput.value = 0.3;
    burnDirInput.value = 0;
    state.speedIdx = 1;
    syncSliders();
    resetShip();
    chipNum.textContent = 'Миссия ' + (mi + 1);
    chipName.textContent = M.name;
    elGoal.textContent = 'Цель: ' + M.goal;
    updateAssistUi();
    resize();
    setStatus('Готов к запуску');
    toast(starCriteriaText(M), 2600);
  }

  // =====================================================================
  //  ХОД ИГРЫ
  // =====================================================================
  function resetShip() {
    if (state.launched && state.trail.length > 80) state.ghost = state.trail;
    state.ship = makeBody(WORLD.earth.x, WORLD.earth.y - WORLD.startAlt, 0, 0, 0);
    state.trail = [state.ship.x, state.ship.y];
    state.time = 0; state.dv = 0; state.distance = 0; state.acc = 0;
    state.mode = 'ready'; state.paused = false; state.launched = false;
    state.result = null; state.particles = []; state.shake = 0;
    state.predDirty = true;
    hideOverlay(resultEl);
    setStatus('Готов к запуску');
    updateAll();
  }

  function launch() {
    if (state.mode === 'flying') return;
    if (state.mode !== 'ready') resetShip();
    const p = launchParams();
    state.lastLaunch = p;
    state.ship = launchBody(p.power, p.angle);
    state.trail = [state.ship.x, state.ship.y];
    state.time = 0; state.dv = 0; state.distance = 0; state.acc = 0;
    state.mode = 'flying'; state.paused = false; state.launched = true;
    spawnExhaust(state.ship.x, state.ship.y, state.ship.vx, state.ship.vy, p.power * 0.6);
    sfx.launch(); buzz(30);
    setStatus('В полёте');
    state.predDirty = true;
    updateAll();
  }

  function burn() {
    if (state.mode !== 'flying') return;
    const bv = burnVector();
    if (bv.power <= 1e-6) return;
    const s = state.ship;
    s.vx += bv.dvx; s.vy += bv.dvy;
    state.dv += bv.power;
    spawnExhaust(s.x, s.y, bv.dvx, bv.dvy, bv.power * 3);
    sfx.burn(); buzz(20);
    const rem = Math.max(0, M.budget - state.dv);
    toast(`Импульс ${bv.power.toFixed(2)} · осталось ΔV ${rem.toFixed(2)}`, 1600);
    state.predDirty = true;
    updateAll();
  }

  function togglePause(force) {
    if (state.mode !== 'flying') return;
    state.paused = (typeof force === 'boolean') ? force : !state.paused;
    setStatus(state.paused ? 'Пауза — можно настроить импульс' : 'В полёте', state.paused ? 'paused' : '');
    updateAll();
  }

  function cycleSpeed() {
    state.speedIdx = (state.speedIdx + 1) % SPEEDS.length;
    updateAll();
    toast('Скорость времени ×' + SPEEDS[state.speedIdx], 900);
  }

  function cycleAssist() {
    if (state.mode === 'flying') { toast('Подсказку меняют до запуска', 1500); return; }
    state.assistIdx = (state.assistIdx + 1) % ASSIST.length;
    store.assist[M.id] = state.assistIdx; saveStore();
    state.predDirty = true;
    updateAssistUi();
    toast('Подсказка: ' + ASSIST[state.assistIdx].label + ' · очки ×' + ASSIST[state.assistIdx].mult, 1600);
  }

  function updateAssistUi() {
    const a = ASSIST[state.assistIdx];
    elAssistLabel.textContent = a.label;
    elAssistMult.textContent = 'очки ×' + a.mult;
  }

  function stepLive() {
    const s = state.ship;
    stepBody(s, DT);
    state.time = s.t;
    state.distance += Math.hypot(s.x - s.px, s.y - s.py);
    const n = state.trail.length;
    if (n < 2 || Math.hypot(s.x - state.trail[n - 2], s.y - state.trail[n - 1]) > TRAIL_STEP) {
      state.trail.push(s.x, s.y);
      if (state.trail.length > TRAIL_MAX * 2) state.trail.splice(0, 2);
    }
    const o = checkBody(s);
    if (o) finish(o);
  }

  function finish(o) {
    if (state.mode !== 'flying') return;
    const s = state.ship;
    state.mode = o.kind;
    state.paused = false;
    const r = {
      kind: o.kind, code: o.code, speed: o.speed || 0,
      time: state.time, dist: state.distance, dv: state.dv,
      minMoon: s.minMoon, stars: 0, score: null, newRecord: false,
    };
    state.result = r;

    if (o.kind === 'success') {
      r.stars = starsFor(state.dv);
      r.score = computeScore(state.time, state.dv);
      const prev = store.missions[M.id];
      if (!prev || r.score.total > prev.score) r.newRecord = true;
      store.missions[M.id] = {
        stars: Math.max(prev ? prev.stars : 0, r.stars),
        score: Math.max(prev ? prev.score : 0, r.score.total),
        time: prev ? Math.min(prev.time, state.time) : state.time,
        dv: prev ? Math.min(prev.dv, state.dv) : state.dv,
      };
      saveStore();
      spawnConfetti(s.x, s.y);
      sfx.success(); buzz([40, 60, 40, 60, 90]);
      setStatus('Успех! ' + '★'.repeat(r.stars), 'success');
    } else {
      if (o.code === 'earth' || o.code === 'sat') {
        spawnExplosion(s.x, s.y);
        state.shake = 0.5;
        sfx.fail(); buzz(200);
      } else {
        sfx.lost(); buzz(80);
      }
      setStatus('Неудача: ' + failTitle(o.code), 'fail');
    }
    updateAll();
    setTimeout(() => { if (state.result === r) showResult(); }, o.kind === 'success' ? 700 : 600);
  }

  function failTitle(code) {
    switch (code) {
      case 'earth': return 'столкновение с Землёй';
      case 'sat': return 'столкновение со спутником';
      case 'bounds': return 'выход за границу карты';
      case 'time': return 'истекло время полёта';
      case 'fast': return 'слишком быстрый вход';
      default: return 'полёт прерван';
    }
  }

  function failHint(r) {
    switch (r.code) {
      case 'earth': return 'Аппарат вернулся и упал на Землю — не хватило скорости. Увеличьте силу импульса (обычно нужно от 8.5).';
      case 'sat': return 'Аппарат столкнулся со спутником. Спутники всё время движутся: чуть измените силу или угол — и вы разминётесь.';
      case 'bounds': return 'Аппарат улетел за край карты. Уменьшите силу или поправьте угол, а в полёте скорректируйте курс.';
      case 'time': return 'Время полёта вышло, а аппарат так и не попал в зону. Увеличьте силу, чтобы долететь быстрее.';
      case 'fast': return `Вход в зону на скорости ${r.speed.toFixed(2)}, а можно не больше ${M.vmax.toFixed(1)}. Притормозите заранее: «Тормоз» и «Дать импульс» до входа в зону.`;
      default: return 'Попробуйте ещё раз.';
    }
  }

  // =====================================================================
  //  ЧАСТИЦЫ
  // =====================================================================
  function spawnExhaust(x, y, bvx, bvy, power) {
    const len = Math.hypot(bvx, bvy) || 1;
    const nx = -bvx / len, ny = -bvy / len;
    const count = clamp(Math.floor(10 + power * 6), 10, 30);
    const speedScale = 6 + power * 3;
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 0.9;
      const cs = Math.cos(spread), sn = Math.sin(spread);
      const sp = speedScale * (0.5 + Math.random());
      state.particles.push({
        x, y, vx: (nx * cs - ny * sn) * sp, vy: (nx * sn + ny * cs) * sp,
        life: 0.7 + Math.random() * 0.5, maxLife: 1.2, r: 1.2 + Math.random() * 1.6,
        c: [255, 190, 100],
      });
    }
  }

  function spawnExplosion(x, y) {
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * TAU, sp = 4 + Math.random() * 22;
      state.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.6 + Math.random() * 0.9, maxLife: 1.5, r: 1.2 + Math.random() * 2.6,
        c: Math.random() < 0.5 ? [255, 150, 70] : [255, 90, 90],
      });
    }
  }

  function spawnConfetti(x, y) {
    const cols = [[255, 209, 102], [90, 220, 150], [120, 190, 255], [255, 255, 255]];
    for (let i = 0; i < 80; i++) {
      const a = Math.random() * TAU, sp = 6 + Math.random() * 22;
      state.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 1 + Math.random() * 1.2, maxLife: 2.2, r: 1 + Math.random() * 1.6,
        c: cols[i % cols.length],
      });
    }
  }

  function updateParticles(dt) {
    if (!state.particles.length) return;
    const out = [];
    for (const p of state.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.95; p.vy *= 0.95;
      out.push(p);
    }
    state.particles = out;
  }

  // =====================================================================
  //  ОТРИСОВКА
  // =====================================================================
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    view.dpr = dpr; view.w = w; view.h = h;

    // Резерв сверху под HUD, чтобы Земля и Луна не оказывались под панелями
    let top = 0;
    if (app.dataset.ui !== 'hidden') {
      const hr = hudEl.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      const hudBottom = hr.bottom - sr.top + 6;
      if (hudBottom > h * 0.3) top = clamp(hudBottom, 0, h * 0.6);
    }
    const v = M.view;
    const bw = (v.x1 - v.x0) * 1.06, bh = (v.y1 - v.y0) * 1.06;
    const availH = Math.max(40, h - top);
    view.baseScale = Math.max(0.01, Math.min(w / bw, availH / bh));
    view.scale = view.baseScale * view.zoom;
    view.midX = (v.x0 + v.x1) / 2;
    view.midY = (v.y0 + v.y1) / 2;
    view.cx = w / 2;
    view.cy = top + availH / 2;
  }

  function applyZoom(z) {
    view.zoom = clamp(z, 0.5, 4);
    if (view.zoom <= 1) { view.px = 0; view.py = 0; }
    resize();
  }

  function toScreen(x, y) {
    return {
      x: view.cx + view.px + (x - view.midX) * view.scale,
      y: view.cy + view.py - (y - view.midY) * view.scale,
    };
  }
  function toWorld(sx, sy) {
    return {
      x: (sx - view.cx - view.px) / view.scale + view.midX,
      y: -(sy - view.cy - view.py) / view.scale + view.midY,
    };
  }

  const STARS = (() => {
    const arr = [];
    for (let i = 0; i < 170; i++) {
      arr.push({
        a: (i * 0.6180339887) % 1, b: (i * 0.7548776662) % 1,
        r: i % 6 === 0 ? 1.6 : 1.0, tw: (i * 1.7) % TAU,
      });
    }
    return arr;
  })();

  function drawStars(w, h, t) {
    for (const s of STARS) {
      const al = 0.22 + 0.2 * Math.sin(t * 0.8 + s.tw);
      ctx.fillStyle = `rgba(200, 220, 255, ${al.toFixed(3)})`;
      ctx.fillRect(s.a * w, s.b * h, s.r, s.r);
    }
  }

  const ISLANDS = [
    [-0.35, 0.10, 0.28, 0.18, 0.4, 'rgba(110, 190, 120, 0.9)'],
    [-0.10, -0.30, 0.20, 0.14, -0.5, 'rgba(160, 210, 120, 0.9)'],
    [0.30, 0.25, 0.30, 0.16, 0.2, 'rgba(90, 170, 100, 0.9)'],
    [0.40, -0.20, 0.16, 0.10, -0.3, 'rgba(190, 220, 140, 0.85)'],
    [0.05, 0.40, 0.18, 0.10, 0.7, 'rgba(120, 200, 130, 0.85)'],
    [-0.45, -0.35, 0.10, 0.07, 0.1, 'rgba(200, 220, 160, 0.8)'],
    [0.55, 0.05, 0.09, 0.06, -0.2, 'rgba(160, 210, 120, 0.85)'],
    [-0.20, 0.35, 0.08, 0.05, 0.0, 'rgba(200, 220, 160, 0.85)'],
  ];

  function drawEarth(x, y, r) {
    let g = ctx.createRadialGradient(x, y, r * 0.9, x, y, r * 1.6);
    g.addColorStop(0, 'rgba(120, 180, 255, 0.45)');
    g.addColorStop(0.6, 'rgba(80, 140, 255, 0.12)');
    g.addColorStop(1, 'rgba(80, 140, 255, 0)');
    ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, TAU); ctx.fillStyle = g; ctx.fill();

    g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.15, x, y, r);
    g.addColorStop(0, '#6fb6ff'); g.addColorStop(0.7, '#2a68c8'); g.addColorStop(1, '#123a72');
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = g; ctx.fill();

    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
    for (const [cx, cy, rx, ry, rot, color] of ISLANDS) {
      ctx.beginPath();
      ctx.ellipse(x + cx * r, y + cy * r, rx * r, ry * r, rot, 0, TAU);
      ctx.fillStyle = color; ctx.fill();
    }
    const shade = ctx.createRadialGradient(x + r * 0.5, y + r * 0.5, r * 0.4, x, y, r);
    shade.addColorStop(0, 'rgba(0, 0, 0, 0)'); shade.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = shade; ctx.fill();
    ctx.restore();
  }

  const CRATERS = [[-0.35, -0.15, 0.22], [0.2, 0.25, 0.16], [0.35, -0.3, 0.12], [-0.1, 0.4, 0.10], [0.05, -0.45, 0.09], [-0.5, 0.25, 0.08]];
  function drawMoon(x, y, r) {
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.2, x, y, r);
    g.addColorStop(0, '#f2f2f2'); g.addColorStop(0.7, '#b9b9b9'); g.addColorStop(1, '#6f6f6f');
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
    for (const [cx, cy, cr] of CRATERS) {
      ctx.beginPath(); ctx.arc(x + cx * r, y + cy * r, cr * r, 0, TAU);
      ctx.fillStyle = 'rgba(90, 90, 90, 0.55)'; ctx.fill();
      ctx.beginPath(); ctx.arc(x + cx * r - cr * r * 0.2, y + cy * r - cr * r * 0.2, cr * r * 0.7, 0, TAU);
      ctx.fillStyle = 'rgba(220, 220, 220, 0.35)'; ctx.fill();
    }
    ctx.restore();
  }

  function drawZone(x, y, r, t) {
    const pulse = 0.55 + 0.25 * Math.sin(t * 3);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    ctx.strokeStyle = `rgba(120, 220, 160, ${pulse})`;
    ctx.setLineDash([6, 6]); ctx.lineWidth = 1.8; ctx.stroke(); ctx.setLineDash([]);
    const g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 1.15);
    g.addColorStop(0, 'rgba(120, 220, 160, 0)');
    g.addColorStop(0.7, `rgba(120, 220, 160, ${0.10 + 0.05 * Math.sin(t * 3)})`);
    g.addColorStop(1, 'rgba(120, 220, 160, 0)');
    ctx.beginPath(); ctx.arc(x, y, r * 1.15, 0, TAU); ctx.fillStyle = g; ctx.fill();
  }

  function drawSat(x, y, size, rot) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    const s = size;
    ctx.fillStyle = 'rgba(80, 140, 230, 0.9)';
    ctx.fillRect(-s * 1.15, -s * 0.28, s * 0.8, s * 0.56);
    ctx.fillRect(s * 0.35, -s * 0.28, s * 0.8, s * 0.56);
    ctx.fillStyle = '#d7dde8';
    ctx.fillRect(-s * 0.4, -s * 0.4, s * 0.8, s * 0.8);
    ctx.fillStyle = '#ff6a6a';
    ctx.fillRect(-s * 0.12, -s * 0.12, s * 0.24, s * 0.24);
    ctx.restore();
  }

  function strokePath(pts, dash, color, lw) {
    if (pts.length < 4) return;
    ctx.beginPath();
    const p0 = toScreen(pts[0], pts[1]);
    ctx.moveTo(p0.x, p0.y);
    for (let i = 2; i < pts.length; i += 2) {
      const p = toScreen(pts[i], pts[i + 1]);
      ctx.lineTo(p.x, p.y);
    }
    ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke(); ctx.setLineDash([]);
  }

  function drawTrail() {
    const t = state.trail;
    const total = t.length / 2;
    if (total < 2) return;
    const CH = 28;
    const per = Math.max(2, Math.ceil(total / CH));
    for (let k = 0; k * per < total - 1; k++) {
      const a = k * per, b = Math.min(total - 1, (k + 1) * per);
      const age = b / total;
      ctx.beginPath();
      let p = toScreen(t[a * 2], t[a * 2 + 1]);
      ctx.moveTo(p.x, p.y);
      for (let i = a + 1; i <= b; i++) { p = toScreen(t[i * 2], t[i * 2 + 1]); ctx.lineTo(p.x, p.y); }
      ctx.strokeStyle = `rgba(90, 170, 255, ${(0.15 + 0.75 * age).toFixed(2)})`;
      ctx.lineWidth = 1.2 + 1.0 * age;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  function endColor(end) {
    if (!end) return 'rgba(130, 190, 255, 0.85)';
    return end.kind === 'success' ? 'rgba(80, 230, 140, 0.95)' : 'rgba(255, 120, 135, 0.9)';
  }

  function drawPrediction(pred, bright) {
    if (!pred) return;
    const col = bright ? endColor(pred.end) : 'rgba(170, 185, 210, 0.5)';
    strokePath(pred.pts, [3, 6], col, bright ? 2 : 1.3);
    if (!bright) return;
    const e = pred.end;
    if (e) {
      const p = toScreen(e.x, e.y);
      ctx.strokeStyle = col; ctx.lineWidth = 2;
      if (e.kind === 'success') {
        ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, TAU); ctx.stroke();
      } else if (e.code === 'earth' || e.code === 'sat') {
        ctx.beginPath(); ctx.moveTo(p.x - 6, p.y - 6); ctx.lineTo(p.x + 6, p.y + 6);
        ctx.moveTo(p.x + 6, p.y - 6); ctx.lineTo(p.x - 6, p.y + 6); ctx.stroke();
      }
    }
    // Ближайшее сближение с Луной (для промахов при полной подсказке)
    if (ASSIST[state.assistIdx].id === 'full' && (!e || e.kind !== 'success') && pred.best) {
      const b = pred.best;
      const p = toScreen(b.x, b.y), m = toScreen(b.mx, b.my);
      ctx.setLineDash([2, 4]); ctx.strokeStyle = 'rgba(255, 190, 100, 0.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(m.x, m.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, TAU); ctx.fillStyle = 'rgba(255, 190, 100, 0.95)'; ctx.fill();
      const miss = Math.max(0, pred.minMoon - M.zone);
      ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255, 210, 150, 0.95)';
      ctx.fillText('мимо на ' + miss.toFixed(1), p.x + 7, p.y + (b.y < b.my ? 14 : -7));
    }
  }

  function drawArrow(x, y, dx, dy, len, color, lw) {
    const l = Math.hypot(dx, dy) || 1;
    const nx = dx / l, ny = dy / l;
    const tx = x + nx * len, ty = y + ny * len;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - nx * 8 - ny * 4, ty - ny * 8 + nx * 4);
    ctx.lineTo(tx - nx * 8 + ny * 4, ty - ny * 8 - nx * 4);
    ctx.closePath(); ctx.fill();
  }

  function drawShip(x, y, r, dirx, diry, glow) {
    let g = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 3.2);
    g.addColorStop(0, `rgba(255, 220, 130, ${glow})`); g.addColorStop(1, 'rgba(255, 220, 130, 0)');
    ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, TAU); ctx.fillStyle = g; ctx.fill();
    const ang = Math.atan2(-diry, dirx);     // экранный угол (y вниз)
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(r * 1.5, 0);
    ctx.lineTo(-r * 1.0, r * 0.95);
    ctx.lineTo(-r * 0.45, 0);
    ctx.lineTo(-r * 1.0, -r * 0.95);
    ctx.closePath();
    ctx.fillStyle = '#ffe08a'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }

  function drawScaleBar(h) {
    const units = 20, pxLen = units * view.scale, x0 = 14, y0 = h - 16;
    ctx.strokeStyle = 'rgba(160, 190, 230, 0.7)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0); ctx.lineTo(x0 + pxLen, y0);
    ctx.moveTo(x0, y0 - 4); ctx.lineTo(x0, y0 + 4);
    ctx.moveTo(x0 + pxLen, y0 - 4); ctx.lineTo(x0 + pxLen, y0 + 4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(200, 220, 245, 0.85)'; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`${units} ${DIST_UNIT_LABEL}`, x0 + 4, y0 - 7);
  }

  function label(text, x, y, color, align = 'center', size = 11) {
    ctx.font = `${size}px system-ui, sans-serif`; ctx.textAlign = align;
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  }

  function draw(ts) {
    const t = ts / 1000;
    const w = view.w, h = view.h;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.fillStyle = '#05070f'; ctx.fillRect(0, 0, w, h);
    drawStars(w, h, t);

    ctx.save();
    if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake * 14, (Math.random() - 0.5) * state.shake * 14);

    const eS = toScreen(WORLD.earth.x, WORLD.earth.y);
    const earthPx = Math.max(2, WORLD.earth.r * view.scale);

    // граница карты
    ctx.beginPath(); ctx.arc(eS.x, eS.y, MAP_BOUND * view.scale, 0, TAU);
    ctx.strokeStyle = 'rgba(255, 120, 140, 0.2)'; ctx.setLineDash([4, 8]); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);

    // стартовая орбита
    ctx.beginPath(); ctx.arc(eS.x, eS.y, WORLD.startAlt * view.scale, 0, TAU);
    ctx.strokeStyle = 'rgba(150, 190, 255, 0.22)'; ctx.setLineDash([2, 5]); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);

    // орбиты спутников
    for (const s of M.sats) {
      ctx.beginPath(); ctx.arc(eS.x, eS.y, s.r * view.scale, 0, TAU);
      ctx.strokeStyle = 'rgba(160, 175, 210, 0.13)'; ctx.setLineDash([3, 7]); ctx.stroke(); ctx.setLineDash([]);
    }
    // путь движущейся Луны
    if (M.omega) {
      ctx.beginPath();
      ctx.arc(eS.x, eS.y, WORLD.moon.orbitR * view.scale, 0, -M.omega * M.limit, true);
      ctx.strokeStyle = 'rgba(200, 210, 230, 0.2)'; ctx.setLineDash([3, 6]); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
    }

    drawEarth(eS.x, eS.y, earthPx);

    const m = moonAt(state.time);
    const mS = toScreen(m.x, m.y);
    const moonPx = Math.max(2, WORLD.moon.r * view.scale);
    drawMoon(mS.x, mS.y, moonPx);
    drawZone(mS.x, mS.y, Math.max(2, M.zone * view.scale), t);

    for (const s of M.sats) {
      satAt(s, state.time, _s);
      const p = toScreen(_s.x, _s.y);
      drawSat(p.x, p.y, Math.max(3, s.size * view.scale), s.phase + s.w * state.time + Math.PI / 2);
    }

    // прошлая попытка
    if (state.ghost.length > 4 && state.mode !== 'flying') strokePath(state.ghost, [2, 5], 'rgba(180, 190, 215, 0.3)', 1.3);

    drawTrail();

    // подсказка траектории
    if (state.mode === 'ready' || state.mode === 'flying') {
      if (state.predDirty) recomputePrediction();
      if (state.mode === 'flying') {
        drawPrediction(state.pred, !state.predWhatIf);
        drawPrediction(state.predWhatIf, true);
      } else {
        drawPrediction(state.pred, true);
      }
    }

    // частицы
    for (const p of state.particles) {
      const s = toScreen(p.x, p.y);
      const al = clamp(p.life / p.maxLife, 0, 1);
      const rr = p.r * 3;
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rr);
      g.addColorStop(0, `rgba(${p.c[0]}, ${p.c[1]}, ${p.c[2]}, ${(0.85 * al).toFixed(2)})`);
      g.addColorStop(1, `rgba(${p.c[0]}, ${p.c[1]}, ${p.c[2]}, 0)`);
      ctx.beginPath(); ctx.arc(s.x, s.y, rr, 0, TAU); ctx.fillStyle = g; ctx.fill();
    }

    // аппарат
    const ship = state.ship;
    const sS = toScreen(ship.x, ship.y);
    const sR = clamp(0.9 * view.scale, 4, 11);
    const hidden = state.mode === 'fail' && state.result && (state.result.code === 'earth' || state.result.code === 'sat');
    if (!hidden) {
      if (state.mode === 'ready') {
        const p = launchParams();
        const rad = p.angle * DEG;
        const dx = Math.cos(rad), dy = -Math.sin(rad);
        // пульсирующее кольцо — «потяни меня»
        const pr = sR * (3.2 + 0.5 * Math.sin(t * 3));
        ctx.beginPath(); ctx.arc(sS.x, sS.y, pr, 0, TAU);
        ctx.strokeStyle = 'rgba(255, 224, 138, 0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
        drawArrow(sS.x, sS.y, dx, -dy, 18 + p.power * 3.2, 'rgba(255, 210, 110, 0.9)', 1.8);
        drawShip(sS.x, sS.y, sR, dx, dy, 0.55);
      } else {
        const sp = Math.hypot(ship.vx, ship.vy);
        drawShip(sS.x, sS.y, sR, sp > 1e-6 ? ship.vx : 1, sp > 1e-6 ? ship.vy : 0, 0.55);
        if (state.mode === 'flying') {
          const rad = parseFloat(burnDirInput.value) * DEG;
          const bp = parseFloat(burnPowerInput.value);
          if (state.dv < M.budget - 1e-6 && bp > 0) {
            drawArrow(sS.x, sS.y, Math.cos(rad), -Math.sin(rad), 16 + bp * 22, 'rgba(110, 235, 160, 0.9)', 2);
          }
        }
      }
    }

    // перетаскивание — линия от аппарата к пальцу
    if (aimDrag && aimDrag.active) {
      ctx.beginPath(); ctx.moveTo(sS.x, sS.y); ctx.lineTo(aimDrag.x, aimDrag.y);
      ctx.strokeStyle = 'rgba(255, 224, 138, 0.5)'; ctx.setLineDash([2, 4]); ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(aimDrag.x, aimDrag.y, 9, 0, TAU);
      ctx.strokeStyle = 'rgba(255, 224, 138, 0.85)'; ctx.lineWidth = 1.5; ctx.stroke();
    }

    // аппарат за краем экрана — указатель
    if (state.mode === 'flying' && (sS.x < 0 || sS.x > w || sS.y < 0 || sS.y > h)) {
      const ex = clamp(sS.x, 12, w - 12), ey = clamp(sS.y, 12, h - 12);
      const ang = Math.atan2(sS.y - ey, sS.x - ex);
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-6, 6); ctx.lineTo(-6, -6); ctx.closePath();
      ctx.fillStyle = '#ffe08a'; ctx.fill(); ctx.restore();
    }

    ctx.restore();

    // подписи
    if (view.scale > 1.2) {
      label('Земля', eS.x, eS.y - earthPx * 1.75 - 6, 'rgba(160, 190, 235, 0.9)');
      const zr = M.zone * view.scale;
      label('Луна', mS.x, mS.y - zr - 6, 'rgba(200, 210, 230, 0.9)');
      label(M.vmax ? `цель · скорость ≤ ${M.vmax.toFixed(1)}` : 'цель', mS.x, mS.y + zr + 14, 'rgba(120, 225, 165, 0.95)');
    }
    if (app.dataset.ui !== 'hidden') drawScaleBar(h);
  }

  // =====================================================================
  //  ИНТЕРФЕЙС
  // =====================================================================
  function syncSliders() {
    vPower.textContent = parseFloat(powerInput.value).toFixed(2);
    vAngle.textContent = parseFloat(angleInput.value).toFixed(1) + '°';
    vBurnPower.textContent = parseFloat(burnPowerInput.value).toFixed(2);
    vBurnDir.textContent = burnDirInput.value + '°';
  }

  function updateBurnButton() {
    const flying = state.mode === 'flying';
    const hasBudget = state.dv < M.budget - 1e-6;
    const power = parseFloat(burnPowerInput.value);
    btnBurn.disabled = !(flying && hasBudget && power > 0);
  }

  function updateHud() {
    const s = state.ship;
    elTime.textContent = state.time.toFixed(1) + ' с';
    elSpeed.textContent = Math.hypot(s.vx, s.vy).toFixed(2);
    const m = moonAt(state.time);
    const toZone = Math.max(0, Math.hypot(s.x - m.x, s.y - m.y) - M.zone);
    elMoon.textContent = toZone.toFixed(1);
    elDist.textContent = state.distance.toFixed(1);
    elDv.textContent = state.dv.toFixed(2) + ' / ' + M.budget.toFixed(2);
    const rem = Math.max(0, M.budget - state.dv);
    const frac = rem / M.budget;
    elFuel.style.width = (frac * 100).toFixed(0) + '%';
    elFuel.className = frac <= 0.0005 ? 'empty' : (frac < 0.35 ? 'low' : '');
    dvBudgetHint.textContent = `осталось ${rem.toFixed(2)}`;
  }

  function updatePhase() {
    const flying = state.mode === 'flying';
    app.dataset.phase = flying ? 'flying' : 'ready';
    btnPause.textContent = state.paused ? '▶ Дальше' : '⏸ Пауза';
    btnSpeed.textContent = '×' + SPEEDS[state.speedIdx];
    btnAssist.disabled = flying;
    btnLaunch.firstChild.textContent = (state.mode === 'success' || state.mode === 'fail') ? 'Ещё запуск ' : 'Запуск ';
    elKeyHint.textContent = flying
      ? 'Клавиши: ←/→ курс, ↑/↓ сила импульса, Пробел — импульс, P — пауза, S — скорость.'
      : 'Клавиши: ←/→ сила, ↑/↓ угол (Shift — точнее), Пробел — запуск, A — подсказка, H — помощь.';
  }

  function updateAll() {
    updateHud(); updatePhase(); updateBurnButton();
    btnSound.textContent = store.sound ? '🔊' : '🔇';
    btnSound.classList.toggle('off', !store.sound);
  }

  function applyUiPrefs() {
    app.dataset.ui = store.uiHidden ? 'hidden' : 'shown';
    hudEl.classList.toggle('collapsed', !!store.hudCollapsed);
    btnShowUi.classList.toggle('hidden', !store.uiHidden);
    resize();
  }

  // ----- оверлеи -----
  const overlays = [menuEl, helpEl, resultEl];
  function showOverlay(el) { el.classList.remove('hidden'); }
  function hideOverlay(el) { el.classList.add('hidden'); }
  function overlayOpen() { return overlays.some((o) => !o.classList.contains('hidden')); }
  function topOverlay() { for (let i = overlays.length - 1; i >= 0; i--) if (!overlays[i].classList.contains('hidden')) return overlays[i]; return null; }

  function openMenu() {
    if (state.mode === 'flying') togglePause(true);
    hideOverlay(resultEl);
    renderMenu();
    showOverlay(menuEl);
  }
  function openHelp() {
    if (state.mode === 'flying') togglePause(true);
    showOverlay(helpEl);
    helpEl.scrollTop = 0;
  }

  function starsHtml(n, total = 3) {
    return '★'.repeat(n) + '<span class="dim">' + '★'.repeat(total - n) + '</span>';
  }

  function renderMenu() {
    const list = $('mission-list');
    list.innerHTML = '';
    let totalStars = 0, totalScore = 0;
    MISSIONS.forEach((m, i) => {
      const p = store.missions[m.id];
      if (p) { totalStars += p.stars; totalScore += p.score; }
      const ok = isUnlocked(i);
      const btn = document.createElement('button');
      btn.className = 'mission' + (i === mi ? ' current' : '');
      btn.disabled = !ok;
      btn.innerHTML =
        `<span class="m-num">${ok ? i + 1 : '🔒'}</span>` +
        `<span class="m-name">${m.name}</span>` +
        `<span class="m-stars">${starsHtml(p ? p.stars : 0)}</span>` +
        `<span class="m-brief">${m.brief}<br><span class="m-best">${starCriteriaText(m)}${p ? ' · рекорд ' + p.score : ''}</span></span>`;
      btn.addEventListener('click', () => { sfx.click(); hideOverlay(menuEl); loadMission(i); });
      list.appendChild(btn);
    });
    $('menu-summary').innerHTML = `Звёзд: <b>${totalStars} / ${MISSIONS.length * 3}</b> · Очков за рекорды: <b>${totalScore}</b>` +
      (isUnlocked(1) ? '' : ' · Пройдите миссию 1, чтобы открыть следующую');
  }

  function showResult() {
    const r = state.result; if (!r) return;
    const ok = r.kind === 'success';
    resultCard.classList.remove('success', 'fail');
    resultCard.classList.add(ok ? 'success' : 'fail');
    $('result-title').textContent = ok ? 'Успех!' : 'Неудача';
    $('r-time').textContent = r.time.toFixed(2) + ' с';
    $('r-dist').textContent = r.dist.toFixed(1) + ' ' + DIST_UNIT_LABEL;
    $('r-dv').textContent = `${r.dv.toFixed(2)} из ${M.budget.toFixed(2)}`;
    const missRow = $('r-miss-row');
    const starsEl = $('result-stars');
    const scoreEl = $('r-score');
    const hintEl = $('r-star-hint');
    if (ok) {
      $('result-subtitle').textContent = `Аппарат достиг Луны${M.vmax ? ' на скорости ' + r.speed.toFixed(2) : ''}.`;
      missRow.classList.add('hidden');
      starsEl.innerHTML = '';
      for (let i = 0; i < 3; i++) {
        const sp = document.createElement('span');
        sp.textContent = '★';
        if (i < r.stars) { sp.className = 'pop'; sp.style.animationDelay = (0.15 + i * 0.18) + 's'; setTimeout(() => sfx.star(i), 150 + i * 180); }
        else sp.className = 'dim';
        starsEl.appendChild(sp);
      }
      const sc = r.score;
      scoreEl.innerHTML =
        `<div class="row"><span>Долёт до Луны</span><span>+${sc.base}</span></div>` +
        `<div class="row"><span>Остаток топлива</span><span>+${sc.fuel}</span></div>` +
        `<div class="row"><span>Скорость полёта</span><span>+${sc.speed}</span></div>` +
        `<div class="row"><span>Подсказка «${ASSIST[state.assistIdx].label}»</span><span>×${sc.mult}</span></div>` +
        `<div class="row total"><span>Очки</span><span>${sc.total}</span></div>`;
      scoreEl.classList.remove('hidden');
      const next = [];
      if (r.stars < 2) next.push(`★★: ΔV ≤ ${M.star2}`);
      if (r.stars < 3) next.push(M.star3 <= 0.06 ? '★★★: пройти без коррекций' : `★★★: ΔV ≤ ${M.star3}`);
      hintEl.textContent = next.length ? 'Как получить больше звёзд — ' + next.join('; ') + '.' : 'Максимум звёзд! Попробуйте выключить подсказку ради множителя очков.';
    } else {
      $('result-subtitle').textContent = failTitle(r.code).replace(/^./, (c) => c.toUpperCase()) + '. ' + failHint(r);
      starsEl.innerHTML = '';
      scoreEl.classList.add('hidden');
      const miss = Math.max(0, r.minMoon - M.zone);
      missRow.classList.remove('hidden');
      $('r-miss').textContent = r.code === 'fast' ? '—' : `мимо зоны на ${miss.toFixed(1)} ${DIST_UNIT_LABEL}`;
      hintEl.textContent = '';
    }
    $('result-new-record').classList.toggle('hidden', !r.newRecord);
    const hasNext = ok && mi + 1 < MISSIONS.length;
    $('next').classList.toggle('hidden', !hasNext);
    showOverlay(resultEl);
  }

  // ----- звук / HUD / интерфейс -----
  btnSound.addEventListener('click', () => { store.sound = !store.sound; saveStore(); updateAll(); if (store.sound) sfx.click(); });
  btnHelp.addEventListener('click', () => { sfx.click(); openHelp(); });
  btnChip.addEventListener('click', () => { sfx.click(); openMenu(); });
  btnToggleHud.addEventListener('click', () => { store.hudCollapsed = !store.hudCollapsed; saveStore(); applyUiPrefs(); });
  btnToggleUi.addEventListener('click', () => { store.uiHidden = true; saveStore(); applyUiPrefs(); toast('Интерфейс скрыт. Вернуть — значок ⛶ или клавиша F', 2400); });
  btnShowUi.addEventListener('click', () => { store.uiHidden = false; saveStore(); applyUiPrefs(); });

  btnZoomIn.addEventListener('click', () => applyZoom(view.zoom * 1.25));
  btnZoomOut.addEventListener('click', () => applyZoom(view.zoom / 1.25));
  btnZoomReset.addEventListener('click', () => { view.px = 0; view.py = 0; applyZoom(1); });

  elStatus.addEventListener('click', () => { if (state.result && resultEl.classList.contains('hidden')) showResult(); });

  $('menu-close').addEventListener('click', () => hideOverlay(menuEl));
  $('menu-help').addEventListener('click', openHelp);
  $('menu-reset').addEventListener('click', () => {
    let ok = false;
    try { ok = confirm('Сбросить весь прогресс и рекорды?'); } catch { ok = false; }
    if (!ok) return;
    store.missions = {}; saveStore(); renderMenu(); loadMission(0);
    toast('Прогресс сброшен');
  });
  function closeHelp() {
    hideOverlay(helpEl);
    if (!store.helpSeen) { store.helpSeen = true; saveStore(); }
  }
  $('help-close').addEventListener('click', closeHelp);
  $('help-ok').addEventListener('click', () => { closeHelp(); hideOverlay(menuEl); });

  $('again').addEventListener('click', () => { hideOverlay(resultEl); resetShip(); });
  $('next').addEventListener('click', () => { hideOverlay(resultEl); loadMission(mi + 1); });
  $('result-menu').addEventListener('click', () => { hideOverlay(resultEl); openMenu(); });
  $('result-view').addEventListener('click', () => hideOverlay(resultEl));

  // ----- элементы управления -----
  function onLaunchParamsChanged() {
    syncSliders();
    if (state.mode === 'success' || state.mode === 'fail') resetShip();
    state.predDirty = true;
  }
  powerInput.addEventListener('input', onLaunchParamsChanged);
  angleInput.addEventListener('input', onLaunchParamsChanged);
  burnPowerInput.addEventListener('input', () => { syncSliders(); updateBurnButton(); state.predDirty = true; });
  burnDirInput.addEventListener('input', () => { syncSliders(); state.predDirty = true; });

  const STEPS = { 'power': 0.05, 'angle': 0.2, 'burn-power': 0.05, 'burn-dir': 5 };
  function nudge(input, delta) {
    const min = parseFloat(input.min), max = parseFloat(input.max);
    let v = parseFloat(input.value) + delta;
    if (input.id === 'burn-dir') { if (v > 180) v -= 360; if (v < -180) v += 360; }
    v = clamp(v, min, max);
    input.value = (Math.round(v * 1000) / 1000).toString();
    input.dispatchEvent(new Event('input'));
  }
  // кнопки −/+ с автоповтором при удержании
  document.querySelectorAll('.step').forEach((btn) => {
    const input = $(btn.dataset.target);
    const dir = parseInt(btn.dataset.dir, 10);
    let timer = 0, interval = 0;
    const stop = () => { clearTimeout(timer); clearInterval(interval); };
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      nudge(input, dir * STEPS[btn.dataset.target]);
      timer = setTimeout(() => { interval = setInterval(() => nudge(input, dir * STEPS[btn.dataset.target]), 60); }, 380);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, stop));
    btn.addEventListener('keydown', (e) => { if (e.key === 'Enter') nudge(input, dir * STEPS[btn.dataset.target]); });
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
  });
  // Направление импульса относительно текущего движения
  function applyPreset(kind) {
    if (state.mode !== 'flying') return;
    const s = state.ship;
    const base = Math.atan2(s.vy, s.vx) / DEG;
    const off = { forward: 0, back: 180, left: 90, right: -90 }[kind];
    if (off === undefined) return;
    let d = Math.round(base + off);
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    burnDirInput.value = d;
    burnDirInput.dispatchEvent(new Event('input'));
    sfx.click();
  }

  btnLaunch.addEventListener('click', launch);
  btnBurn.addEventListener('click', burn);
  btnPause.addEventListener('click', () => togglePause());
  btnSpeed.addEventListener('click', cycleSpeed);
  btnAssist.addEventListener('click', cycleAssist);
  btnReset.addEventListener('click', () => { resetShip(); setStatus('Готов к запуску'); });

  // ----- клавиатура -----
  function primaryAction() { if (state.mode === 'flying') burn(); else launch(); }

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && !overlayOpen()) e.preventDefault();   // чтобы пробел не «нажимал» кнопку второй раз
  });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') {
      const o = topOverlay();
      if (o === helpEl) closeHelp();
      else if (o) hideOverlay(o);
      else if (state.mode === 'flying') togglePause();
      return;
    }
    if (overlayOpen()) return;
    const flying = state.mode === 'flying';
    const fine = e.shiftKey;
    let handled = true;
    switch (e.code) {
      case 'Space': if (!e.repeat) primaryAction(); break;
      case 'Enter': if (e.target && e.target.tagName === 'BUTTON') { handled = false; break; } if (!e.repeat) primaryAction(); break;
      case 'ArrowLeft':
        if (flying) nudge(burnDirInput, fine ? 1 : 5); else nudge(powerInput, fine ? -0.01 : -0.05); break;
      case 'ArrowRight':
        if (flying) nudge(burnDirInput, fine ? -1 : -5); else nudge(powerInput, fine ? 0.01 : 0.05); break;
      case 'ArrowUp':
        if (flying) nudge(burnPowerInput, fine ? 0.01 : 0.05); else nudge(angleInput, fine ? -0.1 : -0.5); break;
      case 'ArrowDown':
        if (flying) nudge(burnPowerInput, fine ? -0.01 : -0.05); else nudge(angleInput, fine ? 0.1 : 0.5); break;
      case 'KeyB': burn(); break;
      case 'KeyP': togglePause(); break;
      case 'KeyR': resetShip(); setStatus('Готов к запуску'); break;
      case 'KeyS': if (flying) cycleSpeed(); break;
      case 'KeyA': cycleAssist(); break;
      case 'KeyM': openMenu(); break;
      case 'KeyH': openHelp(); break;
      case 'KeyZ': btnSound.click(); break;
      case 'KeyF': if (store.uiHidden) btnShowUi.click(); else btnToggleUi.click(); break;
      case 'Equal': case 'NumpadAdd': applyZoom(view.zoom * 1.25); break;
      case 'Minus': case 'NumpadSubtract': applyZoom(view.zoom / 1.25); break;
      case 'Digit0': case 'Numpad0': view.px = 0; view.py = 0; applyZoom(1); break;
      case 'Digit1': applyPreset('forward'); break;
      case 'Digit2': applyPreset('back'); break;
      case 'Digit3': applyPreset('left'); break;
      case 'Digit4': applyPreset('right'); break;
      default: handled = false;
    }
    if (handled) e.preventDefault();
  });

  // ----- мышь, касания: прицел, пинч, панорама, колёсико -----
  const pointers = new Map();
  let aimDrag = null;       // { active, x, y, startPower, startAngle, sx, sy }
  let panDrag = null;
  let pinch = null;

  function localXY(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function aimFrom(x, y) {
    const w = toWorld(x, y);
    const dx = w.x - WORLD.earth.x;
    const dy = w.y - (WORLD.earth.y - WORLD.startAlt);
    const len = Math.hypot(dx, dy);
    // 1 единица силы = 10 у.е. длины «натяжения»
    const power = clamp(len / 10, 0, POWER_MAX);
    const angle = clamp(Math.atan2(-dy, dx) / DEG, -ANGLE_MAX, ANGLE_MAX);
    powerInput.value = (Math.round(power * 100) / 100).toString();
    angleInput.value = (Math.round(angle * 10) / 10).toString();
    onLaunchParamsChanged();
  }

  canvas.addEventListener('pointerdown', (e) => {
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const p = localXY(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 2) {
      // начался щипок: отменяем прицеливание
      if (aimDrag) { powerInput.value = aimDrag.startPower; angleInput.value = aimDrag.startAngle; onLaunchParamsChanged(); }
      aimDrag = null; panDrag = null;
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: view.zoom };
    } else if (pointers.size === 1) {
      if (state.mode !== 'flying') {
        aimDrag = { active: false, x: p.x, y: p.y, sx: p.x, sy: p.y, startPower: powerInput.value, startAngle: angleInput.value, id: e.pointerId };
      } else {
        panDrag = { sx: p.x, sy: p.y, px: view.px, py: view.py, moved: false, id: e.pointerId };
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const p = localXY(e);
    pointers.set(e.pointerId, p);
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      applyZoom(pinch.zoom * d / pinch.d);
      return;
    }
    if (aimDrag && aimDrag.id === e.pointerId) {
      if (!aimDrag.active && Math.hypot(p.x - aimDrag.sx, p.y - aimDrag.sy) > 8) aimDrag.active = true;
      if (aimDrag.active) { aimDrag.x = p.x; aimDrag.y = p.y; aimFrom(p.x, p.y); }
    } else if (panDrag && panDrag.id === e.pointerId && view.zoom > 1) {
      view.px = panDrag.px + (p.x - panDrag.sx);
      view.py = panDrag.py + (p.y - panDrag.sy);
    }
  });

  function endPointer(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (aimDrag && aimDrag.id === e.pointerId) { aimDrag = null; }
    if (panDrag && panDrag.id === e.pointerId) panDrag = null;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    applyZoom(view.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
  }, { passive: false });

  // Автопауза, если вкладка скрыта
  document.addEventListener('visibilitychange', () => { if (document.hidden) togglePause(true); });

  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => resize()).observe(stage);
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));

  // =====================================================================
  //  ГЛАВНЫЙ ЦИКЛ
  // =====================================================================
  let lastTs = 0, frameNo = 0;
  function frame(ts) {
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > 0.1) dt = 0.1;
    frameNo++;

    if (state.mode === 'flying' && !state.paused) {
      state.acc += dt * BASE_TIME_SCALE * SPEEDS[state.speedIdx];
      let steps = 0;
      while (state.acc >= DT && steps < MAX_STEPS_PER_FRAME) {
        stepLive();
        state.acc -= DT;
        steps++;
        if (state.mode !== 'flying') break;
      }
      if (steps === MAX_STEPS_PER_FRAME) state.acc = 0;
      updateHud();
      if (frameNo % 4 === 0) state.predDirty = true;   // прогноз «от текущей точки» обновляется на ходу
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.4);
    updateParticles(dt);
    draw(ts);
    requestAnimationFrame(frame);
  }

  // =====================================================================
  //  ЗАПУСК
  // =====================================================================
  function init() {
    applyUiPrefs();
    const start = (store.current >= 0 && store.current < MISSIONS.length && isUnlocked(store.current)) ? store.current : 0;
    loadMission(start);
    updateAll();
    resize();
    draw(0);
    requestAnimationFrame(frame);
    renderMenu();
    showOverlay(menuEl);
    if (!store.helpSeen) openHelp();
  }

  // Отладочный доступ для тестов: открыть страницу с #debug
  if (location.hash === '#debug') {
    window.__moonDebug = {
      state, MISSIONS, loadMission, predict, launchBody, store, stepBody, checkBody,
      get M() { return M; },
      // headless-проверка: исход запуска без анимации (шаг DT, как в живой игре)
      simulate(i, power, angle, liveDt) {
        loadMission(i);
        const b = launchBody(power, angle);
        const dt = liveDt || DT;
        let out = null, guard = 0;
        while (!out && guard++ < 2e6) { stepBody(b, dt); out = checkBody(b); }
        return { out, t: b.t, minMoon: b.minMoon };
      },
      predictEnd(i, power, angle) {
        loadMission(i);
        const r = predict(launchBody(power, angle), Infinity);
        return { end: r.end, t: r.t, minMoon: r.minMoon };
      },
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
