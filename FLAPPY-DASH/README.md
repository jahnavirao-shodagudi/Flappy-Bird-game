# FLAPPY BIRD — Complete 2D Arcade Game & Beginner's Guide

Welcome to **FLAPPY BIRD**, a polished 2D arcade game built from scratch using **HTML5 Canvas**, **CSS3**, **Vanilla JavaScript**, and a **Python FastAPI** backend.

---

## Project Structure

```text
FLAPPY-DASH/
├── frontend/
│   ├── index.html          # Game screens, HUD, overlays, and canvas element
│   ├── style.css           # Responsive arcade UI styling (desktop & mobile)
│   ├── game.js             # 2D Canvas engine, physics, audio, and API fetch()
│   └── assets/
│       ├── images/         # Custom SVG sprite & texture references
│       ├── sounds/         # Procedural Web Audio synthesizer manifest
│       └── animations/     # Particle burst presets
├── backend/
│   ├── main.py             # FastAPI REST API + validation + CORS
│   ├── requirements.txt    # Python dependencies (FastAPI, Uvicorn, Pydantic)
│   └── scores.json         # Persistent JSON leaderboard storage
├── README.md               # This complete beginner guide
└── .gitignore
```

---

## Step-by-Step Beginner's Explanation

### 1. What is a 2D game?
A **2D game** takes place on a flat two-dimensional grid using **X** (horizontal, left-to-right) and **Y** (vertical, top-to-bottom) coordinates. Every object on screen—such as the bird, pipes, clouds, and ground—has a position `(x, y)` and a size `(width, height)`. To create motion, we update those coordinates slightly many times per second (usually 60 frames per second) and redraw the scene.

### 2. What is HTML Canvas?
The `<canvas>` element is a drawable pixel region inside an HTML page. Using JavaScript's `canvas.getContext("2d")`, we get a drawing brush (`ctx`) capable of painting gradients, rectangles (`fillRect`), circles (`arc`), rotated shapes (`ctx.rotate`), and crisp text—all directly in the browser without needing external plugins or paid engines.

### 3. How does the game loop work?
Unlike normal websites that only react when you click a button, a game runs a continuous **Game Loop** via `window.requestAnimationFrame(gameLoop)`. Every ~16.6 milliseconds (60 FPS), the loop executes two steps:
1. **`update(dt)`**: Calculates how many seconds passed since the last frame (`dt`, or *delta time*) and moves the bird, pipes, clouds, and particles forward. Multiplying speeds by `dt` makes the game run at the exact same speed on 60Hz, 120Hz, and 144Hz monitors!
2. **`render()`**: Clears and redraws the sky, clouds, hills, pipes, ground, bird, and particles from back to front.

### 4. How does gravity work?
Gravity is a constant downward acceleration (`GRAVITY = 1520` pixels per second squared). Every frame:
- We add gravity to the bird's vertical speed: `bird.vy += GRAVITY * dt`
- We add that vertical speed to the bird's vertical position: `bird.y += bird.vy * dt`
Because `vy` grows larger every millisecond, the bird falls faster and faster—just like real gravity!

### 5. How does bird movement work?
In a Flappy Bird-style game, the bird actually stays at a fixed horizontal spot (`bird.x = 132`) while the world scrolls toward the left—creating the illusion of flying forward!
When you click, tap, or press `Space`, we instantly set `bird.vy = -455` (negative `y` points **upward** on Canvas). Then gravity smoothly pulls it back down. We also rotate the bird (`bird.rotation`) upward (`-25°`) during a flap and tilt its nose downward (up to `+90°`) as it dives, while cycling through 3 wing positions (`up`, `mid`, `down`).

### 6. How are pipes generated?
We track how far the world has scrolled (`distanceSinceLastPipe`). Every `250px` of travel, `spawnPipe()` creates a new pipe pair just off the right edge of the screen (`x = 480 + 20`) with a randomized `topHeight` inside safe upper and lower margins. The gap starts generous (`168px`) for beginners and gradually tightens down to `128px` as your score climbs, while pipe speed rises smoothly from `178 px/s` up to `295 px/s`.

### 7. How does collision detection work?
To detect if the bird hits a pipe or the ground, we test **Circle-vs-Rectangle (AABB)** overlap in `circleIntersectsRect()`:
- Find the closest point `(closestX, closestY)` on the pipe rectangle to the center of the bird `(bird.x, bird.y)`.
- Measure the distance between that closest point and the bird's center.
- If the distance is less than the bird's hitbox radius, a collision occurred and `triggerCrash()` starts the Game Over sequence!

### 8. How does scoring work?
Each pipe stores a `passed: false` flag. Once the pipe's horizontal center moves to the left of the bird (`pipe.x + pipe.width / 2 < bird.x`) and `passed` is still `false`, we flip `passed = true`, increment `score += 1`, play a synthesized chime, and spawn a `+1` floating popup! Best scores are saved both in `localStorage` and on the Python backend.

### 9. How does JavaScript connect to Python?
The JavaScript frontend talks to the Python FastAPI backend over HTTP using the built-in `fetch()` API:
- `GET /api/health` checks if the Python server is awake.
- `GET /api/scores` fetches the Top 20 leaderboard JSON array.
- `GET /api/scores/best` fetches the highest score.
- `POST /api/scores` sends `{ "player_name": "...", "score": 12 }` in JSON format to save your run into `backend/scores.json`.
If the Python server isn't running, `try / catch` blocks automatically fall back to browser `localStorage` so the game remains 100% playable offline!

### 10. How do I run the project in VS Code on Windows?

Open **VS Code**, open the `FLAPPY-DASH` folder (`File -> Open Folder...`), and open two terminals (`Terminal -> New Terminal`).

#### Terminal 1 — Start the Python FastAPI Backend (Windows CMD / PowerShell)
```bat
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```
Verify the backend works by opening `http://127.0.0.1:8000/api/health` or interactive API docs at `http://127.0.0.1:8000/docs` in Google Chrome.

#### Terminal 2 — Start the Frontend (Windows CMD / PowerShell)
```bat
cd frontend
python -m http.server 5500
```
*(Alternatively, install the **Live Server** extension in VS Code, right-click `frontend/index.html`, and choose **Open with Live Server**.)*

Now open **Google Chrome** and visit:
`http://127.0.0.1:5500`

---

## Controls
- **Flap**: Click, Tap screen, `Space`, `↑` (Up Arrow), or `W`
- **Pause / Resume**: `P` or `Escape` or Pause button
- **Mute / Unmute Audio**: `M` or Sound button
