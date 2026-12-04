import { ReactNode } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, TextStyle, View } from 'react-native';
import { colors } from '../utils/theme';

interface Props {
  title: string;
  stats: ReactNode;               // число записей и прочая статистика года
  collapsed: boolean;
  onToggle: () => void;
  backgroundColor: string;
  titleStyle?: StyleProp<TextStyle>;
}

// Заголовок года в ленте. Нажатие сворачивает год в одну полоску, как папку в файловом менеджере:
// остаются название и статистика в одну строку, записи скрываются.
export default function YearHeader({ title, stats, collapsed, onToggle, backgroundColor, titleStyle }: Props) {
  return (
    <Pressable
      style={[styles.header, collapsed && styles.headerCollapsed, { backgroundColor }]}
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ expanded: !collapsed }}
    >
      <View style={styles.titleRow}>
        <Text style={styles.chevron}>{collapsed ? '▸' : '▾'}</Text>
        <Text style={[styles.title, titleStyle]}>{title}</Text>
        {collapsed && <View style={styles.inlineStats}>{stats}</View>}
      </View>
      {!collapsed && <View style={styles.stats}>{stats}</View>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6, gap: 6 },
  headerCollapsed: { paddingBottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  chevron: { fontSize: 14, color: colors.textFaint, width: 14 },
  title: { fontSize: 22, fontWeight: '700', color: colors.text, fontFamily: colors.fontTitle },
  inlineStats: { marginLeft: 8, flexDirection: 'row', alignItems: 'center' },
  stats: { paddingLeft: 22, flexDirection: 'row', alignItems: 'center' },
});
