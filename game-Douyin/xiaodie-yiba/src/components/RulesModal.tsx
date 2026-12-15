import { View, Text, ScrollView } from '@tarojs/components';
import { CardFaceView, shapeGlyph } from './CardView';
import { makeSocket } from '../engine/geometry';
import type { CardDef } from '../types/game';
import styles from './RulesModal.module.scss';

export interface RulesModalProps {
  open: boolean;
  onClose: () => void;
  onStartTutorial?: () => void;
}

const QUICK_STEPS = [
  { title: '选牌', body: '从自己牌堆的顶牌或底牌二选一。' },
  { title: '找同形', body: '点棋盘上金色高亮的同形状角标。' },
  { title: '调朝向', body: '用旋转/翻面把预览调成绿色。' },
  { title: '确认', body: '落子覆盖，压住对手的圆点。' },
];

const RULES = [
  {
    title: '目标',
    body: '18 张牌全部打完时，桌面露出属于你的圆点最多者获胜。覆盖对手的形状，就能盖住对手的圆点。',
  },
  {
    title: '同形覆盖',
    body: '把新牌的一个角部形状，精准对齐并压在桌面任意一张牌的同种类形状上。三角形、正方形、长方形必须同形；实心与空心可以互相覆盖。',
  },
  {
    title: '不能压线压点',
    body: '除了用来对齐的那一个形状，新牌不能覆盖任何其他形状或圆点；新牌必须与且仅与一张已有牌部分重叠。',
  },
  {
    title: '无处可放',
    body: '如果顶牌和底牌都没有合法位置，可以把其中一张单独放在桌面空白处，不接触任何牌。',
  },
  {
    title: '计分与叠击',
    body: '终局逐点判定：被更高层卡牌盖住的圆点不计分，露出的圆点每个 1 分。单次落子压住对手圆点会累积「叠击」，结算时获得额外星币，但不影响胜负。',
  },
];

const FAQ = [
  { q: '为什么这张牌放不下？', a: '形状不同、朝向不对、或会压到别的形状/圆点。换一张牌，或点候选位后旋转/翻面。' },
  { q: '提示怎么用？', a: '每局首次免费。提示会直接选好落点与合法朝向，确认即可；之后需要看激励视频。' },
  { q: '星币有什么用？', a: '星币是本地成长货币，只用于展示与成就，不影响对局公平。' },
];

function demoCard(): CardDef {
  const sockets = [
    makeSocket(0, 'triangle', 2, 'solid'),
    makeSocket(1, 'square', 1, 'hollow'),
    makeSocket(2, 'rect', 3, 'hollow'),
    makeSocket(3, 'square', 1, 'solid'),
  ];
  return {
    id: 'rules-demo',
    owner: 0,
    sockets,
    backSockets: sockets.map((s) => ({ ...s, x: -s.x })),
    totalDots: 7,
  };
}

export default function RulesModal({ open, onClose, onStartTutorial }: RulesModalProps) {
  if (!open) return null;
  return (
    <View className={styles.mask} onClick={onClose}>
      <View className={styles.panel} onClick={(e) => e && e.stopPropagation && e.stopPropagation()}>
        <View className={styles.header}>
          <Text className={styles.title}>30 秒上手</Text>
          <Text className={styles.subtitle}>叠住对手，露出自己</Text>
        </View>

        <ScrollView scrollY className={styles.scroll}>
          <View className={styles.quickRow}>
            {QUICK_STEPS.map((s, i) => (
              <View key={s.title} className={styles.quickItem}>
                <View className={styles.quickIndex}>
                  <Text className={styles.quickIndexText}>{i + 1}</Text>
                </View>
                <Text className={styles.quickTitle}>{s.title}</Text>
                <Text className={styles.quickBody}>{s.body}</Text>
              </View>
            ))}
          </View>

          <View className={styles.exampleRow}>
            <View className={styles.exampleCard}>
              <CardFaceView card={demoCard()} face={0} widthPx={72} heightPx={101} />
            </View>
            <View className={styles.exampleTextWrap}>
              <Text className={styles.exampleTitle}>形状必须同类</Text>
              <View className={styles.shapeRow}>
                <Text className={styles.shapeChip}>{shapeGlyph('triangle', 'solid')} 三角</Text>
                <Text className={styles.shapeChip}>{shapeGlyph('square', 'solid')} 方块</Text>
                <Text className={styles.shapeChip}>{shapeGlyph('rect', 'solid')} 长条</Text>
              </View>
              <Text className={styles.exampleBody}>实心 {shapeGlyph('square', 'solid')} 与空心 {shapeGlyph('square', 'hollow')} 可以互相覆盖；圆点是分数，被盖住就不算。</Text>
            </View>
          </View>

          {RULES.map((r) => (
            <View key={r.title} className={styles.block}>
              <Text className={styles.blockTitle}>{r.title}</Text>
              <Text className={styles.blockBody}>{r.body}</Text>
            </View>
          ))}

          <View className={styles.block}>
            <Text className={styles.blockTitle}>常见问题</Text>
            {FAQ.map((f) => (
              <View key={f.q} className={styles.faq}>
                <Text className={styles.faqQ}>Q：{f.q}</Text>
                <Text className={styles.faqA}>A：{f.a}</Text>
              </View>
            ))}
          </View>

          <Text className={styles.note}>玩法灵感来自叠放覆盖类桌游；卡面、名称与实现均为本项目独立设计。</Text>
        </ScrollView>

        {onStartTutorial && (
          <View
            className={styles.tutorialBtn}
            id="btn-rules-tutorial"
            onClick={() => {
              onClose();
              onStartTutorial();
            }}
          >
            <Text className={styles.tutorialText}>开始教学局 · 边玩边学</Text>
          </View>
        )}
        <View className={styles.closeBtn} id="btn-rules-close" onClick={onClose}>
          <Text className={styles.closeText}>我知道了</Text>
        </View>
      </View>
    </View>
  );
}
