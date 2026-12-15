// 分类筛选组件
interface CategoryFilterProps {
  active: string;
  onChange: (category: string) => void;
}

// 分类选项
const categories = [
  { key: 'all', label: '全部' },
  { key: 'puzzle', label: '益智' },
  { key: 'casual', label: '休闲' },
  { key: 'action', label: '动作' },
  { key: 'strategy', label: '策略' },
];

export default function CategoryFilter({ active, onChange }: CategoryFilterProps) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
      {categories.map(({ key, label }) => (
        <button
          key={key}
          onClick={() => onChange(key)}
          className={`shrink-0 px-4 py-1.5 min-h-11 rounded-full text-sm font-medium transition-colors ${
            active === key
              ? 'bg-primary-500 text-white'
              : 'bg-dark-800/50 text-dark-400 hover:text-dark-200'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
