import { ReactNode } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, TextStyle, View } from 'react-native';
import { useWideScreen } from '../hooks/useWideScreen';
import { colors } from '../utils/theme';

interface Props {
  title: string;
  count: string;                  // «50 книг», «Концертов: 11 · стендап: 4»
  extra?: ReactNode;              // дополнительная статистика рядом со счётчиком (типы книг)
  collapsed: boolean;
  onToggle: () => void;
  backgroundColor: string;
  titleStyle?: StyleProp<TextStyle>;
}

// Заголовок года в ленте. Нажатие сворачивает год в одну полоску, как папку в файловом менеджере:
// остаются название и статистика в одну строку, записи скрываются.
// На большом экране всё крупнее: год, счётчик, стрелка.
export default function YearHeader({ title, count, extra, collapsed, onToggle, backgroundColor, titleStyle }: Props) {
  const wide = useWideScreen();
  const stats = (
    <View style={[styles.statsRow, wide && styles.statsRowWide]}>
      <Text style={[styles.count, wide && styles.countWide]}>{count}</Text>
      {extra}
    </View>
  );
  return (
    <Pressable
      style={[styles.header, wide && styles.headerWide, collapsed && styles.headerCollapsed, { backgroundColor }]}
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ expanded: !collapsed }}
    >
      <View style={[styles.titleRow, wide && styles.titleRowWide]}>
        <Text style={[styles.chevron, wide && styles.chevronWide]}>{collapsed ? '▸' : '▾'}</Text>
        <Text style={[styles.title, wide && styles.titleWide, titleStyle]}>{title}</Text>
        {collapsed && <View style={[styles.inlineStats, wide && styles.inlineStatsWide]}>{stats}</View>}
      </View>
      {!collapsed && <View style={[styles.stats, wide && styles.statsWide]}>{stats}</View>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6, gap: 6 },
  headerWide: { paddingTop: 20, paddingBottom: 10, gap: 8 },
  headerCollapsed: { paddingBottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  titleRowWide: { gap: 12 },
  chevron: { fontSize: 18, lineHeight: 22, color: colors.textMuted, width: 18, textAlign: 'center' },
  chevronWide: { fontSize: 28, lineHeight: 32, width: 28 },
  title: { fontSize: 22, fontWeight: '700', color: colors.text, fontFamily: colors.fontTitle },
  titleWide: { fontSize: 32 },
  inlineStats: { marginLeft: 8 },
  inlineStatsWide: { marginLeft: 16 },
  stats: { paddingLeft: 26 },
  statsWide: { paddingLeft: 40 },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  statsRowWide: { gap: 20 },
  count: { fontSize: 13, color: colors.textMuted, fontWeight: '500' },
  countWide: { fontSize: 17 },
});
