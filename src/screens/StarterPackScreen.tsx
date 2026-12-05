import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLanguage } from '../context/LanguageContext';
import { t, pluralCount } from '../services/i18n';
import { StarterCard, addStarterCards, loadStarterPack, starterPackLanguage } from '../services/starterPack';
import { getSettings } from '../services/storage';
import { colors } from '../utils/theme';

interface Props {
  // Закрыть экран; added — сколько карточек записано
  onDone: (added: number) => void;
  // Сразу после подключения пустого репозитория — «Пропустить», из «Ещё» — «Не сейчас»
  firstRun?: boolean;
}

const GROUPS: { folder: string; label: string }[] = [
  { folder: 'books', label: 'starter.books' },
  { folder: 'movies', label: 'starter.films' },
  { folder: 'series', label: 'starter.series' },
];

export default function StarterPackScreen({ onDone, firstRun }: Props) {
  const { language } = useLanguage();
  const lang = starterPackLanguage(language);
  const [cards, setCards] = useState<StarterCard[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [added, setAdded] = useState<number | null>(null);

  const load = () => {
    if (!lang) return;
    setLoadError(false);
    setCards(null);
    loadStarterPack(lang).then(setCards).catch(() => setLoadError(true));
  };
  useEffect(load, [lang]);
  // Для языка без набора экран не нужен
  useEffect(() => { if (!lang) onDone(0); }, [lang]);

  const groups = useMemo(() => GROUPS.map(g => ({
    ...g,
    cards: (cards ?? []).filter(c => c.card.section === g.folder),
  })).filter(g => g.cards.length > 0), [cards]);

  const toggle = (id: string) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  const save = async () => {
    const settings = await getSettings();
    if (!settings || !cards) return;
    setSaving(true);
    setSaveError(false);
    try {
      const written = await addStarterCards(settings, cards.filter(c => selected.has(c.id)));
      setAdded(written);
    } catch (e) {
      console.log('[StarterPack] save error', e);
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };

  if (!lang) return null;

  if (added !== null) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <Text style={styles.doneText}>{pluralCount(language, 'starter.done', added)}</Text>
        <Pressable style={styles.primary} onPress={() => onDone(added)}>
          <Text style={styles.primaryText}>{t(language, 'starter.continue')}</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t(language, 'starter.title')}</Text>
        <Text style={styles.subtitle}>{t(language, 'starter.subtitle')}</Text>

        {loadError && (
          <View style={styles.center}>
            <Text style={styles.error}>{t(language, 'starter.loadError')}</Text>
            <Pressable style={styles.secondary} onPress={load}>
              <Text style={styles.secondaryText}>{t(language, 'starter.retry')}</Text>
            </Pressable>
          </View>
        )}
        {!cards && !loadError && <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />}

        {groups.map(group => (
          <View key={group.folder} style={styles.group}>
            <Text style={styles.groupTitle}>{t(language, group.label)}</Text>
            <View style={styles.grid}>
              {group.cards.map(c => {
                const on = selected.has(c.id);
                const title = c.card.fields.title ?? c.card.slug;
                return (
                  <Pressable
                    key={c.id}
                    style={styles.tile}
                    onPress={() => toggle(c.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={title}
                  >
                    <View style={[styles.coverBox, on && styles.coverOn]}>
                      {c.imageUrl
                        ? <Image source={{ uri: c.imageUrl }} style={styles.cover} resizeMode="cover" />
                        : <View style={[styles.cover, styles.noCover]}><Text style={styles.noCoverText}>{title}</Text></View>}
                      {on && <View style={styles.check}><Text style={styles.checkText}>✓</Text></View>}
                    </View>
                    <Text style={[styles.tileTitle, on && styles.tileTitleOn]} numberOfLines={2}>{title}</Text>
                    <Text style={styles.tileSub} numberOfLines={1}>
                      {c.card.fields.author ?? [c.card.fields.director ?? c.card.fields.creator, c.card.fields.year].filter(Boolean).join(', ')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.footer}>
        {saveError && <Text style={styles.error}>{t(language, 'starter.saveError')}</Text>}
        <View style={styles.footerRow}>
          <Pressable style={styles.secondary} onPress={() => onDone(0)} disabled={saving}>
            <Text style={styles.secondaryText}>{t(language, firstRun ? 'starter.skip' : 'starter.later')}</Text>
          </Pressable>
          <Pressable
            style={[styles.primary, (selected.size === 0 || saving) && styles.disabled]}
            onPress={save}
            disabled={selected.size === 0 || saving}
          >
            {saving
              ? <Text style={styles.primaryText}>{t(language, 'starter.adding')}</Text>
              : <Text style={styles.primaryText}>{t(language, 'starter.add').replace('{count}', String(selected.size))}</Text>}
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const TILE = 112;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, flexGrow: 1 },
  content: { padding: 16, paddingBottom: 32, maxWidth: 1100, width: '100%', alignSelf: 'center' },
  title: { fontSize: 24, fontWeight: '700', color: colors.text, fontFamily: colors.fontTitle, marginTop: 8 },
  subtitle: { fontSize: 15, lineHeight: 21, color: colors.textMuted, marginTop: 8, marginBottom: 8 },
  group: { marginTop: 20 },
  groupTitle: { fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: colors.textMuted, marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  tile: { width: TILE },
  coverBox: { width: TILE, height: TILE * 1.5, borderRadius: 6, overflow: 'hidden', borderWidth: 3, borderColor: 'transparent' },
  coverOn: { borderColor: colors.accent },
  cover: { width: '100%', height: '100%', backgroundColor: colors.bgInput },
  noCover: { alignItems: 'center', justifyContent: 'center', padding: 8 },
  noCoverText: { fontSize: 12, textAlign: 'center', color: colors.textMuted },
  check: {
    position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 13,
    backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center',
  },
  checkText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  tileTitle: { fontSize: 13, color: colors.text, marginTop: 6, lineHeight: 17 },
  tileTitleOn: { fontWeight: '600' },
  tileSub: { fontSize: 12, color: colors.textFaint, marginTop: 2 },
  footer: { borderTopWidth: 1, borderTopColor: colors.border, padding: 12, gap: 8, backgroundColor: colors.bg },
  footerRow: { flexDirection: 'row', gap: 12, justifyContent: 'flex-end', maxWidth: 1100, width: '100%', alignSelf: 'center' },
  primary: { backgroundColor: colors.accent, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 20 },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.4 },
  secondary: { borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1, borderColor: colors.border },
  secondaryText: { color: colors.text, fontSize: 15 },
  error: { color: '#b3261e', fontSize: 14, textAlign: 'center' },
  doneText: { fontSize: 20, color: colors.text, textAlign: 'center' },
});
