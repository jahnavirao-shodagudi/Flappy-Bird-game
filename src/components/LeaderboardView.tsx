import {useCallback, useEffect, useState} from 'react';
import {RefreshCw, Trophy} from 'lucide-react';
import {fetchLeaderboard, LeaderboardEntry} from '../services/leaderboardApi';

interface LeaderboardViewProps {
  refreshTrigger: number;
}

export default function LeaderboardView({refreshTrigger}: LeaderboardViewProps) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [source, setSource] = useState<'server' | 'offline'>('server');
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    const result = await fetchLeaderboard();
    setEntries(result.entries);
    setSource(result.source);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTrigger]);

  return (
    <section className="w-full max-w-3xl mx-auto px-4 py-8">
      <div className="rounded-2xl bg-[#111c33] border border-white/10 p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2.5">
              <Trophy className="w-6 h-6 text-yellow-300" />
              <h1 className="font-display text-2xl font-extrabold text-white">
                Top 20 Leaderboard
              </h1>
            </div>
            <p className="mt-1 text-sm text-slate-400">
              {source === 'server'
                ? 'Live rankings loaded from backend scores.json'
                : 'Offline mode · showing scores saved in browser'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-4 py-2 rounded-xl bg-slate-800 border border-white/15 text-sm font-semibold text-white hover:bg-slate-700 transition inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-white/10 bg-slate-950/60">
          <table className="w-full text-sm border-collapse">
            <thead className="bg-slate-800/90 text-xs text-slate-300">
              <tr>
                <th className="py-3 px-4 text-left font-bold">Rank</th>
                <th className="py-3 px-4 text-left font-bold">Player</th>
                <th className="py-3 px-4 text-left font-bold hidden sm:table-cell">Date</th>
                <th className="py-3 px-4 text-right font-bold">Score</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-slate-400">
                    Loading Top 20 players...
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-slate-400">
                    No scores saved yet. Play a round and submit your name!
                  </td>
                </tr>
              ) : (
                entries.map((entry, idx) => {
                  const rank = entry.rank || idx + 1;
                  const formattedDate = entry.created_at
                    ? new Date(entry.created_at).toLocaleDateString()
                    : '—';
                  return (
                    <tr
                      key={entry.id}
                      className="border-t border-white/5 hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-bold text-slate-300 tabular-nums">
                        #{rank}
                      </td>
                      <td className="py-3 px-4 font-semibold text-white">{entry.player_name}</td>
                      <td className="py-3 px-4 text-xs text-slate-400 hidden sm:table-cell tabular-nums">
                        {formattedDate}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-yellow-300 tabular-nums">
                        {entry.score}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
