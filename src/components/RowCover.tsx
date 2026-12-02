import { StyleSheet, Text, View } from 'react-native';
import { useWideScreen } from '../hooks/useWideScreen';
import { imagesSupported } from '../services/images';
import { colors } from '../utils/theme';
import RepoImage from './RepoImage';

interface Props {
  folder: string;
  slug: string;
  name: string | undefined;   // имя файла обложки или афиши, '' если нет
  title: string;              // для заглушки: первая буква названия
  color: string;              // цвет раздела
  // На узком экране: 'thumb' — маленький значок (фильмы), 'none' — ничего
  narrow?: 'thumb' | 'none';
}

// Обложка книги, постер фильма или афиша в строке дневника.
// На большом экране у каждой строки есть обложка: настоящая или заглушка цвета раздела,
// чтобы лента не выглядела пустой. На телефоне строки остаются как были.
export default function RowCover({ folder, slug, name, title, color, narrow = 'none' }: Props) {
  const wide = useWideScreen();
  if (!imagesSupported) return null;

  if (!wide) {
    if (narrow === 'none') return null;
    return name
      ? <RepoImage folder={folder} slug={slug} name={name} style={styles.thumb} />
      : <View style={styles.thumbEmpty} />;
  }

  if (name) {
    return <RepoImage folder={folder} slug={slug} name={name} style={[styles.cover, styles.coverImage]} />;
  }
  const letter = title.replace(/^[^\p{L}\p{N}]+/u, '').charAt(0).toUpperCase();
  return (
    <View style={[styles.cover, styles.placeholder, { backgroundColor: `${color}14`, borderColor: `${color}26` }]}>
      <Text style={[styles.letter, { color: `${color}80` }]}>{letter}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Телефон: постер уменьшен до значка; места под него хватает и у фильмов без постера
  thumb: { width: 30, height: 45, borderRadius: 3, marginVertical: -6 },
  thumbEmpty: { width: 30 },
  // Большой экран: обложка в пропорциях книги 2:3
  cover: { width: 56, height: 84, borderRadius: 4, marginVertical: -4 },
  coverImage: {
    backgroundColor: 'rgba(0,0,0,0.06)',
    // Лёгкая тень, как у книги на полке
    shadowColor: '#3a2410', shadowOpacity: 0.18, shadowRadius: 4, shadowOffset: { width: 0, height: 2 },
  },
  placeholder: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  letter: { fontSize: 26, fontWeight: '600', fontFamily: colors.fontTitle },
});
