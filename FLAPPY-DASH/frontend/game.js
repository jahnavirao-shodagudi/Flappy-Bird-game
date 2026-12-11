/**
 * FLAPPY DASH - Complete 2D Arcade Game Engine (HTML5 Canvas + Web Audio API)
 * =========================================================================
 * Built for beginners and arcade fans alike:
 * - Frame-rate-independent physics using delta time (`dt`)
 * - Multi-layer parallax sky, clouds, rolling hills, and scrolling ground
 * - Textured cartoon pipes with progressive difficulty scaling
 * - 3-frame animated cartoon bird with smooth velocity-based rotation
 * - Synthesized background music + sound effects (no external audio files needed)
 * - FastAPI backend integration with automatic localStorage offline fallback
 */

(() => {
  "use strict";

  // -------------------------------------------------------------------------
  // 1. Backend Configuration & Local Storage Keys
  // -------------------------------------------------------------------------
  const API_BASE_URL =
    window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost"
      ? window.location.port === "3000"
        ? "/api"
        : "http://127.0.0.1:8000/api"
      : "/api";

  const STORAGE_BEST_KEY = "flappy_dash_best_score";
  const STORAGE_OFFLINE_SCORES_KEY = "flappy_dash_offline_leaderboard";
  const STORAGE_PLAYER_NAME_KEY = "flappy_dash_player_name";

  // -------------------------------------------------------------------------
  // 2. Logical Canvas Dimensions & Physics Constants
  // -------------------------------------------------------------------------
  const GAME_WIDTH = 480;
  const GAME_HEIGHT = 720;
  const GROUND_HEIGHT = 96;
  const PLAYABLE_HEIGHT = GAME_HEIGHT - GROUND_HEIGHT;

  const GRAVITY = 1520; // pixels / second^2
  const FLAP_VELOCITY = -455; // upward impulse (pixels / second)
  const MAX_FALL_SPEED = 660;
  const BASE_PIPE_SPEED = 178; // pixels / second
  const MAX_PIPE_SPEED = 295;
  const BASE_PIPE_GAP = 168;
  const MIN_PIPE_GAP = 128;
  const PIPE_WIDTH = 74;
  const PIPE_SPAWN_DISTANCE = 250;

  // -------------------------------------------------------------------------
  // 3. DOM Elements
  // -------------------------------------------------------------------------
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const hudOverlay = document.getElementById("hudOverlay");
  const liveScoreEl = document.getElementById("liveScore");
  const difficultyLabelEl = document.getElementById("difficultyLabel");
  const muteBtn = document.getElementById("muteBtn");
  const muteIcon = document.getElementById("muteIcon");
  const pauseBtn = document.getElementById("pauseBtn");

  const menuScreen = document.getElementById("menuScreen");
  const menuBestScoreEl = document.getElementById("menuBestScore");
  const menuGlobalBestEl = document.getElementById("menuGlobalBest");
  const playBtn = document.getElementById("playBtn");
  const leaderboardBtn = document.getElementById("leaderboardBtn");
  const menuMusicBtn = document.getElementById("menuMusicBtn");
  const menuSfxBtn = document.getElementById("menuSfxBtn");

  const pauseScreen = document.getElementById("pauseScreen");
  const resumeBtn = document.getElementById("resumeBtn");
  const pauseRestartBtn = document.getElementById("pauseRestartBtn");
  const pauseMenuBtn = document.getElementById("pauseMenuBtn");

  const gameOverScreen = document.getElementById("gameOverScreen");
  const finalScoreEl = document.getElementById("finalScore");
  const gameOverBestEl = document.getElementById("gameOverBest");
  const newRecordBanner = document.getElementById("newRecordBanner");
  const medalBadgeEl = document.getElementById("medalBadge");
  const medalLabelEl = document.getElementById("medalLabel");
  const submitScoreForm = document.getElementById("submitScoreForm");
  const playerNameInput = document.getElementById("playerNameInput");
  const saveScoreBtn = document.getElementById("saveScoreBtn");
  const submitFeedbackEl = document.getElementById("submitFeedback");
  const restartBtn = document.getElementById("restartBtn");
  const gameOverMenuBtn = document.getElementById("gameOverMenuBtn");

  const leaderboardScreen = document.getElementById("leaderboardScreen");
  const leaderboardSourceEl = document.getElementById("leaderboardSource");
  const leaderboardBodyEl = document.getElementById("leaderboardBody");
  const closeLeaderboardBtn = document.getElementById("closeLeaderboardBtn");
  const refreshLeaderboardBtn = document.getElementById("refreshLeaderboardBtn");
  const leaderboardBackBtn = document.getElementById("leaderboardBackBtn");

  // -------------------------------------------------------------------------
  // 4. Web Audio API Synthesizer (Background Music + Arcade Sound Effects)
  // -------------------------------------------------------------------------
  class ArcadeAudio {
    constructor() {
      this.ctx = null;
      this.musicEnabled = true;
      this.sfxEnabled = true;
      this.bgmTimer = null;
      this.stepIndex = 0;
      this.melody = [
        523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.0, 698.46,
        523.25, 659.25, 783.99, 1046.5, 987.77, 783.99, 659.25, 587.33,
      ];
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    playTone(freq, duration, type = "sine", volume = 0.12, endFreq = null) {
      if (!this.sfxEnabled) return;
      this.unlock();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    playFlap() {
      this.playTone(320, 0.09, "sine", 0.14, 590);
    }

    playScore() {
      if (!this.sfxEnabled) return;
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      [659.25, 987.77].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + idx * 0.06);
        gain.gain.setValueAtTime(0.14, now + idx * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.12);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.13);
      });
    }

    playMilestone() {
      if (!this.sfxEnabled) return;
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + idx * 0.055);
        gain.gain.setValueAtTime(0.13, now + idx * 0.055);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.14);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + idx * 0.055);
        osc.stop(now + idx * 0.055 + 0.15);
      });
    }

    playCrash() {
      this.playTone(185, 0.24, "sawtooth", 0.18, 42);
    }

    playClick() {
      this.playTone(540, 0.045, "triangle", 0.08, 420);
    }

    startMusic() {
      this.stopMusic();
      if (!this.musicEnabled) return;
      this.unlock();
      this.bgmTimer = window.setInterval(() => {
        if (!this.musicEnabled || !this.ctx || this.ctx.state !== "running") return;
        const note = this.melody[this.stepIndex % this.melody.length];
        this.stepIndex += 1;

        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(note, now);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.19);
      }, 220);
    }

    stopMusic() {
      if (this.bgmTimer !== null) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    }
  }

  const audio = new ArcadeAudio();

  // -------------------------------------------------------------------------
  // 5. Game State & World Entities
  // -------------------------------------------------------------------------
  const STATE = {
    MENU: "MENU",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    DYING: "DYING",
    GAME_OVER: "GAME_OVER",
    LEADERBOARD: "LEADERBOARD",
  };

  let gameState = STATE.MENU;
  let score = 0;
  let bestScore = Number(localStorage.getItem(STORAGE_BEST_KEY) || "0");
  let scoreSavedForRun = false;
  let distanceSinceLastPipe = 0;
  let groundOffset = 0;
  let hillOffset = 0;
  let shakeTimer = 0;
  let flashAlpha = 0;
  let lastTimestamp = performance.now();

  const bird = {
    x: 132,
    y: PLAYABLE_HEIGHT * 0.45,
    vy: 0,
    radius: 17,
    rotation: 0,
    wingTimer: 0,
    wingFrame: 1, // 0: up, 1: mid, 2: down
    blinkTimer: 0,
  };

  let pipes = [];
  let particles = [];
  let floatingTexts = [];
  let clouds = [
    { x: 60, y: 85, scale: 0.9, speed: 18 },
    { x: 240, y: 145, scale: 1.15, speed: 24 },
    { x: 410, y: 70, scale: 0.78, speed: 15 },
    { x: 520, y: 190, scale: 0.95, speed: 21 },
  ];

  // -------------------------------------------------------------------------
  // 6. HiDPI Canvas Scaling
  // -------------------------------------------------------------------------
  function setupCanvasResolution() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = GAME_WIDTH * dpr;
    canvas.height = GAME_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  setupCanvasResolution();
  window.addEventListener("resize", setupCanvasResolution);

  // -------------------------------------------------------------------------
  // 7. Helper Functions: Difficulty, Particles, Medals
  // -------------------------------------------------------------------------
  function getCurrentSpeed() {
    return Math.min(MAX_PIPE_SPEED, BASE_PIPE_SPEED + score * 2.6);
  }

  function getCurrentGap() {
    return Math.max(MIN_PIPE_GAP, BASE_PIPE_GAP - score * 0.9);
  }

  function spawnParticles(x, y, count, colors, gravity = 240) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 55 + Math.random() * 175;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        size: 3 + Math.random() * 4.5,
        color: colors[i % colors.length],
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75,
        gravity,
      });
    }
  }

  function spawnFloatingText(x, y, text, color = "#FEF08A") {
    floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  function evaluateMedal(points) {
    if (points >= 50) return { cls: "medal-platinum", icon: "◆", name: "Platinum" };
    if (points >= 30) return { cls: "medal-gold", icon: "★", name: "Gold" };
    if (points >= 15) return { cls: "medal-silver", icon: "★", name: "Silver" };
    if (points >= 5) return { cls: "medal-bronze", icon: "★", name: "Bronze" };
    return { cls: "medal-none", icon: "•", name: "Starter" };
  }

  // -------------------------------------------------------------------------
  // 8. Screen Transitions & Game Lifecycle
  // -------------------------------------------------------------------------
  function showOnlyOverlay(overlayEl) {
    [menuScreen, pauseScreen, gameOverScreen, leaderboardScreen].forEach((el) => {
      el.classList.add("hidden");
    });
    if (overlayEl) {
      overlayEl.classList.remove("hidden");
    }
  }

  function resetWorld() {
    score = 0;
    scoreSavedForRun = false;
    pipes = [];
    particles = [];
    floatingTexts = [];
    distanceSinceLastPipe = PIPE_SPAWN_DISTANCE * 0.7;
    shakeTimer = 0;
    flashAlpha = 0;

    bird.x = 132;
    bird.y = PLAYABLE_HEIGHT * 0.44;
    bird.vy = 0;
    bird.rotation = 0;
    bird.wingFrame = 1;

    liveScoreEl.textContent = "0";
    difficultyLabelEl.textContent = "Speed 1.0x";
  }

  function startNewGame() {
    audio.playClick();
    resetWorld();
    gameState = STATE.PLAYING;
    showOnlyOverlay(null);
    hudOverlay.classList.remove("hidden");
    audio.startMusic();
    flapBird();
  }

  function pauseGame() {
    if (gameState !== STATE.PLAYING) return;
    audio.playClick();
    gameState = STATE.PAUSED;
    audio.stopMusic();
    showOnlyOverlay(pauseScreen);
  }

  function resumeGame() {
    if (gameState !== STATE.PAUSED) return;
    audio.playClick();
    gameState = STATE.PLAYING;
    showOnlyOverlay(null);
    audio.startMusic();
  }

  function returnToMenu() {
    audio.playClick();
    audio.stopMusic();
    resetWorld();
    gameState = STATE.MENU;
    hudOverlay.classList.add("hidden");
    menuBestScoreEl.textContent = String(bestScore);
    showOnlyOverlay(menuScreen);
    fetchGlobalBest();
  }

  function triggerCrash() {
    if (gameState !== STATE.PLAYING) return;
    gameState = STATE.DYING;
    audio.stopMusic();
    audio.playCrash();
    shakeTimer = 0.28;
    flashAlpha = 0.72;
    bird.vy = -190;
    spawnParticles(bird.x, bird.y, 18, ["#F97316", "#EF4444", "#FACC15", "#FFFFFF"], 420);
  }

  function finishGameOver() {
    gameState = STATE.GAME_OVER;
    hudOverlay.classList.add("hidden");

    let isNewRecord = false;
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem(STORAGE_BEST_KEY, String(bestScore));
      isNewRecord = true;
    }

    finalScoreEl.textContent = String(score);
    gameOverBestEl.textContent = String(bestScore);
    newRecordBanner.classList.toggle("hidden", !isNewRecord);

    const medal = evaluateMedal(score);
    medalBadgeEl.className = `medal-badge ${medal.cls}`;
    medalBadgeEl.textContent = medal.icon;
    medalLabelEl.textContent = medal.name;

    playerNameInput.value = localStorage.getItem(STORAGE_PLAYER_NAME_KEY) || "";
    saveScoreBtn.disabled = false;
    saveScoreBtn.textContent = "Save";
    submitFeedbackEl.textContent = "";

    showOnlyOverlay(gameOverScreen);
  }

  function flapBird() {
    if (gameState !== STATE.PLAYING) return;
    bird.vy = FLAP_VELOCITY;
    bird.wingFrame = 0;
    bird.wingTimer = 0;
    audio.playFlap();
    spawnParticles(bird.x - 14, bird.y + 6, 5, ["#FEF08A", "#FDE047", "#FFFFFF"], 220);
  }

  // -------------------------------------------------------------------------
  // 9. Pipe Spawning & Collision Math
  // -------------------------------------------------------------------------
  function spawnPipe() {
    const gap = getCurrentGap();
    const minTop = 76;
    const maxTop = PLAYABLE_HEIGHT - gap - 76;
    const topHeight = minTop + Math.random() * Math.max(20, maxTop - minTop);

    pipes.push({
      x: GAME_WIDTH + 20,
      width: PIPE_WIDTH,
      topHeight,
      gap,
      passed: false,
    });
  }

  function circleIntersectsRect(cx, cy, r, rx, ry, rw, rh) {
    const closestX = Math.max(rx, Math.min(cx, rx + rw));
    const closestY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < r * r;
  }

  function checkCollisions() {
    const hitRadius = bird.radius - 3; // Fair arcade hitbox margin

    if (bird.y + hitRadius >= PLAYABLE_HEIGHT) {
      bird.y = PLAYABLE_HEIGHT - hitRadius;
      return true;
    }

    if (bird.y - hitRadius <= 0) {
      bird.y = hitRadius;
      bird.vy = 0;
    }

    for (const pipe of pipes) {
      const topRectHit = circleIntersectsRect(
        bird.x,
        bird.y,
        hitRadius,
        pipe.x,
        0,
        pipe.width,
        pipe.topHeight
      );
      const bottomY = pipe.topHeight + pipe.gap;
      const bottomRectHit = circleIntersectsRect(
        bird.x,
        bird.y,
        hitRadius,
        pipe.x,
        bottomY,
        pipe.width,
        PLAYABLE_HEIGHT - bottomY
      );
      if (topRectHit || bottomRectHit) {
        return true;
      }
    }

    return false;
  }

  // -------------------------------------------------------------------------
  // 10. Game Update Loop (Frame-Rate Independent)
  // -------------------------------------------------------------------------
  function update(dt, nowSeconds) {
    // Clouds drift gently in Menu and Playing states
    if (gameState !== STATE.PAUSED) {
      clouds.forEach((cloud) => {
        cloud.x -= cloud.speed * dt;
        if (cloud.x < -120) {
          cloud.x = GAME_WIDTH + 90;
          cloud.y = 55 + Math.random() * 170;
        }
      });
    }

    if (shakeTimer > 0) {
      shakeTimer = Math.max(0, shakeTimer - dt);
    }
    if (flashAlpha > 0) {
      flashAlpha = Math.max(0, flashAlpha - dt * 2.4);
    }

    // Update particles & floating score popups
    particles = particles.filter((p) => {
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return p.life > 0;
    });

    floatingTexts = floatingTexts.filter((ft) => {
      ft.life -= dt;
      ft.y -= 42 * dt;
      return ft.life > 0;
    });

    if (gameState === STATE.MENU || gameState === STATE.LEADERBOARD) {
      const speed = BASE_PIPE_SPEED * 0.45;
      groundOffset = (groundOffset + speed * dt) % 48;
      hillOffset = (hillOffset + speed * 0.22 * dt) % GAME_WIDTH;
      bird.y = PLAYABLE_HEIGHT * 0.44 + Math.sin(nowSeconds * 4.2) * 11;
      bird.rotation = Math.sin(nowSeconds * 4.2) * 0.08;
      bird.wingTimer += dt;
      if (bird.wingTimer >= 0.13) {
        bird.wingTimer = 0;
        bird.wingFrame = (bird.wingFrame + 1) % 3;
      }
      return;
    }

    if (gameState === STATE.PAUSED || gameState === STATE.GAME_OVER) {
      return;
    }

    if (gameState === STATE.DYING) {
      bird.vy = Math.min(MAX_FALL_SPEED + 120, bird.vy + GRAVITY * dt);
      bird.y += bird.vy * dt;
      bird.rotation = Math.min(Math.PI / 2, bird.rotation + 5.2 * dt);

      if (bird.y + bird.radius >= PLAYABLE_HEIGHT) {
        bird.y = PLAYABLE_HEIGHT - bird.radius;
        finishGameOver();
      }
      return;
    }

    // Active Playing State
    const speed = getCurrentSpeed();
    groundOffset = (groundOffset + speed * dt) % 48;
    hillOffset = (hillOffset + speed * 0.25 * dt) % GAME_WIDTH;

    // Bird physics
    bird.vy = Math.min(MAX_FALL_SPEED, bird.vy + GRAVITY * dt);
    bird.y += bird.vy * dt;

    // Smooth bird pitch rotation
    const targetRot =
      bird.vy < 0
        ? -0.42
        : Math.min(Math.PI / 2, ((bird.vy - 40) / MAX_FALL_SPEED) * (Math.PI / 2));
    bird.rotation += (targetRot - bird.rotation) * Math.min(1, dt * 11);

    // Wing animation (flaps fast when climbing, glides when diving)
    if (bird.vy < 120) {
      bird.wingTimer += dt;
      if (bird.wingTimer >= 0.085) {
        bird.wingTimer = 0;
        bird.wingFrame = (bird.wingFrame + 1) % 3;
      }
    } else {
      bird.wingFrame = 1;
    }

    // Pipe spawning & movement
    distanceSinceLastPipe += speed * dt;
    if (distanceSinceLastPipe >= PIPE_SPAWN_DISTANCE) {
      distanceSinceLastPipe = 0;
      spawnPipe();
    }

    for (const pipe of pipes) {
      pipe.x -= speed * dt;

      if (!pipe.passed && pipe.x + pipe.width / 2 < bird.x) {
        pipe.passed = true;
        score += 1;
        liveScoreEl.textContent = String(score);
        const speedMultiplier = (getCurrentSpeed() / BASE_PIPE_SPEED).toFixed(1);
        difficultyLabelEl.textContent = `Speed ${speedMultiplier}x`;

        if (score > 0 && score % 10 === 0) {
          audio.playMilestone();
          spawnFloatingText(bird.x, bird.y - 34, `${score}!`, "#4ADE80");
          spawnParticles(bird.x, bird.y - 10, 14, ["#4ADE80", "#FACC15", "#38BDF8", "#FFFFFF"], 140);
        } else {
          audio.playScore();
          spawnFloatingText(bird.x, bird.y - 30, "+1", "#FEF08A");
          spawnParticles(bird.x, bird.y - 10, 7, ["#FACC15", "#FFFFFF"], 140);
        }
      }
    }

    pipes = pipes.filter((pipe) => pipe.x + pipe.width > -40);

    if (checkCollisions()) {
      triggerCrash();
    }
  }

  // -------------------------------------------------------------------------
  // 11. Custom 2D Cartoon Canvas Rendering
  // -------------------------------------------------------------------------
  function drawSky() {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, PLAYABLE_HEIGHT);
    skyGrad.addColorStop(0, "#0ea5e9");
    skyGrad.addColorStop(0.58, "#38bdf8");
    skyGrad.addColorStop(1, "#bae6fd");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, GAME_WIDTH, PLAYABLE_HEIGHT);

    // Warm sun glow
    const sunGrad = ctx.createRadialGradient(388, 92, 8, 388, 92, 95);
    sunGrad.addColorStop(0, "rgba(254, 249, 195, 0.95)");
    sunGrad.addColorStop(0.35, "rgba(253, 224, 71, 0.42)");
    sunGrad.addColorStop(1, "rgba(253, 224, 71, 0)");
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(388, 92, 95, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCloud(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.beginPath();
    ctx.arc(0, 10, 22, 0, Math.PI * 2);
    ctx.arc(24, 2, 27, 0, Math.PI * 2);
    ctx.arc(50, 10, 22, 0, Math.PI * 2);
    ctx.arc(24, 16, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawHills() {
    // Distant cool hills
    ctx.fillStyle = "#7dd3fc";
    for (let offset = -GAME_WIDTH; offset <= GAME_WIDTH; offset += GAME_WIDTH) {
      const startX = offset - hillOffset * 0.5;
      ctx.beginPath();
      ctx.moveTo(startX, PLAYABLE_HEIGHT);
      ctx.quadraticCurveTo(startX + 120, PLAYABLE_HEIGHT - 120, startX + 240, PLAYABLE_HEIGHT);
      ctx.quadraticCurveTo(startX + 360, PLAYABLE_HEIGHT - 140, startX + 480, PLAYABLE_HEIGHT);
      ctx.closePath();
      ctx.fill();
    }

    // Midground emerald hills
    ctx.fillStyle = "#4ade80";
    for (let offset = -GAME_WIDTH; offset <= GAME_WIDTH; offset += GAME_WIDTH) {
      const startX = offset - hillOffset;
      ctx.beginPath();
      ctx.moveTo(startX, PLAYABLE_HEIGHT);
      ctx.quadraticCurveTo(startX + 90, PLAYABLE_HEIGHT - 74, startX + 190, PLAYABLE_HEIGHT);
      ctx.quadraticCurveTo(startX + 310, PLAYABLE_HEIGHT - 92, startX + 480, PLAYABLE_HEIGHT);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawPipeSegment(x, y, w, h, capAtBottom) {
    if (h <= 0) return;
    const pipeGrad = ctx.createLinearGradient(x, 0, x + w, 0);
    pipeGrad.addColorStop(0, "#16a34a");
    pipeGrad.addColorStop(0.22, "#86efac");
    pipeGrad.addColorStop(0.55, "#22c55e");
    pipeGrad.addColorStop(1, "#14532d");

    ctx.fillStyle = pipeGrad;
    ctx.strokeStyle = "#052e16";
    ctx.lineWidth = 3;

    // Main shaft
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    // Specular highlight stripe
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    ctx.fillRect(x + 11, y + 2, 10, Math.max(0, h - 4));

    // Rim cap
    const capHeight = 26;
    const capX = x - 5;
    const capW = w + 10;
    const capY = capAtBottom ? y + h - capHeight : y;

    ctx.fillStyle = pipeGrad;
    ctx.beginPath();
    ctx.roundRect(capX, capY, capW, capHeight, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
    ctx.fillRect(capX + 12, capY + 3, 12, capHeight - 6);
  }

  function drawPipes() {
    for (const pipe of pipes) {
      drawPipeSegment(pipe.x, -4, pipe.width, pipe.topHeight + 4, true);
      const bottomY = pipe.topHeight + pipe.gap;
      drawPipeSegment(pipe.x, bottomY, pipe.width, PLAYABLE_HEIGHT - bottomY + 4, false);
    }
  }

  function drawGround() {
    // Grass top strip
    ctx.fillStyle = "#22c55e";
    ctx.fillRect(0, PLAYABLE_HEIGHT, GAME_WIDTH, 18);

    ctx.fillStyle = "#4ade80";
    ctx.fillRect(0, PLAYABLE_HEIGHT, GAME_WIDTH, 6);

    // Repeating diagonal turf chevrons
    ctx.fillStyle = "#16a34a";
    for (let x = -48; x < GAME_WIDTH + 48; x += 24) {
      const drawX = x - (groundOffset % 24);
      ctx.beginPath();
      ctx.moveTo(drawX, PLAYABLE_HEIGHT + 6);
      ctx.lineTo(drawX + 12, PLAYABLE_HEIGHT + 6);
      ctx.lineTo(drawX + 4, PLAYABLE_HEIGHT + 18);
      ctx.lineTo(drawX - 8, PLAYABLE_HEIGHT + 18);
      ctx.closePath();
      ctx.fill();
    }

    // Soil base
    ctx.fillStyle = "#d97706";
    ctx.fillRect(0, PLAYABLE_HEIGHT + 18, GAME_WIDTH, GROUND_HEIGHT - 18);

    ctx.fillStyle = "#b45309";
    for (let x = -48; x < GAME_WIDTH + 48; x += 48) {
      const drawX = x - groundOffset;
      ctx.fillRect(drawX, PLAYABLE_HEIGHT + 28, 22, 10);
      ctx.fillRect(drawX + 20, PLAYABLE_HEIGHT + 52, 20, 10);
    }

    // Crisp ground border line
    ctx.fillStyle = "#052e16";
    ctx.fillRect(0, PLAYABLE_HEIGHT, GAME_WIDTH, 3);
  }

  function drawBird() {
    ctx.save();
    ctx.translate(bird.x, bird.y);
    ctx.rotate(bird.rotation);

    // Tail feathers
    ctx.fillStyle = "#eab308";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-16, -2);
    ctx.lineTo(-27, -8);
    ctx.lineTo(-24, 2);
    ctx.lineTo(-27, 8);
    ctx.lineTo(-15, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Main body
    const bodyGrad = ctx.createRadialGradient(-4, -6, 4, 0, 0, 24);
    bodyGrad.addColorStop(0, "#fef08a");
    bodyGrad.addColorStop(0.6, "#facc15");
    bodyGrad.addColorStop(1, "#eab308");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 21, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Soft cream belly
    ctx.fillStyle = "#fef9c3";
    ctx.beginPath();
    ctx.ellipse(2, 7, 13, 7, 0, 0, Math.PI);
    ctx.fill();

    // Rosy cheek
    ctx.fillStyle = "rgba(251, 113, 133, 0.65)";
    ctx.beginPath();
    ctx.arc(6, 4, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Expressive eye
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(9, -5, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(11.2, -5, gameState === STATE.DYING ? 2.2 : 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(12.2, -6.4, 1.2, 0, Math.PI * 2);
    ctx.fill();

    // Two-part orange beak
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.moveTo(15, -1);
    ctx.lineTo(29, 2);
    ctx.lineTo(15, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ea580c";
    ctx.beginPath();
    ctx.moveTo(15, 5);
    ctx.lineTo(26, 6);
    ctx.lineTo(15, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3-state animated wing
    const wingOffsets = [-5, 1, 6];
    const wingAngles = [-0.35, -0.05, 0.32];
    const wingY = wingOffsets[bird.wingFrame];
    const wingAngle = wingAngles[bird.wingFrame];

    ctx.save();
    ctx.translate(-5, wingY);
    ctx.rotate(wingAngle);
    ctx.fillStyle = "#fef9c3";
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawParticlesAndPopups() {
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const ft of floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = "900 24px Outfit, sans-serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#0f172a";
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  function render() {
    ctx.save();
    if (shakeTimer > 0) {
      const intensity = (shakeTimer / 0.28) * 8;
      ctx.translate(
        (Math.random() - 0.5) * intensity * 2,
        (Math.random() - 0.5) * intensity * 2
      );
    }

    drawSky();
    clouds.forEach((c) => drawCloud(c.x, c.y, c.scale));
    drawHills();
    drawPipes();
    drawGround();
    drawBird();
    drawParticlesAndPopups();

    if (flashAlpha > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha})`;
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    }
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // 12. Main Animation Loop
  // -------------------------------------------------------------------------
  function gameLoop(timestamp) {
    const rawDt = (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;
    const dt = Math.min(rawDt, 0.05); // Cap delta time to prevent jumps after tab switch

    update(dt, timestamp / 1000);
    render();
    window.requestAnimationFrame(gameLoop);
  }

  // -------------------------------------------------------------------------
  // 13. Backend API Integration (FastAPI + Offline Fallback)
  // -------------------------------------------------------------------------
  function readOfflineScores() {
    try {
      const raw = localStorage.getItem(STORAGE_OFFLINE_SCORES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveOfflineScore(playerName, points) {
    const entries = readOfflineScores();
    entries.push({
      id: `local-${Date.now()}`,
      player_name: playerName,
      score: points,
      created_at: new Date().toISOString(),
    });
    entries.sort((a, b) => b.score - a.score);
    const trimmed = entries.slice(0, 20).map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));
    localStorage.setItem(STORAGE_OFFLINE_SCORES_KEY, JSON.stringify(trimmed));
  }

  async function fetchGlobalBest() {
    try {
      const res = await fetch(`${API_BASE_URL}/scores/best`);
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      menuGlobalBestEl.textContent = String(data.best_score ?? 0);
    } catch {
      menuGlobalBestEl.textContent = String(bestScore);
    }
  }

  async function openLeaderboard() {
    audio.playClick();
    gameState = STATE.LEADERBOARD;
    showOnlyOverlay(leaderboardScreen);
    leaderboardSourceEl.textContent = "Loading Top 20 scores...";
    leaderboardBodyEl.innerHTML = '<tr><td colspan="3" class="empty-cell">Loading...</td></tr>';

    try {
      const response = await fetch(`${API_BASE_URL}/scores`);
      if (!response.ok) throw new Error("Backend unavailable");
      const rows = await response.json();
      leaderboardSourceEl.textContent = "Synced with Python FastAPI server";
      renderLeaderboardRows(rows);
    } catch {
      const offlineRows = readOfflineScores();
      leaderboardSourceEl.textContent = "Offline mode (showing local scores)";
      renderLeaderboardRows(offlineRows);
    }
  }

  function renderLeaderboardRows(rows) {
    if (!rows || rows.length === 0) {
      leaderboardBodyEl.innerHTML =
        '<tr><td colspan="3" class="empty-cell">No scores recorded yet. Play a round!</td></tr>';
      return;
    }

    leaderboardBodyEl.innerHTML = "";
    rows.slice(0, 20).forEach((entry, index) => {
      const tr = document.createElement("tr");
      const rank = entry.rank || index + 1;

      const rankTd = document.createElement("td");
      rankTd.textContent = `#${rank}`;

      const nameTd = document.createElement("td");
      nameTd.textContent = entry.player_name;

      const scoreTd = document.createElement("td");
      scoreTd.className = "right";
      scoreTd.textContent = String(entry.score);

      tr.append(rankTd, nameTd, scoreTd);
      leaderboardBodyEl.appendChild(tr);
    });
  }

  async function handleScoreSubmit(event) {
    event.preventDefault();
    if (scoreSavedForRun) return;

    const cleanName = playerNameInput.value.trim().slice(0, 24);
    if (!cleanName) {
      submitFeedbackEl.textContent = "Please enter your name.";
      return;
    }

    localStorage.setItem(STORAGE_PLAYER_NAME_KEY, cleanName);
    saveScoreBtn.disabled = true;
    saveScoreBtn.textContent = "Saving...";
    submitFeedbackEl.textContent = "";

    saveOfflineScore(cleanName, score);

    try {
      const res = await fetch(`${API_BASE_URL}/scores`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ player_name: cleanName, score }),
      });

      if (!res.ok) throw new Error("Server error");
      const saved = await res.json();
      scoreSavedForRun = true;
      saveScoreBtn.textContent = "Saved!";
      submitFeedbackEl.textContent = `Ranked #${saved.rank} on the leaderboard!`;
    } catch {
      scoreSavedForRun = true;
      saveScoreBtn.textContent = "Saved Locally";
      submitFeedbackEl.textContent = "Backend offline — score saved locally in browser.";
    }
  }

  // -------------------------------------------------------------------------
  // 14. Input Listeners (Mouse, Touch, Keyboard, UI Buttons)
  // -------------------------------------------------------------------------
  function syncAudioLabels() {
    menuMusicBtn.textContent = `Music: ${audio.musicEnabled ? "On" : "Off"}`;
    menuSfxBtn.textContent = `Sound FX: ${audio.sfxEnabled ? "On" : "Off"}`;
    muteIcon.textContent = audio.musicEnabled || audio.sfxEnabled ? "🔊" : "🔇";
  }

  canvas.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    if (gameState === STATE.PLAYING) {
      flapBird();
    }
  });

  window.addEventListener("keydown", (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
      return;
    }

    if (event.code === "Space" || event.code === "ArrowUp" || event.code === "KeyW") {
      event.preventDefault();
      if (gameState === STATE.PLAYING) {
        flapBird();
      } else if (gameState === STATE.MENU) {
        startNewGame();
      } else if (gameState === STATE.GAME_OVER) {
        startNewGame();
      }
    } else if (event.code === "KeyP" || event.code === "Escape") {
      if (gameState === STATE.PLAYING) {
        pauseGame();
      } else if (gameState === STATE.PAUSED) {
        resumeGame();
      }
    } else if (event.code === "KeyM") {
      const next = !(audio.musicEnabled || audio.sfxEnabled);
      audio.musicEnabled = next;
      audio.sfxEnabled = next;
      if (!next) audio.stopMusic();
      else if (gameState === STATE.PLAYING) audio.startMusic();
      syncAudioLabels();
    }
  });

  playBtn.addEventListener("click", startNewGame);
  restartBtn.addEventListener("click", startNewGame);
  pauseRestartBtn.addEventListener("click", startNewGame);
  resumeBtn.addEventListener("click", resumeGame);
  pauseBtn.addEventListener("click", pauseGame);
  pauseMenuBtn.addEventListener("click", returnToMenu);
  gameOverMenuBtn.addEventListener("click", returnToMenu);

  leaderboardBtn.addEventListener("click", openLeaderboard);
  refreshLeaderboardBtn.addEventListener("click", openLeaderboard);
  closeLeaderboardBtn.addEventListener("click", returnToMenu);
  leaderboardBackBtn.addEventListener("click", returnToMenu);

  submitScoreForm.addEventListener("submit", handleScoreSubmit);

  muteBtn.addEventListener("click", () => {
    const next = !(audio.musicEnabled || audio.sfxEnabled);
    audio.musicEnabled = next;
    audio.sfxEnabled = next;
    if (!next) audio.stopMusic();
    else if (gameState === STATE.PLAYING) audio.startMusic();
    syncAudioLabels();
  });

  menuMusicBtn.addEventListener("click", () => {
    audio.musicEnabled = !audio.musicEnabled;
    if (!audio.musicEnabled) audio.stopMusic();
    syncAudioLabels();
  });

  menuSfxBtn.addEventListener("click", () => {
    audio.sfxEnabled = !audio.sfxEnabled;
    if (audio.sfxEnabled) audio.playClick();
    syncAudioLabels();
  });

  // -------------------------------------------------------------------------
  // 15. Boot Game
  // -------------------------------------------------------------------------
  menuBestScoreEl.textContent = String(bestScore);
  syncAudioLabels();
  fetchGlobalBest();
  window.requestAnimationFrame(gameLoop);
})();
