/**
 * ディグダたたき 4-3-4（ドパみMAX版）
 * - 1ディグダ(50点) / 2ディグダ(100点) / 3ディグダ(150点)
 * - コンボ連動ピッチアップ「ディグ！」効果音 + フィーバーファンファーレ
 * - 10ヒットで自動突入「🔥 FEVER TIME」（スコア2倍・同時大量出現・レインボー演出）
 * - クリティカルヒット（確率で2倍＆画面シェイク＆キラキラパーティクル）
 * - 課金スキン（💎ダイヤ購入） / マルチ対戦（CPU対戦・2P交互対戦）
 */

const DIGDA_IMAGE_SRC = 'assets/moles/digda.jpg';

const DIGDA_PATTERNS = {
  1: { count: 1, label: '1ディグダ', points: 50, coins: 5, durationMs: 950, weight: 65 },
  2: { count: 2, label: '2ディグダ', points: 100, coins: 12, durationMs: 850, weight: 25 },
  3: { count: 3, label: '3ディグダ', points: 150, coins: 20, durationMs: 760, weight: 10 },
};

const HOLE_LAYOUT = [
  { rowSelector: '.hole-row[data-row="top"]', count: 4 },
  { rowSelector: '.hole-row[data-row="middle"]', count: 3 },
  { rowSelector: '.hole-row[data-row="bottom"]', count: 4 },
];

// 課金スキン定義（💎ダイヤで購入）
const DIGDA_SKINS = [
  { id: 'normal', name: 'ノーマルディグダ', className: '', accessory: '', priceGems: 0, desc: 'おなじみのディグダ' },
  { id: 'shiny', name: '色違いディグダ', className: 'skin-shiny', accessory: '✨', priceGems: 30, desc: 'レアな水色カラー' },
  { id: 'gold', name: 'ゴールデンディグダ', className: 'skin-gold', accessory: '🌟', priceGems: 80, desc: 'まぶしい黄金の輝き' },
  { id: 'alola', name: 'アローラ風ディグダ', className: 'skin-alola', accessory: '👱', priceGems: 120, desc: '金色ヘアがチャームポイント' },
  { id: 'party', name: 'キングディグダ', className: 'skin-party', accessory: '👑', priceGems: 150, desc: '王冠をかぶった豪華スキン' },
];

// ツムツム風 開始前追加ステータス（ブースト）
const PRE_GAME_BOOSTS = [
  { id: 'timePlus', name: '⏱️ 時間 +5秒', currency: 'coins', cost: 50 },
  { id: 'scoreUp', name: '⭐ スコア 1.5倍', currency: 'coins', cost: 80 },
  { id: 'coinDouble', name: '🪙 コイン 2倍', currency: 'coins', cost: 100 },
  { id: 'multiUp', name: '🔥 2・3ディグダUP', currency: 'gems', cost: 10 },
];

const CONTINUE_COST = {
  gems: 15,
  coins: 150,
  addSeconds: 15,
};

const SAVE_KEY = 'digda_434_save_v3';

const defaultSave = () => ({
  coins: 200,
  gems: 30,
  highScore: 0,
  ownedSkins: ['normal'],
  equippedSkin: 'normal',
  soundEnabled: true,
});

let save = loadSave();

// Web Audio API（「ディグ！」＆フィーバーファンファーレ）
let audioCtx = null;

function ensureAudioContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
}

/**
 * 叩いた時に「バキューン！」と音声＋効果音で鳴らす
 */
function playBakyunSound(count = 1, comboNum = 1, isCrit = false) {
  if (!save.soundEnabled) return;
  ensureAudioContext();

  // 1. Web Speech API で日本語音声「バキューン！」を再生
  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance('バキューン！');
      utter.lang = 'ja-JP';
      utter.rate = 1.65;
      utter.pitch = isCrit ? 1.5 : count === 3 ? 1.35 : count === 2 ? 1.2 : 1.1;
      utter.volume = 1.0;
      window.speechSynthesis.speak(utter);
    } catch {
      // TTS未対応環境では下のシンセ音のみで再生
    }
  }

  // 2. Web Audio API で即応の「バ（衝撃）＋キューン（音程変化）」を同時に鳴らす
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const comboPitch = 1 + Math.min(comboNum, 16) * 0.02;
  const countPitch = count === 3 ? 1.15 : count === 2 ? 1.07 : 1.0;
  const pitch = comboPitch * countPitch;

  // 「バ」: 短いパンチノイズ
  const bufferSize = Math.floor(audioCtx.sampleRate * 0.06);
  const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const output = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    output[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  }
  const noise = audioCtx.createBufferSource();
  noise.buffer = noiseBuffer;
  const noiseFilter = audioCtx.createBiquadFilter();
  noiseFilter.type = 'bandpass';
  noiseFilter.frequency.setValueAtTime(1100, now);
  const noiseGain = audioCtx.createGain();
  noiseGain.gain.setValueAtTime(0.32, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
  noise.connect(noiseFilter).connect(noiseGain).connect(audioCtx.destination);
  noise.start(now);

  // 「キューン！」: 鋭く伸びて落ちるスイープ音
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = isCrit ? 'sawtooth' : 'triangle';
  osc.frequency.setValueAtTime(1400 * pitch, now + 0.02);
  osc.frequency.exponentialRampToValueAtTime(260 * pitch, now + 0.22);
  gain.gain.setValueAtTime(0.001, now + 0.02);
  gain.gain.linearRampToValueAtTime(isCrit ? 0.26 : 0.2, now + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(now + 0.02);
  osc.stop(now + 0.24);
}

function playFeverFanfare() {
  if (!save.soundEnabled) return;
  ensureAudioContext();
  if (!audioCtx) return;

  const notes = [523.25, 659.25, 783.99, 1046.5];
  const now = audioCtx.currentTime;
  notes.forEach((freq, i) => {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'triangle';
    const start = now + i * 0.065;
    osc.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.001, start);
    g.gain.linearRampToValueAtTime(0.2, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(start);
    osc.stop(start + 0.23);
  });
}

// ゲーム状態
let holes = [];
let isPlaying = false;
let gameMode = 'solo';
let currentTurn = 1;
let p1Score = 0;
let cpuScore = 0;
let score = 0;
let combo = 0;
let timeLeft = 30;
let earnedCoinsThisRun = 0;
let feverGauge = 0; // 0〜100
let isFever = false;
let feverEndTimeout = null;
let activeBoostIds = new Set();
let selectedBoostIds = new Set();
let selectedPayMethod = 'card';
let digdaSpriteUrl = DIGDA_IMAGE_SRC;
let timerInterval = null;
let spawnTimeout = null;
let cpuInterval = null;

// DOM要素
const elScoreLabel = document.getElementById('score-label');
const elScore = document.getElementById('score');
const elTime = document.getElementById('time');
const elCombo = document.getElementById('combo');
const elCoins = document.getElementById('coins');
const elGems = document.getElementById('gems');
const elSoundBtn = document.getElementById('sound-toggle-btn');
const elFooterHigh = document.getElementById('footer-highscore');
const elActiveSkinText = document.getElementById('active-skin-text');
const elActiveBuffsText = document.getElementById('active-buffs-text');

const elBoardWrapper = document.getElementById('board-wrapper');
const elFeverBanner = document.getElementById('fever-banner');
const elFeverStatusText = document.getElementById('fever-status-text');
const elFeverPercent = document.getElementById('fever-percent');
const elFeverGaugeFill = document.getElementById('fever-gauge-fill');
const elCurrentSkinLabel = document.getElementById('current-skin-label');

const elVsBar = document.getElementById('vs-bar');
const elVsP1Name = document.getElementById('vs-p1-name');
const elVsP1Score = document.getElementById('vs-p1-score');
const elVsP2Name = document.getElementById('vs-p2-name');
const elVsP2Score = document.getElementById('vs-p2-score');

const elOverlay = document.getElementById('overlay');
const elOverlayTitle = document.getElementById('overlay-title');
const elOverlayDesc = document.getElementById('overlay-desc');
const elResultStats = document.getElementById('result-stats');
const elVsResultBanner = document.getElementById('vs-result-banner');
const elFinalScore = document.getElementById('final-score');
const elEarnedCoins = document.getElementById('earned-coins');
const elHighScore = document.getElementById('high-score');
const elBoostGrid = document.getElementById('boost-grid');
const elBoostCostSummary = document.getElementById('boost-cost-summary');
const elStartBtn = document.getElementById('start-btn');

const elTurnOverlay = document.getElementById('turn-overlay');
const elTurnP1Score = document.getElementById('turn-p1-score');
const elStartP2Btn = document.getElementById('start-p2-btn');

const elContinueOverlay = document.getElementById('continue-overlay');
const elContinueScore = document.getElementById('continue-current-score');
const elContinueGemBtn = document.getElementById('continue-gem-btn');
const elContinueCoinBtn = document.getElementById('continue-coin-btn');
const elContinueBuyBtn = document.getElementById('continue-buy-btn');
const elFinishRunBtn = document.getElementById('finish-run-btn');

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    return { ...defaultSave(), ...JSON.parse(raw) };
  } catch {
    return defaultSave();
  }
}

function persistSave() {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
}

function getEquippedSkin() {
  return DIGDA_SKINS.find((s) => s.id === save.equippedSkin) || DIGDA_SKINS[0];
}

function prepareTransparentDigdaSprite() {
  const img = new Image();
  img.onload = () => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      const w = canvas.width;
      const h = canvas.height;
      const visited = new Uint8Array(w * h);
      const queue = [];

      const isNearBlack = (idx) => {
        const p = idx * 4;
        return data[p] < 24 && data[p + 1] < 24 && data[p + 2] < 24;
      };

      const enqueue = (x, y) => {
        if (x < 0 || x >= w || y < 0 || y >= h) return;
        const idx = y * w + x;
        if (visited[idx] || !isNearBlack(idx)) return;
        visited[idx] = 1;
        queue.push(idx);
      };

      for (let x = 0; x < w; x++) {
        enqueue(x, 0);
        enqueue(x, h - 1);
      }
      for (let y = 0; y < h; y++) {
        enqueue(0, y);
        enqueue(w - 1, y);
      }

      let head = 0;
      while (head < queue.length) {
        const idx = queue[head++];
        data[idx * 4 + 3] = 0;
        const x = idx % w;
        const y = (idx - x) / w;
        enqueue(x + 1, y);
        enqueue(x - 1, y);
        enqueue(x, y + 1);
        enqueue(x, y - 1);
      }

      ctx.putImageData(imageData, 0, 0);
      digdaSpriteUrl = canvas.toDataURL('image/png');
    } catch {
      digdaSpriteUrl = DIGDA_IMAGE_SRC;
    }
  };
  img.src = DIGDA_IMAGE_SRC;
}

function buildBoard() {
  holes = [];
  let index = 0;

  HOLE_LAYOUT.forEach(({ rowSelector, count }) => {
    const rowEl = document.querySelector(rowSelector);
    rowEl.innerHTML = '';

    for (let i = 0; i < count; i++) {
      const holeEl = document.createElement('div');
      holeEl.className = 'hole';
      holeEl.dataset.index = String(index);

      holeEl.innerHTML = `
        <div class="hole-back"></div>
        <div class="mole-mask">
          <div class="mole"></div>
        </div>
        <div class="hole-front"></div>
      `;

      const holeState = {
        index,
        el: holeEl,
        moleEl: holeEl.querySelector('.mole'),
        active: false,
        whacked: false,
        pattern: null,
        hideTimer: null,
      };

      holeEl.addEventListener('pointerdown', (e) => {
        if (e.cancelable) e.preventDefault();
        spawnTapHammer(holeEl, e);
        handleWhack(holeState);
      });
      rowEl.appendChild(holeEl);
      holes.push(holeState);
      index++;
    }
  });
}

function renderDigdaVisual(moleEl, pattern) {
  const skin = getEquippedSkin();
  const units = Array.from({ length: pattern.count })
    .map(
      () => `
      <div class="digda-unit ${skin.className}">
        ${skin.accessory ? `<span class="skin-accessory">${skin.accessory}</span>` : ''}
        <img class="digda-img" src="${digdaSpriteUrl}" alt="${pattern.label}" />
      </div>
    `
    )
    .join('');

  moleEl.innerHTML = `
    <div class="digda-group count-${pattern.count}">
      ${units}
      <span class="digda-badge">${pattern.count}体</span>
    </div>
  `;
}

function pickDigdaPattern() {
  const boostMulti = activeBoostIds.has('multiUp') || isFever;
  const weights = [
    { pattern: DIGDA_PATTERNS[1], weight: isFever ? 25 : boostMulti ? 35 : DIGDA_PATTERNS[1].weight },
    { pattern: DIGDA_PATTERNS[2], weight: isFever ? 45 : boostMulti ? 40 : DIGDA_PATTERNS[2].weight },
    { pattern: DIGDA_PATTERNS[3], weight: isFever ? 30 : boostMulti ? 25 : DIGDA_PATTERNS[3].weight },
  ];

  const total = weights.reduce((sum, w) => sum + w.weight, 0);
  let r = Math.random() * total;
  for (const item of weights) {
    r -= item.weight;
    if (r <= 0) return item.pattern;
  }
  return DIGDA_PATTERNS[1];
}

function spawnStep() {
  if (!isPlaying) return;

  // ドパみ重視: フィーバー中は最大3穴、通常時も時間経過で最大2穴同時出現
  const maxSpawn = isFever ? 3 : timeLeft <= 15 ? 2 : 1;
  const spawnCount = 1 + Math.floor(Math.random() * maxSpawn);

  for (let i = 0; i < spawnCount; i++) {
    const idleHoles = holes.filter((h) => !h.active);
    if (idleHoles.length === 0) break;
    const hole = idleHoles[Math.floor(Math.random() * idleHoles.length)];
    showDigda(hole, pickDigdaPattern());
  }

  const baseDelay = isFever
    ? 250
    : Math.max(280, 640 - (30 - Math.min(30, timeLeft)) * 12);
  spawnTimeout = setTimeout(spawnStep, baseDelay + Math.random() * 140);
}

function showDigda(hole, pattern) {
  clearTimeout(hole.hideTimer);
  hole.active = true;
  hole.whacked = false;
  hole.pattern = pattern;

  renderDigdaVisual(hole.moleEl, pattern);
  hole.el.classList.remove('whacked');
  hole.el.classList.add('active');

  const stayMs = isFever ? pattern.durationMs * 0.9 : pattern.durationMs;
  hole.hideTimer = setTimeout(() => hideDigda(hole), stayMs);
}

function hideDigda(hole) {
  hole.active = false;
  hole.whacked = false;
  hole.pattern = null;
  hole.el.classList.remove('active', 'whacked');
}

function spawnTapHammer(holeEl, e) {
  if (!isPlaying) return;
  const rect = holeEl.getBoundingClientRect();
  const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
  const y = e.clientY ? e.clientY - rect.top : rect.height / 2;

  const hammer = document.createElement('span');
  hammer.className = 'tap-hammer';
  hammer.textContent = '🔨';
  hammer.style.left = `${x}px`;
  hammer.style.top = `${y}px`;
  holeEl.appendChild(hammer);
  setTimeout(() => hammer.remove(), 230);
}

function triggerBoardShake(hard = false) {
  const cls = hard ? 'shake-hard' : 'shake';
  elBoardWrapper.classList.remove('shake', 'shake-hard');
  void elBoardWrapper.offsetWidth;
  elBoardWrapper.classList.add(cls);
  setTimeout(() => elBoardWrapper.classList.remove(cls), 260);
}

function spawnHitEffects(holeEl, count, isCrit) {
  const ring = document.createElement('div');
  ring.className = 'shockwave';
  holeEl.appendChild(ring);
  setTimeout(() => ring.remove(), 360);

  const particleIcons = isCrit
    ? ['💥', '⚡', '🪙', '✨', '🌟']
    : count === 3
      ? ['✨', '🪙', '🌟', '💫']
      : ['✨', '🪙', '💥'];

  const numParticles = isCrit ? 7 : count + 3;
  for (let i = 0; i < numParticles; i++) {
    const p = document.createElement('span');
    p.className = 'spark-particle';
    p.textContent = particleIcons[i % particleIcons.length];
    const angle = (Math.PI * 2 * i) / numParticles + (Math.random() - 0.5) * 0.4;
    const dist = (isCrit ? 52 : 36) + Math.random() * 24;
    p.style.setProperty('--tx', `${Math.round(Math.cos(angle) * dist)}px`);
    p.style.setProperty('--ty', `${Math.round(Math.sin(angle) * dist - 14)}px`);
    p.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 180)}deg`);
    holeEl.appendChild(p);
    setTimeout(() => p.remove(), 530);
  }
}

function triggerFever() {
  if (isFever) return;
  isFever = true;
  feverGauge = 100;
  document.body.classList.add('fever-bg');
  elBoardWrapper.classList.add('fever-active');
  elFeverBanner.classList.remove('hidden');
  elFeverGaugeFill.classList.add('active');
  playFeverFanfare();
  triggerBoardShake(true);

  clearTimeout(feverEndTimeout);
  feverEndTimeout = setTimeout(() => {
    endFever();
  }, 6000);
}

function endFever() {
  isFever = false;
  feverGauge = 0;
  document.body.classList.remove('fever-bg');
  elBoardWrapper.classList.remove('fever-active');
  elFeverBanner.classList.add('hidden');
  elFeverGaugeFill.classList.remove('active');
  updateFeverGaugeUI();
}

function updateFeverGaugeUI() {
  elFeverGaugeFill.style.width = `${Math.min(100, feverGauge)}%`;
  elFeverPercent.textContent = isFever ? 'MAX!' : `${Math.min(100, Math.round(feverGauge))}%`;
  elFeverStatusText.textContent = isFever ? '🔥 FEVER TIME 発動中！（スコア2倍）' : '⚡ FEVER ゲージ';
}

function bumpStat(el) {
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
  setTimeout(() => el.classList.remove('bump'), 110);
}

function handleWhack(hole) {
  if (!isPlaying || !hole.active || hole.whacked || !hole.pattern) return;

  hole.whacked = true;
  clearTimeout(hole.hideTimer);
  hole.el.classList.add('whacked');

  const pattern = hole.pattern;
  combo += 1;

  // 12%の確率でクリティカルヒット！
  const isCrit = Math.random() < 0.12;
  playBakyunSound(pattern.count, combo, isCrit);

  const scoreMult = (activeBoostIds.has('scoreUp') ? 1.5 : 1.0) * (isFever ? 2.0 : 1.0) * (isCrit ? 2.0 : 1.0);
  const comboBonus = 1 + Math.min(combo, 20) * 0.04;
  const gainedScore = Math.round(pattern.points * scoreMult * comboBonus);
  const coinMult = (activeBoostIds.has('coinDouble') ? 2 : 1) * (isFever ? 2 : 1);
  const gainedCoins = pattern.coins * coinMult;

  score += gainedScore;
  earnedCoinsThisRun += gainedCoins;
  save.coins += gainedCoins;

  if (!isFever) {
    feverGauge = Math.min(100, feverGauge + pattern.count * 8 + 4);
    if (feverGauge >= 100) {
      triggerFever();
    }
  }

  spawnHitEffects(hole.el, pattern.count, isCrit);
  if (isCrit || pattern.count === 3) {
    triggerBoardShake(isCrit);
  }

  const label = isCrit ? `⚡CRIT! +${gainedScore}` : `バキューン! +${gainedScore}`;
  showHitPop(hole.el, label, isCrit);
  bumpStat(elScore);
  bumpStat(elCombo);
  updateHud();
  setTimeout(() => hideDigda(hole), 120);
}

function showHitPop(holeEl, text, isCrit = false) {
  const pop = document.createElement('div');
  pop.className = `hit-pop ${isCrit ? 'crit' : ''}`;
  pop.textContent = text;
  holeEl.appendChild(pop);
  setTimeout(() => pop.remove(), 550);
}

function getSelectedBoostCost() {
  let coins = 0;
  let gems = 0;
  PRE_GAME_BOOSTS.forEach((b) => {
    if (!selectedBoostIds.has(b.id)) return;
    if (b.currency === 'coins') coins += b.cost;
    if (b.currency === 'gems') gems += b.cost;
  });
  return { coins, gems };
}

function renderBoostSelector() {
  elBoostGrid.innerHTML = '';

  PRE_GAME_BOOSTS.forEach((b) => {
    const selected = selectedBoostIds.has(b.id);
    const icon = b.currency === 'gems' ? '💎' : '🪙';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `boost-btn ${selected ? 'selected' : ''}`;
    btn.innerHTML = `
      <span class="boost-btn-title">${b.name}</span>
      <span class="boost-btn-cost">${icon} ${b.cost}</span>
    `;

    btn.addEventListener('click', () => {
      if (selectedBoostIds.has(b.id)) {
        selectedBoostIds.delete(b.id);
      } else {
        selectedBoostIds.add(b.id);
      }
      renderBoostSelector();
    });

    elBoostGrid.appendChild(btn);
  });

  const cost = getSelectedBoostCost();
  const parts = [];
  if (cost.coins > 0) parts.push(`🪙 ${cost.coins}`);
  if (cost.gems > 0) parts.push(`💎 ${cost.gems}`);
  elBoostCostSummary.textContent = parts.length > 0 ? `合計消費: ${parts.join(' / ')}` : 'ブースト消費なし';
}

function startGame() {
  ensureAudioContext();

  const cost = getSelectedBoostCost();
  if (save.coins < cost.coins) {
    alert(`コインが足りません（必要: 🪙${cost.coins}）`);
    return;
  }
  if (save.gems < cost.gems) {
    if (confirm(`ダイヤが足りません（必要: 💎${cost.gems}）。購入ストアを開きますか？`)) {
      openModal('billing-modal');
    }
    return;
  }

  save.coins -= cost.coins;
  save.gems -= cost.gems;
  activeBoostIds = new Set(selectedBoostIds);
  persistSave();

  currentTurn = 1;
  p1Score = 0;
  cpuScore = 0;
  beginTurn();
}

function beginTurn() {
  isPlaying = true;
  score = 0;
  combo = 0;
  earnedCoinsThisRun = 0;
  timeLeft = activeBoostIds.has('timePlus') ? 35 : 30;
  clearTimeout(feverEndTimeout);
  endFever();

  elOverlay.classList.add('hidden');
  elTurnOverlay.classList.add('hidden');
  elContinueOverlay.classList.add('hidden');

  if (gameMode === 'cpu') {
    elVsBar.classList.remove('hidden');
    elVsP1Name.textContent = 'あなた';
    elVsP2Name.textContent = '🤖 ライバルCPU';
    startCpuOpponent();
  } else if (gameMode === 'local2p') {
    elVsBar.classList.remove('hidden');
    elVsP1Name.textContent = '1P';
    elVsP2Name.textContent = '2P';
  } else {
    elVsBar.classList.add('hidden');
  }

  elScoreLabel.textContent = gameMode === 'local2p' ? `${currentTurn}P SCORE` : 'SCORE';

  updateHud();
  holes.forEach((h) => hideDigda(h));
  startLoop();
}

function startCpuOpponent() {
  clearInterval(cpuInterval);
  cpuInterval = setInterval(() => {
    if (!isPlaying || gameMode !== 'cpu') return;
    const roll = Math.random();
    if (roll < 0.65) cpuScore += 50;
    else if (roll < 0.9) cpuScore += 100;
    else cpuScore += 150;
    updateHud();
  }, 580);
}

function startLoop() {
  spawnStep();
  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    timeLeft -= 1;
    updateHud();
    if (timeLeft <= 0) {
      onTimeUp();
    }
  }, 1000);
}

function onTimeUp() {
  isPlaying = false;
  clearInterval(timerInterval);
  clearTimeout(spawnTimeout);
  clearInterval(cpuInterval);
  clearTimeout(feverEndTimeout);
  endFever();
  holes.forEach((h) => hideDigda(h));

  if (gameMode === 'local2p' && currentTurn === 1) {
    p1Score = score;
    elTurnP1Score.textContent = p1Score.toLocaleString();
    elTurnOverlay.classList.remove('hidden');
    return;
  }

  if (gameMode === 'solo' || gameMode === 'cpu') {
    elContinueScore.textContent = score.toLocaleString();
    refreshContinueButtons();
    elContinueOverlay.classList.remove('hidden');
    return;
  }

  finishRun();
}

function refreshContinueButtons() {
  const canGem = save.gems >= CONTINUE_COST.gems;
  const canCoin = save.coins >= CONTINUE_COST.coins;
  elContinueGemBtn.disabled = !canGem;
  elContinueCoinBtn.disabled = !canCoin;
  elContinueBuyBtn.classList.toggle('hidden', canGem);
}

function resumeWithContinue(currency) {
  if (currency === 'gems') {
    if (save.gems < CONTINUE_COST.gems) return;
    save.gems -= CONTINUE_COST.gems;
  } else {
    if (save.coins < CONTINUE_COST.coins) return;
    save.coins -= CONTINUE_COST.coins;
  }
  persistSave();

  isPlaying = true;
  timeLeft = CONTINUE_COST.addSeconds;
  elContinueOverlay.classList.add('hidden');
  updateHud();
  if (gameMode === 'cpu') startCpuOpponent();
  startLoop();
}

function finishRun() {
  elContinueOverlay.classList.add('hidden');
  clearInterval(cpuInterval);

  if (score > save.highScore) {
    save.highScore = score;
  }

  elVsResultBanner.classList.add('hidden');

  if (gameMode === 'cpu') {
    elVsResultBanner.classList.remove('hidden');
    if (score >= cpuScore) {
      save.coins += 100;
      earnedCoinsThisRun += 100;
      elVsResultBanner.textContent = `🏆 WIN! CPU(${cpuScore}点)に勝利！（勝利報酬 🪙+100）`;
    } else {
      elVsResultBanner.textContent = `😢 LOSE... CPU(${cpuScore}点)に敗北`;
    }
  } else if (gameMode === 'local2p') {
    elVsResultBanner.classList.remove('hidden');
    if (p1Score > score) {
      elVsResultBanner.textContent = `🏆 1Pの勝ち！ (1P: ${p1Score} vs 2P: ${score})`;
    } else if (score > p1Score) {
      elVsResultBanner.textContent = `🏆 2Pの勝ち！ (1P: ${p1Score} vs 2P: ${score})`;
    } else {
      elVsResultBanner.textContent = `🤝 引き分け！ (${p1Score}点)`;
    }
  }

  persistSave();
  updateHud();

  elOverlayTitle.textContent = 'リザルト';
  elOverlayDesc.textContent = 'モードやブーストを選んで再挑戦しよう！';
  elResultStats.classList.remove('hidden');
  elFinalScore.textContent = score.toLocaleString();
  elEarnedCoins.textContent = `+${earnedCoinsThisRun.toLocaleString()}`;
  elHighScore.textContent = save.highScore.toLocaleString();
  renderBoostSelector();
  elOverlay.classList.remove('hidden');
}

function updateHud() {
  elScore.textContent = score.toLocaleString();
  elTime.textContent = String(timeLeft);
  elTime.classList.toggle('danger-pulse', isPlaying && timeLeft <= 5);
  elCombo.textContent = String(combo);
  elCoins.textContent = save.coins.toLocaleString();
  elGems.textContent = save.gems.toLocaleString();
  elFooterHigh.textContent = save.highScore.toLocaleString();
  elSoundBtn.textContent = save.soundEnabled ? '🔊' : '🔇';
  updateFeverGaugeUI();

  if (gameMode === 'cpu') {
    elVsP1Score.textContent = score.toLocaleString();
    elVsP2Score.textContent = cpuScore.toLocaleString();
  } else if (gameMode === 'local2p') {
    elVsP1Score.textContent = currentTurn === 1 ? score.toLocaleString() : p1Score.toLocaleString();
    elVsP2Score.textContent = currentTurn === 2 ? score.toLocaleString() : '0';
  }

  const skin = getEquippedSkin();
  elActiveSkinText.textContent = `🎨 スキン: ${skin.name}`;
  elCurrentSkinLabel.textContent = `🎨 ${skin.name}`;

  const names = PRE_GAME_BOOSTS.filter((b) => activeBoostIds.has(b.id)).map((b) => b.name);
  elActiveBuffsText.textContent = names.length > 0 ? names.join(' / ') : '追加ステータスなし';
}

function renderSkinShop() {
  const skinList = document.getElementById('skin-list');
  skinList.innerHTML = '';

  DIGDA_SKINS.forEach((skin) => {
    const owned = save.ownedSkins.includes(skin.id);
    const equipped = save.equippedSkin === skin.id;

    let btnText = `💎 ${skin.priceGems}`;
    let disabled = save.gems < skin.priceGems;
    if (equipped) {
      btnText = '装備中';
      disabled = true;
    } else if (owned) {
      btnText = '装備する';
      disabled = false;
    }

    const item = document.createElement('div');
    item.className = 'shop-item';
    item.innerHTML = `
      <div class="shop-item-left">
        <div class="skin-preview-box ${skin.className}">
          ${skin.accessory ? `<span class="skin-accessory">${skin.accessory}</span>` : ''}
          <img src="${digdaSpriteUrl}" alt="${skin.name}" />
        </div>
        <div class="shop-item-info">
          <span class="shop-item-title">${skin.name}</span>
          <span class="shop-item-desc">${skin.desc}</span>
        </div>
      </div>
      <button class="btn btn-buy ${equipped ? 'equipped' : ''}" ${disabled ? 'disabled' : ''}>${btnText}</button>
    `;

    item.querySelector('button').addEventListener('click', () => {
      if (owned) {
        save.equippedSkin = skin.id;
      } else if (save.gems >= skin.priceGems) {
        save.gems -= skin.priceGems;
        save.ownedSkins.push(skin.id);
        save.equippedSkin = skin.id;
      }
      persistSave();
      updateHud();
      renderSkinShop();
    });

    skinList.appendChild(item);
  });
}

function renderBilling() {
  const noteEl = document.getElementById('billing-mode-note');
  if (PAYMENT_CONFIG.mode === 'api') {
    noteEl.innerHTML = '選択した決済方法（<strong>クレジットカード / PayPay</strong>）の外部決済画面へ移動します。';
  } else {
    noteEl.innerHTML =
      '※ 現在は<strong>デモ決済モード</strong>です（クレカ / PayPay の選択フローを確認可能）。本番公開時は <code>payment.js</code> にサーバーレスAPIを設定して実決済に接続できます。';
  }

  const billingList = document.getElementById('billing-list');
  billingList.innerHTML = '';

  BILLING_PACKS.forEach((pack) => {
    const item = document.createElement('div');
    item.className = 'shop-item';
    const isPayPay = selectedPayMethod === 'paypay';
    const btnText = isPayPay ? `PayPayで ¥${pack.priceYen}` : `カードで ¥${pack.priceYen}`;

    item.innerHTML = `
      <div class="shop-item-info">
        <span class="shop-item-title">${pack.name}</span>
        <span class="shop-item-desc">${pack.desc}</span>
      </div>
      <button class="btn btn-buy ${isPayPay ? 'paypay' : ''}">${btnText}</button>
    `;

    item.querySelector('button').addEventListener('click', async () => {
      const result = await startPayment(pack, selectedPayMethod);
      if (!result.ok) {
        if (result.message) alert(result.message);
        return;
      }
      if (!result.redirected) {
        save.gems += result.gems;
        save.coins += result.coins;
        persistSave();
        updateHud();
        refreshContinueButtons();
        if (!document.getElementById('skin-modal').classList.contains('hidden')) {
          renderSkinShop();
        }
        alert(result.message);
      }
    });

    billingList.appendChild(item);
  });
}

function openModal(id) {
  if (isPlaying) return;
  if (id === 'skin-modal') renderSkinShop();
  if (id === 'billing-modal') renderBilling();
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

// イベント登録
document.getElementById('open-billing-btn').addEventListener('click', () => openModal('billing-modal'));
document.getElementById('open-skin-btn').addEventListener('click', () => openModal('skin-modal'));
document.getElementById('skin-buy-gems-btn').addEventListener('click', () => openModal('billing-modal'));
document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => closeModal(btn.dataset.close));
});

document.querySelectorAll('.mode-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.mode-tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    gameMode = tab.dataset.mode;
  });
});

document.querySelectorAll('.pay-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.pay-tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    selectedPayMethod = tab.dataset.method;
    renderBilling();
  });
});

elSoundBtn.addEventListener('click', () => {
  save.soundEnabled = !save.soundEnabled;
  persistSave();
  updateHud();
});

elStartBtn.addEventListener('click', startGame);
elStartP2Btn.addEventListener('click', () => {
  currentTurn = 2;
  beginTurn();
});
elContinueGemBtn.addEventListener('click', () => resumeWithContinue('gems'));
elContinueCoinBtn.addEventListener('click', () => resumeWithContinue('coins'));
elContinueBuyBtn.addEventListener('click', () => openModal('billing-modal'));
elFinishRunBtn.addEventListener('click', finishRun);

document.getElementById('reset-save-btn').addEventListener('click', () => {
  if (confirm('セーブデータを初期化しますか？')) {
    save = defaultSave();
    persistSave();
    updateHud();
    renderBoostSelector();
  }
});

// 初期化
prepareTransparentDigdaSprite();
buildBoard();
renderBoostSelector();
updateHud();
