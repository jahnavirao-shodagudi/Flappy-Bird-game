import {useState} from 'react';
import FlappyCanvasGame from './components/FlappyCanvasGame';
import LeaderboardView from './components/LeaderboardView';
import BeginnerGuideView from './components/BeginnerGuideView';

type ActiveTab = 'play' | 'leaderboard' | 'guide';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('play');
  const [leaderboardRefresh, setLeaderboardRefresh] = useState(0);

  return (
    <div className="min-h-dvh flex flex-col bg-[#09111f] text-slate-100">
      {/* 3-Zone Top Bar */}
      <header className="w-full border-b border-white/10 bg-[#0d172a]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('play')}
            className="font-display text-xl font-black tracking-tight text-yellow-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Flappy <span className="text-white">Bird</span>
          </button>

          <nav className="flex items-center gap-4 sm:gap-7 text-sm font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('play')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'play'
                  ? 'border-yellow-300 text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              Play Game
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('leaderboard')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'leaderboard'
                  ? 'border-yellow-300 text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              Leaderboard
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('guide')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'guide'
                  ? 'border-yellow-300 text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              Beginner Guide
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {activeTab === 'play' && (
          <div className="flex-1 flex items-center justify-center p-3 sm:p-6">
            <FlappyCanvasGame
              onScoreSubmitted={() => setLeaderboardRefresh((prev) => prev + 1)}
            />
          </div>
        )}
        {activeTab === 'leaderboard' && (
          <LeaderboardView refreshTrigger={leaderboardRefresh} />
        )}
        {activeTab === 'guide' && <BeginnerGuideView />}
      </main>
    </div>
  );
}
