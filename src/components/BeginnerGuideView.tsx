const GUIDE_TOPICS = [
  {
    num: '01',
    title: 'What is a 2D game?',
    body: 'A 2D game lives on a flat X/Y coordinate grid. Every item on screen—the bird, green pipes, drifting clouds, and scrolling ground—has an (x, y) position and size. By shifting those positions slightly every frame, smooth arcade motion emerges.',
  },
  {
    num: '02',
    title: 'What is HTML Canvas?',
    body: 'The <canvas> element is a programmable drawing surface built into every browser. Using canvas.getContext("2d"), JavaScript paints sky gradients, circles, rotated bird wings, and textured pipes at 60+ frames per second with zero external plugins.',
  },
  {
    num: '03',
    title: 'How does the game loop work?',
    body: 'window.requestAnimationFrame() runs roughly 60 times a second. Each tick measures delta time (dt = seconds since last frame), calls update(dt) to advance physics, and calls render() to draw the new frame. Using dt keeps speed identical on 60Hz and 144Hz screens.',
  },
  {
    num: '04',
    title: 'How does gravity work?',
    body: 'Gravity is constant downward acceleration (1520 px/s²). Each frame adds gravity * dt to the bird’s vertical speed (vy), then adds vy * dt to bird.y—creating realistic, weighty arc trajectories.',
  },
  {
    num: '05',
    title: 'How does bird movement work?',
    body: 'The bird stays anchored horizontally at x = 132 while pipes and ground scroll left. Pressing Space, clicking, or tapping sets bird.vy = -455 (upward on Canvas), pitches the bird upward to -25°, and animates three distinct wing frames.',
  },
  {
    num: '06',
    title: 'How are pipes generated?',
    body: 'Every 250 pixels of horizontal travel, spawnPipe() adds a top and bottom pipe pair off the right edge with a randomized gap position. As your score rises, pipe speed scales smoothly from 178 to 295 px/s and the gap tightens from 168px to 128px.',
  },
  {
    num: '07',
    title: 'How does collision detection work?',
    body: 'We check Circle-vs-Rectangle overlap between the bird’s forgiving circular hitbox and each pipe rectangle (plus the ground). If the closest point on a pipe rectangle is closer than the bird radius, Game Over triggers immediately.',
  },
  {
    num: '08',
    title: 'How does scoring work?',
    body: 'Each pipe holds a passed boolean. Once the pipe center crosses behind bird.x, passed flips to true, score increments by 1, a chime plays, and a +1 floating popup appears. Personal bests persist in localStorage and the backend.',
  },
  {
    num: '09',
    title: 'How does JavaScript connect to Python?',
    body: 'The browser uses fetch() to call FastAPI endpoints: GET /api/health, GET /api/scores, GET /api/scores/best, and POST /api/scores. If the Python server is offline, try/catch falls back cleanly to browser localStorage.',
  },
  {
    num: '10',
    title: 'Run the project in VS Code (Windows)',
    body: 'Open the FLAPPY-DASH folder in VS Code and run the two commands below in separate Windows terminals, then open http://127.0.0.1:5500 in Google Chrome.',
  },
];

export default function BeginnerGuideView() {
  return (
    <section className="w-full max-w-4xl mx-auto px-4 py-8 space-y-6">
      <div className="rounded-2xl bg-[#111c33] border border-white/10 p-6">
        <h1 className="font-display text-2xl font-extrabold text-white">
          Beginner’s Guide
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Step-by-step explanation of every game system and how the HTML5 Canvas frontend connects to the Python FastAPI backend.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {GUIDE_TOPICS.map((topic) => (
          <article
            key={topic.num}
            className="rounded-2xl bg-[#111c33] border border-white/10 p-5 space-y-2"
          >
            <h2 className="font-display text-lg font-bold text-white">
              <span className="text-yellow-300 mr-2 font-mono text-sm">{topic.num}.</span>
              {topic.title}
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">{topic.body}</p>
          </article>
        ))}
      </div>

      <div className="rounded-2xl bg-[#111c33] border border-white/10 p-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-white">
          Exact Windows Terminal Commands (VS Code)
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-slate-950/80 border border-white/10 p-4">
            <div className="text-xs font-bold text-emerald-300 mb-2">
              Terminal 1 · Python FastAPI Backend
            </div>
            <pre className="font-mono text-xs text-slate-200 overflow-x-auto leading-relaxed">
{`cd backend
python -m venv venv
venv\\Scripts\\activate
pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000`}
            </pre>
          </div>

          <div className="rounded-xl bg-slate-950/80 border border-white/10 p-4">
            <div className="text-xs font-bold text-sky-300 mb-2">
              Terminal 2 · Frontend Web Server
            </div>
            <pre className="font-mono text-xs text-slate-200 overflow-x-auto leading-relaxed">
{`cd frontend
python -m http.server 5500`}
            </pre>
            <p className="mt-3 text-xs text-slate-400">
              Then open Google Chrome to{' '}
              <code className="text-yellow-300">http://127.0.0.1:5500</code>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
