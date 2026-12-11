import {FormEvent, useCallback, useEffect, useRef, useState} from 'react';
import {Pause, Play, RotateCcw, Trophy, Volume2, VolumeX} from 'lucide-react';
import {arcadeAudio} from '../audio/arcadeAudio';
import {
  fetchBestScore,
  fetchLeaderboard,
  getSavedBestScore,
  getSavedPlayerName,
  LeaderboardEntry,
  setSavedBestScore,
  submitPlayerScore,
} from '../services/leaderboardApi';

type GamePhase = 'MENU' | 'PLAYING' | 'PAUSED' | 'DYING' | 'GAME_OVER' | 'LEADERBOARD';

interface Pipe {
  x: number;
  width: number;
  topHeight: number;
  gap: number;
  passed: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface Cloud {
  x: number;
  y: number;
  scale: number;
  speed: number;
}

const GAME_WIDTH = 480;
const GAME_HEIGHT = 720;
const GROUND_HEIGHT = 96;
const PLAYABLE_HEIGHT = GAME_HEIGHT - GROUND_HEIGHT;

const GRAVITY = 1520;
const FLAP_VELOCITY = -455;
const MAX_FALL_SPEED = 660;
const BASE_PIPE_SPEED = 178;
const MAX_PIPE_SPEED = 295;
const BASE_PIPE_GAP = 168;
const MIN_PIPE_GAP = 128;
const PIPE_WIDTH = 74;
const PIPE_SPAWN_DISTANCE = 250;

function evaluateMedal(points: number): {
  label: string;
  bgClass: string;
  symbol: string;
} {
  if (points >= 50) {
    return {
      label: 'Platinum',
      bgClass: 'bg-gradient-to-br from-sky-100 to-sky-400 text-sky-950',
      symbol: '◆',
    };
  }
  if (points >= 30) {
    return {
      label: 'Gold',
      bgClass: 'bg-gradient-to-br from-yellow-200 to-amber-500 text-amber-950',
      symbol: '★',
    };
  }
  if (points >= 15) {
    return {
      label: 'Silver',
      bgClass: 'bg-gradient-to-br from-slate-100 to-slate-400 text-slate-900',
      symbol: '★',
    };
  }
  if (points >= 5) {
    return {
      label: 'Bronze',
      bgClass: 'bg-gradient-to-br from-orange-200 to-amber-700 text-orange-950',
      symbol: '★',
    };
  }
  return {
    label: 'Starter',
    bgClass: 'bg-slate-700 text-slate-300',
    symbol: '•',
  };
}

interface FlappyCanvasGameProps {
  onScoreSubmitted?: () => void;
}

export default function FlappyCanvasGame({onScoreSubmitted}: FlappyCanvasGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [phase, setPhase] = useState<GamePhase>('MENU');
  const [liveScore, setLiveScore] = useState(0);
  const [bestScore, setBestScore] = useState<number>(() => getSavedBestScore());
  const [worldBest, setWorldBest] = useState<number>(0);
  const [speedMultiplier, setSpeedMultiplier] = useState('1.0x');
  const [isNewRecord, setIsNewRecord] = useState(false);

  const [musicOn, setMusicOn] = useState(true);
  const [sfxOn, setSfxOn] = useState(true);

  const [playerName, setPlayerName] = useState(() => getSavedPlayerName());
  const [savingScore, setSavingScore] = useState(false);
  const [scoreSaved, setScoreSaved] = useState(false);
  const [submitMessage, setSubmitMessage] = useState('');

  const [leaderboardRows, setLeaderboardRows] = useState<LeaderboardEntry[]>([]);
  const [leaderboardSource, setLeaderboardSource] = useState<'server' | 'offline'>('server');
  const [loadingBoard, setLoadingBoard] = useState(false);

  // Mutable high-frequency game engine state (kept out of React re-render loop)
  const engineRef = useRef({
    phase: 'MENU' as GamePhase,
    score: 0,
    bestScore: getSavedBestScore(),
    distanceSinceLastPipe: PIPE_SPAWN_DISTANCE * 0.7,
    groundOffset: 0,
    hillOffset: 0,
    shakeTimer: 0,
    flashAlpha: 0,
    bird: {
      x: 132,
      y: PLAYABLE_HEIGHT * 0.44,
      vy: 0,
      radius: 17,
      rotation: 0,
      wingTimer: 0,
      wingFrame: 1,
    },
    pipes: [] as Pipe[],
    particles: [] as Particle[],
    floatingTexts: [] as FloatingText[],
    clouds: [
      {x: 60, y: 85, scale: 0.9, speed: 18},
      {x: 240, y: 145, scale: 1.15, speed: 24},
      {x: 410, y: 70, scale: 0.78, speed: 15},
      {x: 520, y: 190, scale: 0.95, speed: 21},
    ] as Cloud[],
  });

  const refreshWorldBest = useCallback(async () => {
    const serverBest = await fetchBestScore();
    setWorldBest(serverBest);
  }, []);

  useEffect(() => {
    refreshWorldBest();
    return () => {
      arcadeAudio.stopMusic();
    };
  }, [refreshWorldBest]);

  const spawnParticles = (
    x: number,
    y: number,
    count: number,
    colors: string[],
    gravity = 240
  ) => {
    const eng = engineRef.current;
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 55 + Math.random() * 175;
      eng.particles.push({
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
  };

  const spawnFloatingText = (x: number, y: number, text: string, color = '#FEF08A') => {
    engineRef.current.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.85,
      maxLife: 0.85,
    });
  };

  const flapBird = useCallback(() => {
    const eng = engineRef.current;
    if (eng.phase !== 'PLAYING') return;
    eng.bird.vy = FLAP_VELOCITY;
    eng.bird.wingFrame = 0;
    eng.bird.wingTimer = 0;
    arcadeAudio.playFlap();
    spawnParticles(eng.bird.x - 14, eng.bird.y + 6, 5, ['#FEF08A', '#FDE047', '#FFFFFF'], 220);
  }, []);

  const resetWorld = useCallback(() => {
    const eng = engineRef.current;
    eng.score = 0;
    eng.pipes = [];
    eng.particles = [];
    eng.floatingTexts = [];
    eng.distanceSinceLastPipe = PIPE_SPAWN_DISTANCE * 0.7;
    eng.shakeTimer = 0;
    eng.flashAlpha = 0;
    eng.bird.x = 132;
    eng.bird.y = PLAYABLE_HEIGHT * 0.44;
    eng.bird.vy = 0;
    eng.bird.rotation = 0;
    eng.bird.wingFrame = 1;
    setLiveScore(0);
    setSpeedMultiplier('1.0x');
    setIsNewRecord(false);
    setScoreSaved(false);
    setSubmitMessage('');
  }, []);

  const startGame = useCallback(() => {
    arcadeAudio.playClick();
    resetWorld();
    engineRef.current.phase = 'PLAYING';
    setPhase('PLAYING');
    arcadeAudio.startMusic();
    flapBird();
  }, [flapBird, resetWorld]);

  const pauseGame = useCallback(() => {
    if (engineRef.current.phase !== 'PLAYING') return;
    arcadeAudio.playClick();
    engineRef.current.phase = 'PAUSED';
    setPhase('PAUSED');
    arcadeAudio.stopMusic();
  }, []);

  const resumeGame = useCallback(() => {
    if (engineRef.current.phase !== 'PAUSED') return;
    arcadeAudio.playClick();
    engineRef.current.phase = 'PLAYING';
    setPhase('PLAYING');
    arcadeAudio.startMusic();
  }, []);

  const goToMenu = useCallback(() => {
    arcadeAudio.playClick();
    arcadeAudio.stopMusic();
    resetWorld();
    engineRef.current.phase = 'MENU';
    setPhase('MENU');
    refreshWorldBest();
  }, [refreshWorldBest, resetWorld]);

  const openInlineLeaderboard = useCallback(async () => {
    arcadeAudio.playClick();
    engineRef.current.phase = 'LEADERBOARD';
    setPhase('LEADERBOARD');
    setLoadingBoard(true);
    const result = await fetchLeaderboard();
    setLeaderboardRows(result.entries);
    setLeaderboardSource(result.source);
    setLoadingBoard(false);
  }, []);

  const toggleAllAudio = useCallback(() => {
    const next = !(arcadeAudio.musicEnabled || arcadeAudio.sfxEnabled);
    arcadeAudio.musicEnabled = next;
    arcadeAudio.sfxEnabled = next;
    setMusicOn(next);
    setSfxOn(next);
    if (!next) {
      arcadeAudio.stopMusic();
    } else if (engineRef.current.phase === 'PLAYING') {
      arcadeAudio.startMusic();
    }
  }, []);

  const toggleMusicOnly = () => {
    const next = !musicOn;
    arcadeAudio.musicEnabled = next;
    setMusicOn(next);
    if (!next) arcadeAudio.stopMusic();
  };

  const toggleSfxOnly = () => {
    const next = !sfxOn;
    arcadeAudio.sfxEnabled = next;
    setSfxOn(next);
    if (next) arcadeAudio.playClick();
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'KeyW') {
        event.preventDefault();
        const curPhase = engineRef.current.phase;
        if (curPhase === 'PLAYING') {
          flapBird();
        } else if (curPhase === 'MENU' || curPhase === 'GAME_OVER') {
          startGame();
        }
      } else if (event.code === 'KeyP' || event.code === 'Escape') {
        if (engineRef.current.phase === 'PLAYING') {
          pauseGame();
        } else if (engineRef.current.phase === 'PAUSED') {
          resumeGame();
        }
      } else if (event.code === 'KeyM') {
        toggleAllAudio();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [flapBird, pauseGame, resumeGame, startGame, toggleAllAudio]);

  // Main 60+ FPS Canvas Game Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const configureHiDPI = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = GAME_WIDTH * dpr;
      canvas.height = GAME_HEIGHT * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    configureHiDPI();
    window.addEventListener('resize', configureHiDPI);

    let rafId = 0;
    let lastTs = performance.now();

    const getSpeed = (pts: number) => Math.min(MAX_PIPE_SPEED, BASE_PIPE_SPEED + pts * 2.6);
    const getGap = (pts: number) => Math.max(MIN_PIPE_GAP, BASE_PIPE_GAP - pts * 0.9);

    const circleIntersectsRect = (
      cx: number,
      cy: number,
      r: number,
      rx: number,
      ry: number,
      rw: number,
      rh: number
    ) => {
      const closestX = Math.max(rx, Math.min(cx, rx + rw));
      const closestY = Math.max(ry, Math.min(cy, ry + rh));
      const dx = cx - closestX;
      const dy = cy - closestY;
      return dx * dx + dy * dy < r * r;
    };

    const triggerCrash = () => {
      const eng = engineRef.current;
      if (eng.phase !== 'PLAYING') return;
      eng.phase = 'DYING';
      setPhase('DYING');
      arcadeAudio.stopMusic();
      arcadeAudio.playCrash();
      eng.shakeTimer = 0.28;
      eng.flashAlpha = 0.72;
      eng.bird.vy = -190;
      spawnParticles(
        eng.bird.x,
        eng.bird.y,
        18,
        ['#F97316', '#EF4444', '#FACC15', '#FFFFFF'],
        420
      );
    };

    const finishGameOver = () => {
      const eng = engineRef.current;
      eng.phase = 'GAME_OVER';
      setPhase('GAME_OVER');

      if (eng.score > eng.bestScore) {
        eng.bestScore = eng.score;
        setSavedBestScore(eng.score);
        setBestScore(eng.score);
        setIsNewRecord(true);
      } else {
        setIsNewRecord(false);
      }
    };

    const update = (dt: number, nowSec: number) => {
      const eng = engineRef.current;

      if (eng.phase !== 'PAUSED') {
        eng.clouds.forEach((cloud) => {
          cloud.x -= cloud.speed * dt;
          if (cloud.x < -120) {
            cloud.x = GAME_WIDTH + 90;
            cloud.y = 55 + Math.random() * 170;
          }
        });
      }

      if (eng.shakeTimer > 0) eng.shakeTimer = Math.max(0, eng.shakeTimer - dt);
      if (eng.flashAlpha > 0) eng.flashAlpha = Math.max(0, eng.flashAlpha - dt * 2.4);

      eng.particles = eng.particles.filter((p) => {
        p.life -= dt;
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        return p.life > 0;
      });

      eng.floatingTexts = eng.floatingTexts.filter((ft) => {
        ft.life -= dt;
        ft.y -= 42 * dt;
        return ft.life > 0;
      });

      if (eng.phase === 'MENU' || eng.phase === 'LEADERBOARD') {
        const idleSpeed = BASE_PIPE_SPEED * 0.45;
        eng.groundOffset = (eng.groundOffset + idleSpeed * dt) % 48;
        eng.hillOffset = (eng.hillOffset + idleSpeed * 0.22 * dt) % GAME_WIDTH;
        eng.bird.y = PLAYABLE_HEIGHT * 0.44 + Math.sin(nowSec * 4.2) * 11;
        eng.bird.rotation = Math.sin(nowSec * 4.2) * 0.08;
        eng.bird.wingTimer += dt;
        if (eng.bird.wingTimer >= 0.13) {
          eng.bird.wingTimer = 0;
          eng.bird.wingFrame = (eng.bird.wingFrame + 1) % 3;
        }
        return;
      }

      if (eng.phase === 'PAUSED' || eng.phase === 'GAME_OVER') return;

      if (eng.phase === 'DYING') {
        eng.bird.vy = Math.min(MAX_FALL_SPEED + 120, eng.bird.vy + GRAVITY * dt);
        eng.bird.y += eng.bird.vy * dt;
        eng.bird.rotation = Math.min(Math.PI / 2, eng.bird.rotation + 5.2 * dt);
        if (eng.bird.y + eng.bird.radius >= PLAYABLE_HEIGHT) {
          eng.bird.y = PLAYABLE_HEIGHT - eng.bird.radius;
          finishGameOver();
        }
        return;
      }

      // Active Gameplay Physics
      const speed = getSpeed(eng.score);
      eng.groundOffset = (eng.groundOffset + speed * dt) % 48;
      eng.hillOffset = (eng.hillOffset + speed * 0.25 * dt) % GAME_WIDTH;

      eng.bird.vy = Math.min(MAX_FALL_SPEED, eng.bird.vy + GRAVITY * dt);
      eng.bird.y += eng.bird.vy * dt;

      const targetRot =
        eng.bird.vy < 0
          ? -0.42
          : Math.min(Math.PI / 2, ((eng.bird.vy - 40) / MAX_FALL_SPEED) * (Math.PI / 2));
      eng.bird.rotation += (targetRot - eng.bird.rotation) * Math.min(1, dt * 11);

      if (eng.bird.vy < 120) {
        eng.bird.wingTimer += dt;
        if (eng.bird.wingTimer >= 0.085) {
          eng.bird.wingTimer = 0;
          eng.bird.wingFrame = (eng.bird.wingFrame + 1) % 3;
        }
      } else {
        eng.bird.wingFrame = 1;
      }

      eng.distanceSinceLastPipe += speed * dt;
      if (eng.distanceSinceLastPipe >= PIPE_SPAWN_DISTANCE) {
        eng.distanceSinceLastPipe = 0;
        const gap = getGap(eng.score);
        const minTop = 76;
        const maxTop = PLAYABLE_HEIGHT - gap - 76;
        const topHeight = minTop + Math.random() * Math.max(20, maxTop - minTop);
        eng.pipes.push({
          x: GAME_WIDTH + 20,
          width: PIPE_WIDTH,
          topHeight,
          gap,
          passed: false,
        });
      }

      for (const pipe of eng.pipes) {
        pipe.x -= speed * dt;
        if (!pipe.passed && pipe.x + pipe.width / 2 < eng.bird.x) {
          pipe.passed = true;
          eng.score += 1;
          setLiveScore(eng.score);
          setSpeedMultiplier(`${(getSpeed(eng.score) / BASE_PIPE_SPEED).toFixed(1)}x`);

          if (eng.score > 0 && eng.score % 10 === 0) {
            arcadeAudio.playMilestone();
            spawnFloatingText(eng.bird.x, eng.bird.y - 34, `${eng.score}!`, '#4ADE80');
            spawnParticles(
              eng.bird.x,
              eng.bird.y - 10,
              14,
              ['#4ADE80', '#FACC15', '#38BDF8', '#FFFFFF'],
              140
            );
          } else {
            arcadeAudio.playScore();
            spawnFloatingText(eng.bird.x, eng.bird.y - 30, '+1', '#FEF08A');
            spawnParticles(eng.bird.x, eng.bird.y - 10, 7, ['#FACC15', '#FFFFFF'], 140);
          }
        }
      }

      eng.pipes = eng.pipes.filter((pipe) => pipe.x + pipe.width > -40);

      // Collision checks
      const hitRadius = eng.bird.radius - 3;
      if (eng.bird.y + hitRadius >= PLAYABLE_HEIGHT) {
        eng.bird.y = PLAYABLE_HEIGHT - hitRadius;
        triggerCrash();
        return;
      }
      if (eng.bird.y - hitRadius <= 0) {
        eng.bird.y = hitRadius;
        eng.bird.vy = 0;
      }

      for (const pipe of eng.pipes) {
        const hitTop = circleIntersectsRect(
          eng.bird.x,
          eng.bird.y,
          hitRadius,
          pipe.x,
          0,
          pipe.width,
          pipe.topHeight
        );
        const bottomY = pipe.topHeight + pipe.gap;
        const hitBottom = circleIntersectsRect(
          eng.bird.x,
          eng.bird.y,
          hitRadius,
          pipe.x,
          bottomY,
          pipe.width,
          PLAYABLE_HEIGHT - bottomY
        );
        if (hitTop || hitBottom) {
          triggerCrash();
          return;
        }
      }
    };

    const drawPipeSegment = (
      x: number,
      y: number,
      w: number,
      h: number,
      capAtBottom: boolean
    ) => {
      if (h <= 0) return;
      const pipeGrad = ctx.createLinearGradient(x, 0, x + w, 0);
      pipeGrad.addColorStop(0, '#16a34a');
      pipeGrad.addColorStop(0.22, '#86efac');
      pipeGrad.addColorStop(0.55, '#22c55e');
      pipeGrad.addColorStop(1, '#14532d');

      ctx.fillStyle = pipeGrad;
      ctx.strokeStyle = '#052e16';
      ctx.lineWidth = 3;

      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(x + 11, y + 2, 10, Math.max(0, h - 4));

      const capHeight = 26;
      const capX = x - 5;
      const capW = w + 10;
      const capY = capAtBottom ? y + h - capHeight : y;

      ctx.fillStyle = pipeGrad;
      ctx.beginPath();
      ctx.roundRect(capX, capY, capW, capHeight, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.fillRect(capX + 12, capY + 3, 12, capHeight - 6);
    };

    const render = () => {
      const eng = engineRef.current;
      ctx.save();
      if (eng.shakeTimer > 0) {
        const intensity = (eng.shakeTimer / 0.28) * 8;
        ctx.translate(
          (Math.random() - 0.5) * intensity * 2,
          (Math.random() - 0.5) * intensity * 2
        );
      }

      // Sky & sun glow
      const skyGrad = ctx.createLinearGradient(0, 0, 0, PLAYABLE_HEIGHT);
      skyGrad.addColorStop(0, '#0ea5e9');
      skyGrad.addColorStop(0.58, '#38bdf8');
      skyGrad.addColorStop(1, '#bae6fd');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, GAME_WIDTH, PLAYABLE_HEIGHT);

      const sunGrad = ctx.createRadialGradient(388, 92, 8, 388, 92, 95);
      sunGrad.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
      sunGrad.addColorStop(0.35, 'rgba(253, 224, 71, 0.42)');
      sunGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(388, 92, 95, 0, Math.PI * 2);
      ctx.fill();

      // Clouds
      eng.clouds.forEach((cloud) => {
        ctx.save();
        ctx.translate(cloud.x, cloud.y);
        ctx.scale(cloud.scale, cloud.scale);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.beginPath();
        ctx.arc(0, 10, 22, 0, Math.PI * 2);
        ctx.arc(24, 2, 27, 0, Math.PI * 2);
        ctx.arc(50, 10, 22, 0, Math.PI * 2);
        ctx.arc(24, 16, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Distant hills
      ctx.fillStyle = '#7dd3fc';
      for (let offset = -GAME_WIDTH; offset <= GAME_WIDTH; offset += GAME_WIDTH) {
        const startX = offset - eng.hillOffset * 0.5;
        ctx.beginPath();
        ctx.moveTo(startX, PLAYABLE_HEIGHT);
        ctx.quadraticCurveTo(startX + 120, PLAYABLE_HEIGHT - 120, startX + 240, PLAYABLE_HEIGHT);
        ctx.quadraticCurveTo(startX + 360, PLAYABLE_HEIGHT - 140, startX + 480, PLAYABLE_HEIGHT);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = '#4ade80';
      for (let offset = -GAME_WIDTH; offset <= GAME_WIDTH; offset += GAME_WIDTH) {
        const startX = offset - eng.hillOffset;
        ctx.beginPath();
        ctx.moveTo(startX, PLAYABLE_HEIGHT);
        ctx.quadraticCurveTo(startX + 90, PLAYABLE_HEIGHT - 74, startX + 190, PLAYABLE_HEIGHT);
        ctx.quadraticCurveTo(startX + 310, PLAYABLE_HEIGHT - 92, startX + 480, PLAYABLE_HEIGHT);
        ctx.closePath();
        ctx.fill();
      }

      // Pipes
      for (const pipe of eng.pipes) {
        drawPipeSegment(pipe.x, -4, pipe.width, pipe.topHeight + 4, true);
        const bottomY = pipe.topHeight + pipe.gap;
        drawPipeSegment(pipe.x, bottomY, pipe.width, PLAYABLE_HEIGHT - bottomY + 4, false);
      }

      // Ground
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(0, PLAYABLE_HEIGHT, GAME_WIDTH, 18);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(0, PLAYABLE_HEIGHT, GAME_WIDTH, 6);

      ctx.fillStyle = '#16a34a';
      for (let x = -48; x < GAME_WIDTH + 48; x += 24) {
        const drawX = x - (eng.groundOffset % 24);
        ctx.beginPath();
        ctx.moveTo(drawX, PLAYABLE_HEIGHT + 6);
        ctx.lineTo(drawX + 12, PLAYABLE_HEIGHT + 6);
        ctx.lineTo(drawX + 4, PLAYABLE_HEIGHT + 18);
        ctx.lineTo(drawX - 8, PLAYABLE_HEIGHT + 18);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = '#d97706';
      ctx.fillRect(0, PLAYABLE_HEIGHT + 18, GAME_WIDTH, GROUND_HEIGHT - 18);

      ctx.fillStyle = '#b45309';
      for (let x = -48; x < GAME_WIDTH + 48; x += 48) {
        const drawX = x - eng.groundOffset;
        ctx.fillRect(drawX, PLAYABLE_HEIGHT + 28, 22, 10);
        ctx.fillRect(drawX + 20, PLAYABLE_HEIGHT + 52, 20, 10);
      }

      ctx.fillStyle = '#052e16';
      ctx.fillRect(0, PLAYABLE_HEIGHT, GAME_WIDTH, 3);

      // Bird
      const b = eng.bird;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rotation);

      ctx.fillStyle = '#eab308';
      ctx.strokeStyle = '#0f172a';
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

      const bodyGrad = ctx.createRadialGradient(-4, -6, 4, 0, 0, 24);
      bodyGrad.addColorStop(0, '#fef08a');
      bodyGrad.addColorStop(0.6, '#facc15');
      bodyGrad.addColorStop(1, '#eab308');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 21, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.ellipse(2, 7, 13, 7, 0, 0, Math.PI);
      ctx.fill();

      ctx.fillStyle = 'rgba(251, 113, 133, 0.65)';
      ctx.beginPath();
      ctx.arc(6, 4, 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(9, -5, 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(11.2, -5, eng.phase === 'DYING' ? 2.2 : 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(12.2, -6.4, 1.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(15, -1);
      ctx.lineTo(29, 2);
      ctx.lineTo(15, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(15, 5);
      ctx.lineTo(26, 6);
      ctx.lineTo(15, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const wingOffsets = [-5, 1, 6];
      const wingAngles = [-0.35, -0.05, 0.32];
      ctx.save();
      ctx.translate(-5, wingOffsets[b.wingFrame]);
      ctx.rotate(wingAngles[b.wingFrame]);
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.restore();

      // Particles & Floating Popups
      for (const p of eng.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const ft of eng.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        ctx.font = '900 24px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#0f172a';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      if (eng.flashAlpha > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${eng.flashAlpha})`;
        ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;
      update(dt, now / 1000);
      render();
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', configureHiDPI);
    };
  }, []);

  const handleSaveScore = async (event: FormEvent) => {
    event.preventDefault();
    if (scoreSaved || savingScore) return;
    const clean = playerName.trim();
    if (!clean) {
      setSubmitMessage('Please enter your player name.');
      return;
    }

    setSavingScore(true);
    setSubmitMessage('');
    const result = await submitPlayerScore(clean, liveScore);
    setSavingScore(false);
    setScoreSaved(true);
    setSubmitMessage(
      result.source === 'server'
        ? `Saved! Currently ranked #${result.entry.rank}.`
        : 'Saved locally in your browser.'
    );
    refreshWorldBest();
    onScoreSubmitted?.();
  };

  const medal = evaluateMedal(liveScore);
  const soundEnabled = musicOn || sfxOn;

  return (
    <div className="relative w-full max-w-[460px] aspect-[2/3] max-h-[calc(100dvh-110px)] rounded-3xl overflow-hidden bg-sky-400 shadow-2xl ring-4 ring-white/15 select-none">
      <canvas
        ref={canvasRef}
        onPointerDown={(e) => {
          e.preventDefault();
          if (phase === 'PLAYING') flapBird();
        }}
        className="block w-full h-full touch-manipulation cursor-pointer"
      />

      {/* Gameplay HUD */}
      {(phase === 'PLAYING' || phase === 'DYING') && (
        <div className="absolute inset-0 pointer-events-none p-4 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <div className="font-display text-5xl font-black leading-none text-white drop-shadow-[0_3px_0_#0f172a] tabular-nums">
                {liveScore}
              </div>
              <div className="mt-1 font-mono text-xs font-bold text-white/95 drop-shadow-[0_1px_3px_rgba(15,23,42,0.85)]">
                Speed {speedMultiplier}
              </div>
            </div>
            <div className="flex items-center gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={toggleAllAudio}
                aria-label="Toggle Sound"
                title="Toggle Sound (M)"
                className="w-11 h-11 rounded-xl bg-slate-950/50 backdrop-blur-md border border-white/30 text-white flex items-center justify-center hover:bg-slate-950/75 active:scale-95 transition"
              >
                {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
              </button>
              <button
                type="button"
                onClick={pauseGame}
                aria-label="Pause Game"
                title="Pause (P)"
                className="w-11 h-11 rounded-xl bg-slate-950/50 backdrop-blur-md border border-white/30 text-white flex items-center justify-center hover:bg-slate-950/75 active:scale-95 transition"
              >
                <Pause className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SCREEN 1: MAIN MENU */}
      {phase === 'MENU' && (
        <div className="absolute inset-0 bg-slate-950/30 backdrop-blur-[3px] flex items-center justify-center p-5">
          <div className="w-full rounded-2xl bg-slate-900/90 border border-white/15 p-6 shadow-2xl backdrop-blur-md">
            <div className="text-center mb-5">
              <h2 className="font-display text-4xl font-black tracking-tight text-yellow-300 drop-shadow-[0_4px_0_#b45309]">
                FLAPPY <span className="text-white drop-shadow-[0_4px_0_#0369a1]">BIRD</span>
              </h2>
              <p className="mt-1.5 text-sm text-slate-300 font-medium">
                Tap, click, or press Space to soar through the pipes
              </p>
            </div>

            <div className="grid grid-cols-2 divide-x divide-white/10 rounded-xl bg-slate-800/80 border border-white/10 py-3 px-4 mb-4">
              <div className="text-center pr-3">
                <div className="text-xs text-slate-400 font-medium">Personal Best</div>
                <div className="font-display text-2xl font-extrabold text-yellow-300 tabular-nums">
                  {bestScore}
                </div>
              </div>
              <div className="text-center pl-3">
                <div className="text-xs text-slate-400 font-medium">World Record</div>
                <div className="font-display text-2xl font-extrabold text-emerald-300 tabular-nums">
                  {worldBest}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={startGame}
                className="w-full min-h-12 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 text-emerald-950 font-display text-lg font-extrabold shadow-[0_4px_0_#14532d] hover:brightness-105 active:translate-y-0.5 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                Play Now
              </button>
              <button
                type="button"
                onClick={openInlineLeaderboard}
                className="w-full min-h-11 rounded-xl bg-slate-800 border border-white/15 text-white font-display font-bold hover:bg-slate-700 active:scale-[0.99] transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trophy className="w-4 h-4 text-yellow-300" />
                Leaderboard
              </button>
            </div>

            <div className="mt-4 rounded-xl bg-slate-950/55 border border-white/10 p-3.5 text-xs text-slate-300 space-y-1.5">
              <div className="font-display text-sm font-bold text-white">How to Play</div>
              <p>Click, tap the screen, or press Space / Up Arrow to flap.</p>
              <p>Score points by clearing pipe gaps. Press P anytime to pause.</p>
            </div>

            <div className="mt-4 flex items-center justify-center gap-3 text-xs text-slate-300 font-semibold">
              <button
                type="button"
                onClick={toggleMusicOnly}
                className="hover:text-yellow-300 transition cursor-pointer"
              >
                Music: {musicOn ? 'On' : 'Off'}
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={toggleSfxOnly}
                className="hover:text-yellow-300 transition cursor-pointer"
              >
                Sound FX: {sfxOn ? 'On' : 'Off'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE OVERLAY */}
      {phase === 'PAUSED' && (
        <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="w-full rounded-2xl bg-slate-900/95 border border-white/15 p-6 shadow-2xl text-center">
            <h2 className="font-display text-2xl font-extrabold text-white">Game Paused</h2>
            <p className="mt-1 text-sm text-slate-300">Ready when you are.</p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={resumeGame}
                className="w-full min-h-12 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 text-emerald-950 font-display font-extrabold shadow-[0_4px_0_#14532d] cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={startGame}
                className="w-full min-h-11 rounded-xl bg-slate-800 border border-white/15 text-white font-display font-bold hover:bg-slate-700 cursor-pointer"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={goToMenu}
                className="w-full min-h-11 rounded-xl border border-white/15 text-slate-300 font-display font-semibold hover:bg-slate-800/60 cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SCREEN 3: GAME OVER */}
      {phase === 'GAME_OVER' && (
        <div className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="w-full rounded-2xl bg-slate-900/95 border border-white/15 p-6 shadow-2xl">
            <h2 className="font-display text-3xl font-black text-center text-rose-300 mb-4">
              Game Over
            </h2>

            <div className="grid grid-cols-[88px_1fr] gap-4 items-center rounded-xl bg-slate-800/85 border border-white/10 p-4 mb-4">
              <div className="flex flex-col items-center gap-1.5">
                <div
                  className={`w-14 h-14 rounded-full flex items-center justify-center text-2xl font-black border-2 border-white/40 ${medal.bgClass}`}
                >
                  {medal.symbol}
                </div>
                <span className="text-xs font-bold text-slate-300">{medal.label}</span>
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between text-sm text-slate-300">
                  <span>Final Score</span>
                  <strong className="font-display text-2xl text-white tabular-nums">
                    {liveScore}
                  </strong>
                </div>
                <div className="flex items-baseline justify-between text-sm text-slate-300">
                  <span>Best Score</span>
                  <strong className="font-display text-2xl text-yellow-300 tabular-nums">
                    {bestScore}
                  </strong>
                </div>
                {isNewRecord && (
                  <p className="text-xs font-bold text-emerald-400">New Personal Best!</p>
                )}
              </div>
            </div>

            <form onSubmit={handleSaveScore} className="flex gap-2">
              <input
                type="text"
                maxLength={24}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Enter name for leaderboard"
                className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-slate-950/80 border border-white/20 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
              <button
                type="submit"
                disabled={savingScore || scoreSaved}
                className="px-4 h-11 rounded-xl bg-gradient-to-b from-yellow-300 to-amber-500 text-amber-950 font-display font-extrabold text-sm shadow-[0_3px_0_#92400e] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {savingScore ? 'Saving...' : scoreSaved ? 'Saved' : 'Save'}
              </button>
            </form>
            <p className="min-h-5 mt-2 text-xs text-center text-yellow-300" aria-live="polite">
              {submitMessage}
            </p>

            <div className="grid grid-cols-2 gap-2.5 mt-3">
              <button
                type="button"
                onClick={startGame}
                className="min-h-11 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 text-emerald-950 font-display font-extrabold shadow-[0_3px_0_#14532d] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
              <button
                type="button"
                onClick={goToMenu}
                className="min-h-11 rounded-xl bg-slate-800 border border-white/15 text-white font-display font-bold hover:bg-slate-700 cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SCREEN 4: INLINE LEADERBOARD */}
      {phase === 'LEADERBOARD' && (
        <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="w-full max-h-[90%] rounded-2xl bg-slate-900/95 border border-white/15 p-5 shadow-2xl flex flex-col">
            <div className="flex items-start justify-between gap-2 mb-3">
              <div>
                <h2 className="font-display text-xl font-extrabold text-white">
                  Top 20 Leaderboard
                </h2>
                <p className="text-xs text-slate-400">
                  {leaderboardSource === 'server'
                    ? 'Synced with score server'
                    : 'Offline browser storage'}
                </p>
              </div>
              <button
                type="button"
                onClick={goToMenu}
                aria-label="Close Leaderboard"
                className="w-9 h-9 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 min-h-[220px] max-h-[360px] overflow-y-auto rounded-xl border border-white/10 bg-slate-950/65">
              <table className="w-full text-sm border-collapse">
                <thead className="sticky top-0 bg-slate-800 text-xs text-slate-300">
                  <tr>
                    <th className="py-2.5 px-3 text-left font-bold">Rank</th>
                    <th className="py-2.5 px-3 text-left font-bold">Player</th>
                    <th className="py-2.5 px-3 text-right font-bold">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingBoard ? (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-slate-400">
                        Loading leaderboard...
                      </td>
                    </tr>
                  ) : leaderboardRows.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-slate-400">
                        No scores yet. Play a round to set the first record!
                      </td>
                    </tr>
                  ) : (
                    leaderboardRows.map((entry, idx) => (
                      <tr key={entry.id} className="border-t border-white/5">
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-300 tabular-nums">
                          #{entry.rank || idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-white truncate max-w-[170px]">
                          {entry.player_name}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-yellow-300 tabular-nums">
                          {entry.score}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 gap-2.5 mt-3">
              <button
                type="button"
                onClick={openInlineLeaderboard}
                className="min-h-10 rounded-xl bg-slate-800 border border-white/15 text-white font-display font-bold text-sm hover:bg-slate-700 cursor-pointer"
              >
                Refresh
              </button>
              <button
                type="button"
                onClick={goToMenu}
                className="min-h-10 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 text-emerald-950 font-display font-extrabold text-sm cursor-pointer"
              >
                Back to Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
