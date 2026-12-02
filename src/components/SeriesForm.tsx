import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../services/i18n';
import { imagesSupported } from '../services/images';
import { findWikipediaPoster } from '../services/wikipedia';
import { moviesCollection } from '../services/moviesService';
import { seriesSlug } from '../services/seriesMarkdown';
import { seriesCollection } from '../services/seriesService';
import { SeriesFormData } from '../types/series';
import CardImagesField from './CardImagesField';
import Checkbox from './Checkbox';
import DateInput from './DateInput';
import { whereSuggestions } from './MovieForm';
import StarRating from './StarRating';
import TagInput from './TagInput';

interface Props {
  value: SeriesFormData;
  onChange: (data: SeriesFormData) => void;
  showSlug?: boolean; // только при создании новой карточки
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

export default function SeriesForm({ value, onChange, showSlug = false }: Props) {
  const { language } = useLanguage();
  const slugEditedRef = useRef(false);
  // Постер готовится асинхронно: к его концу форма могла измениться
  const valueRef = useRef(value);
  valueRef.current = value;
  const [suggestions, setSuggestions] = useState<string[]>(() => whereSuggestions([]));

  // Места просмотра общие с фильмами: сервисы те же, сезоны идут первыми
  useEffect(() => {
    Promise.all([seriesCollection.cache.get(), moviesCollection.cache.get()])
      .then(([series, movies]) => setSuggestions(whereSuggestions([...(series ?? []), ...(movies ?? [])])))
      .catch(() => {});
  }, []);

  const imdbId = value.imdb.match(/\btt\d{5,}\b/)?.[0];

  const set = (field: keyof SeriesFormData) => (text: string) =>
    onChange({ ...value, [field]: text });

  // Авто-генерация slug из названия и номера сезона, пока пользователь его не трогал
  useEffect(() => {
    if (!showSlug || slugEditedRef.current) return;
    const generated = seriesSlug(value.title, value.season);
    if (generated !== value.slug) {
      onChange({ ...value, slug: generated });
    }
  }, [value.title, value.season]);

  const handleSlugChange = (text: string) => {
    slugEditedRef.current = true;
    set('slug')(text.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-'));
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <Field label={t(language, 'series.title')}>
        <TextInput
          style={styles.input}
          value={value.title}
          onChangeText={set('title')}
          placeholderTextColor="#aaa"
        />
      </Field>

      <Field label={t(language, 'series.originalTitle')}>
        <TextInput
          style={styles.input}
          value={value.original_title}
          onChangeText={set('original_title')}
          placeholder={t(language, 'series.originalTitleHint')}
          placeholderTextColor="#aaa"
        />
      </Field>

      <Field label={t(language, 'series.season')}>
        <TextInput
          style={[styles.input, styles.short]}
          value={value.season}
          onChangeText={text => set('season')(text.replace(/\D/g, ''))}
          keyboardType="numeric"
          maxLength={3}
          placeholderTextColor="#aaa"
        />
      </Field>

      <Field label={t(language, 'series.creator')}>
        <TextInput
          style={styles.input}
          value={value.creator}
          onChangeText={set('creator')}
          placeholder={t(language, 'series.creatorPlaceholder')}
          placeholderTextColor="#aaa"
        />
      </Field>

      <Field label={t(language, 'series.year')}>
        <TextInput
          style={[styles.input, styles.short]}
          value={value.year}
          onChangeText={set('year')}
          keyboardType="numeric"
          maxLength={4}
          placeholderTextColor="#aaa"
        />
      </Field>

      <Field label="IMDb">
        <TextInput
          style={styles.input}
          value={value.imdb}
          onChangeText={set('imdb')}
          placeholder={t(language, 'series.imdbPlaceholder')}
          placeholderTextColor="#aaa"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
      </Field>

      {imagesSupported && (
        <Field label={t(language, 'images.posterLabel')}>
          {/* Сначала ищется постер этого сезона (статья «<сериал> season N»), иначе постер всего сериала */}
          <CardImagesField
            folder={seriesCollection.folder}
            slug={value.slug}
            value={{ poster: value.poster, images: [] }}
            onChange={({ poster }) => onChange({ ...valueRef.current, poster })}
            lookup={() => findWikipediaPoster(valueRef.current)}
            autoLookupKey={imdbId && `${imdbId}|${value.season}`}
            posterOnly
          />
        </Field>
      )}

      <Field label={t(language, 'series.dateStarted')}>
        <DateInput value={value.date_started} onChange={set('date_started')} placeholder={t(language, 'series.notSet')} />
      </Field>

      <Field label={t(language, 'series.dateFinished')}>
        <DateInput value={value.date_finished} onChange={set('date_finished')} placeholder={t(language, 'series.notSet')} />
      </Field>

      <Field label={t(language, 'series.whereWatched')}>
        <TextInput
          style={styles.input}
          value={value.where_watched}
          onChangeText={set('where_watched')}
          placeholder={t(language, 'series.whereWatchedPlaceholder')}
          placeholderTextColor="#aaa"
        />
        <View style={styles.chips}>
          {suggestions.filter(w => w !== value.where_watched.trim()).map(w => (
            <Pressable key={w} style={styles.chip} onPress={() => set('where_watched')(w)}>
              <Text style={styles.chipText}>{w}</Text>
            </Pressable>
          ))}
        </View>
      </Field>

      <Field label={t(language, 'series.rating')}>
        {/* Оценка и «не досмотрено» взаимоисключающие, как у фильмов */}
        <StarRating value={value.rating} onChange={(rating) => onChange({ ...value, rating, abandoned: false })} />
        <Checkbox
          value={value.abandoned}
          onChange={(abandoned) => onChange({ ...value, abandoned, rating: abandoned ? 0 : value.rating })}
          label={t(language, 'series.abandoned')}
        />
      </Field>

      <Field label={t(language, 'series.tags')}>
        <TagInput value={value.tags} onChange={(tags) => onChange({ ...value, tags })} />
      </Field>

      <Field label={t(language, 'series.summary')}>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={value.summary}
          onChangeText={set('summary')}
          multiline
          textAlignVertical="top"
          placeholderTextColor="#aaa"
        />
      </Field>

      <Field label={t(language, 'series.review')}>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={value.review}
          onChangeText={set('review')}
          multiline
          textAlignVertical="top"
          placeholderTextColor="#aaa"
        />
      </Field>

      {showSlug && (
        <Field label={t(language, 'series.fileName')}>
          <TextInput
            style={styles.input}
            value={value.slug}
            onChangeText={handleSlugChange}
            placeholder="title-s1"
            placeholderTextColor="#aaa"
            autoCapitalize="none"
          />
          <Text style={styles.hint}>series/{value.slug || 'title-s1'}.md</Text>
        </Field>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 16, gap: 16 },
  field: { gap: 6 },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#555',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#111',
    backgroundColor: '#fafafa',
  },
  multiline: { minHeight: 120 },
  short: { width: 120 },
  hint: { fontSize: 12, color: '#999' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    backgroundColor: '#f0f0f0',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  chipText: { fontSize: 13, color: '#444' },
});
