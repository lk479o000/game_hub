import { View, Text } from '@tarojs/components';
import styles from './GuideCoach.module.scss';

export interface GuideCoachProps {
  visible: boolean;
  step: number;
  onSkip: () => void;
}

const TIPS = [
  {
    title: '第一步 · 选牌',
    body: '从下方「顶牌 / 底牌」里选一张，牌角写着可放几处。',
  },
  {
    title: '第二步 · 选落点',
    body: '点棋盘上金色高亮的形状，它是可以覆盖的同形角标。',
  },
  {
    title: '第三步 · 调朝向',
    body: '用「旋转 / 翻面」把预览调成绿色，再点确认。',
  },
  {
    title: '第四步 · 确认放置',
    body: '点「确认放置」压住对手圆点，压得越多叠击越高。',
  },
  {
    title: '无处可放',
    body: '顶牌和底牌都没位置时，点「单独放置」放到空白处。',
  },
];

export default function GuideCoach({ visible, step, onSkip }: GuideCoachProps) {
  if (!visible) return null;
  const tip = TIPS[Math.max(0, Math.min(TIPS.length - 1, step))];
  return (
    <View className={styles.coach} id="guide-coach">
      <View className={styles.badge}>
        <Text className={styles.badgeText}>{step >= 4 ? '提示' : `0${step + 1}`}</Text>
      </View>
      <View className={styles.textWrap}>
        <Text className={styles.title}>{tip.title}</Text>
        <Text className={styles.body}>{tip.body}</Text>
      </View>
      <View className={styles.dots}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} className={`${styles.dot} ${step >= i ? styles.dotOn : ''}`} />
        ))}
      </View>
      <View className={styles.skip} id="btn-guide-skip" onClick={onSkip}>
        <Text className={styles.skipText}>跳过</Text>
      </View>
    </View>
  );
}
