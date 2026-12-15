import { Link } from 'react-router-dom';
import { useScoreStore } from '@/store/scoreStore';

// 排行榜组件
interface ScoreBoardProps {
  gameId: string;
}

// 相对时间格式化
function formatRelativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 60) return '刚刚';
  if (minutes < 60) return `${minutes}分钟前`;
  if (hours < 24) return `${hours}小时前`;
  if (days < 30) return `${days}天前`;
  return `${Math.floor(days / 30)}个月前`;
}

export default function ScoreBoard({ gameId }: ScoreBoardProps) {
  const { getTopScores } = useScoreStore();
  const scores = getTopScores(gameId);

  if (scores.length === 0) {
    return (
      <div className="text-center py-8 space-y-3">
        <p className="text-dark-400 text-sm">该游戏暂无成绩</p>
        <Link
          to={`/play/${gameId}`}
          className="inline-block text-sm text-primary-400 hover:text-primary-300 transition-colors"
        >
          去玩一局，创造第一条记录
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {scores.map((record, index) => (
        <div
          key={`${record.score}-${record.date}-${index}`}
          className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm ${
            index % 2 === 0 ? 'bg-dark-800/30' : 'bg-dark-800/10'
          }`}
        >
          <div className="flex items-center gap-3">
            {/* 排名 */}
            <span className={`w-6 text-center font-display font-bold ${
              index === 0 ? 'text-neon-yellow' :
              index === 1 ? 'text-dark-300' :
              index === 2 ? 'text-neon-orange' :
              'text-dark-400'
            }`}>
              {index + 1}
            </span>
            {/* 分数 */}
            <span className="text-dark-200 font-medium">{record.score}</span>
          </div>
          {/* 相对时间 */}
          <span className="text-dark-400 text-xs">
            {formatRelativeTime(record.date)}
          </span>
        </div>
      ))}
    </div>
  );
}
