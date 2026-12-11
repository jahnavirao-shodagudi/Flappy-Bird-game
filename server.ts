import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import JSZip from 'jszip';
import {createServer as createViteServer} from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FLAPPY_DIR = path.join(__dirname, 'FLAPPY-DASH');
const SCORES_FILE = path.join(FLAPPY_DIR, 'backend', 'scores.json');
const MAX_LEADERBOARD_SIZE = 20;

interface ScoreRecord {
  id: string;
  player_name: string;
  score: number;
  created_at: string;
}

function ensureScoresFile(): void {
  const dir = path.dirname(SCORES_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, {recursive: true});
  }
  if (!fs.existsSync(SCORES_FILE)) {
    fs.writeFileSync(SCORES_FILE, '[]', 'utf-8');
  }
}

function readScores(): ScoreRecord[] {
  ensureScoresFile();
  try {
    const raw = fs.readFileSync(SCORES_FILE, 'utf-8').trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeScores(scores: ScoreRecord[]): void {
  ensureScoresFile();
  fs.writeFileSync(SCORES_FILE, JSON.stringify(scores, null, 2), 'utf-8');
}

function sortAndRank(scores: ScoreRecord[], limit = MAX_LEADERBOARD_SIZE) {
  return [...scores]
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return String(a.created_at).localeCompare(String(b.created_at));
    })
    .slice(0, limit)
    .map((entry, idx) => ({
      id: entry.id,
      rank: idx + 1,
      player_name: entry.player_name,
      score: entry.score,
      created_at: entry.created_at,
    }));
}

function addDirectoryToZip(zip: JSZip, dirPath: string, zipFolderPrefix = 'FLAPPY-DASH') {
  const entries = fs.readdirSync(dirPath, {withFileTypes: true});
  for (const entry of entries) {
    if (
      entry.name === 'node_modules' ||
      entry.name === '__pycache__' ||
      entry.name === '.venv' ||
      entry.name === 'venv'
    ) {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    const relZipPath = `${zipFolderPrefix}/${entry.name}`;
    if (entry.isDirectory()) {
      addDirectoryToZip(zip, fullPath, relZipPath);
    } else {
      zip.file(relZipPath, fs.readFileSync(fullPath));
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // REST API Endpoints matching FLAPPY-DASH Python FastAPI specification
  app.get('/api/health', (_req, res) => {
    ensureScoresFile();
    res.json({
      status: 'ok',
      service: 'flappy-dash-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/scores', (_req, res) => {
    const scores = readScores();
    res.json(sortAndRank(scores, MAX_LEADERBOARD_SIZE));
  });

  app.get('/api/scores/best', (_req, res) => {
    const scores = readScores();
    if (scores.length === 0) {
      return res.json({best_score: 0, player_name: null});
    }
    const [top] = sortAndRank(scores, 1);
    return res.json({
      best_score: top.score,
      player_name: top.player_name,
    });
  });

  app.post('/api/scores', (req, res) => {
    const rawName = typeof req.body?.player_name === 'string' ? req.body.player_name : '';
    const cleanedName = rawName.trim().replace(/\s+/g, ' ').slice(0, 24);
    const parsedScore = Number(req.body?.score);

    if (!cleanedName) {
      return res.status(422).json({detail: 'Player name is required (1-24 characters).'});
    }
    if (!Number.isInteger(parsedScore) || parsedScore < 0 || parsedScore > 99999) {
      return res.status(422).json({detail: 'Score must be an integer between 0 and 99999.'});
    }

    const scores = readScores();
    const newEntry: ScoreRecord = {
      id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      player_name: cleanedName,
      score: parsedScore,
      created_at: new Date().toISOString(),
    };
    scores.push(newEntry);

    const sortedAll = [...scores].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return String(a.created_at).localeCompare(String(b.created_at));
    });
    writeScores(sortedAll.slice(0, 200));

    const ranked = sortAndRank(sortedAll, sortedAll.length);
    const createdRanked = ranked.find((item) => item.id === newEntry.id);
    return res.status(201).json(createdRanked ?? {...newEntry, rank: ranked.length});
  });

  // Download complete standalone FLAPPY-DASH project as ZIP
  app.get('/api/download-zip', async (_req, res) => {
    try {
      if (!fs.existsSync(FLAPPY_DIR)) {
        return res.status(404).json({detail: 'FLAPPY-DASH directory not found.'});
      }
      const zip = new JSZip();
      addDirectoryToZip(zip, FLAPPY_DIR, 'FLAPPY-DASH');
      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: {level: 9},
      });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="FLAPPY-DASH.zip"');
      res.setHeader('Content-Length', String(buffer.length));
      return res.send(buffer);
    } catch (error) {
      console.error('ZIP generation failed:', error);
      return res.status(500).json({detail: 'Failed to package FLAPPY-DASH.zip'});
    }
  });

  // Serve Vite in dev or built dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Flappy Bird server running on http://localhost:${port}`);
  });
}

startServer();
