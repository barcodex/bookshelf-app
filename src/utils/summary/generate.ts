import { Language, t } from '../../services/i18n';
import { ImageRef, Slide, SlideCount, SlideRow, Summary, SUMMARY_VERSION } from '../../types/summary';
import { SectionId, sections } from '../sections';
import { Entry } from './entries';

// Сборка итогов года из записей дневника.
// Генератор не знает заранее, что у человека главное: разделы идут по убыванию числа записей,
// у каждого раздела свой набор кандидатов в слайды, и каждый кандидат попадает в презентацию,
// только если для него хватает данных. Лишнее выключается (hidden), но остаётся в списке,
// чтобы пользователь мог вернуть его на экране настройки.

const MAX_VISIBLE = 16;
const MAJOR_MIN = 4;   // меньше записей — раздел уходит в общий слайд «А ещё»

// Чем выше, тем дольше слайд остаётся включённым, когда их слишком много
const PRIORITY: Record<string, number> = {
  count: 10, top: 9, others: 8, creator: 7, venue: 7, months: 7, where: 5, span: 5, cities: 5, speed: 4,
};

// ── Слова и числа ───────────────────────────────────────────────────────

export function plural(lang: Language, unit: string, n: number): string {
  let form = 'other';
  try { form = new Intl.PluralRules(lang).select(n); } catch {}
  const v = t(lang, `summary.units.${unit}.${form}`);
  return v.startsWith('summary.') ? t(lang, `summary.units.${unit}.other`) : v;
}

export const counted = (lang: Language, unit: string, n: number) => `${n} ${plural(lang, unit, n)}`;

function fill(s: string, vars: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

const tx = (lang: Language, key: string, vars: Record<string, string | number> = {}) =>
  fill(t(lang, `summary.${key}`), vars);

function joinList(lang: Language, parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} ${t(lang, 'summary.and')} ${parts[parts.length - 1]}`;
}

const fmtRating = (r: number) => (Math.round(r * 100) / 100).toFixed(2).replace(/\.?0+$/, '') || '0';

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

// В данных бывают «jp» и т. п.; Intl понимает только стандартные коды
const LANG_FIX: Record<string, string> = { jp: 'ja', cz: 'cs', ua: 'uk', gr: 'el', dk: 'da', se: 'sv' };

function languageName(lang: Language, code: string): string {
  try {
    const names = new Intl.DisplayNames([lang], { type: 'language' });
    return names.of(LANG_FIX[code] ?? code) ?? code;
  } catch {
    return code;
  }
}

function monthName(lang: Language, month: number, style: 'long' | 'narrow'): string {
  const d = new Date(Date.UTC(2000, month, 15));
  try {
    // ru «ноябрь», а не «ноября»: месяц без дня даёт именительный падеж
    return new Intl.DateTimeFormat(lang, { month: style, timeZone: 'UTC' }).format(d);
  } catch {
    return String(month + 1);
  }
}

function topCounts<T>(items: T[], key: (i: T) => string): [string, number][] {
  const m = new Map<string, number>();
  for (const i of items) {
    const k = key(i).trim();
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

// Короткое имя для подписи на оси: фамилия
const surname = (name: string) => name.split(',')[0].trim().split(/\s+/).pop() ?? name;

// ── Сборка ──────────────────────────────────────────────────────────────

const ORDER: SectionId[] = sections.map(s => s.id);

// Картинки записей (обложки, постеры, афиши) для слайдов, где без них пусто; самые свежие первыми
const imagesOf = (list: Entry[], max = 8): ImageRef[] | undefined => {
  const refs = list.slice().sort((a, b) => b.date.localeCompare(a.date))
    .map(e => e.image).filter((i): i is ImageRef => !!i).slice(0, max);
  return refs.length ? refs : undefined;
};

export function generateYearSummary(all: Entry[], year: number, lang: Language, today: string): Summary {
  const inYear = (y: number) => all.filter(e => e.date.startsWith(String(y)));
  const cur = inYear(year);
  const prev = inYear(year - 1);
  const by = (list: Entry[], s: SectionId) => list.filter(e => e.section === s);

  const present = ORDER
    .map(s => ({ s, n: by(cur, s).length }))
    .filter(x => x.n > 0)
    .sort((a, b) => b.n - a.n || ORDER.indexOf(a.s) - ORDER.indexOf(b.s));
  // Крупные разделы получают свои слайды, мелкие (кроме самых больших трёх) — общий слайд
  const major = present.filter((x, i) => x.n >= MAJOR_MIN || i < Math.min(3, present.length) && x.n >= 2).map(x => x.s);
  const minor = present.filter(x => !major.includes(x.s)).map(x => x.s);

  const unitCount = (s: SectionId, n: number) => counted(lang, s, n);
  const counts: SlideCount[] = present.map(({ s, n }) => ({ section: s, n, label: plural(lang, s, n) }));

  const slides: (Slide & { score: number })[] = [];
  const push = (slide: Slide, score: number) => slides.push({ ...slide, score });

  push({ id: 'cover', type: 'cover', kicker: t(lang, 'sections.diary'), big: String(year), text: tx(lang, 'cover.text'), counts }, 100);

  const prevTotal = prev.length;
  push({
    id: 'total', type: 'total', section: present[0]?.s,
    kicker: tx(lang, 'total.kicker'), big: String(cur.length), bigUnit: plural(lang, 'entries', cur.length),
    text: prevTotal > 0 ? comparison(lang, cur.length, prevTotal, year - 1) : undefined,
    rows: present.map(({ s, n }) => ({ label: plural(lang, s, n), value: n, section: s })),
  }, 100);

  major.forEach((s, rank) => {
    const list = by(cur, s).sort((a, b) => a.date.localeCompare(b.date));
    const weight = 1 - rank * 0.08;
    const name = t(lang, `sections.${s}`);

    // Главный слайд раздела: число и обложки
    const extra: string[] = [];
    const prevN = by(prev, s).length;
    if (prevN > 0) extra.push(comparison(lang, list.length, prevN, year - 1));
    let dots: Slide['dots'];
    if (s === 'books') {
      const audio = list.filter(e => e.media === 'аудио').length;
      const paper = list.filter(e => e.media === 'бумажная').length;
      const ebook = list.filter(e => e.media === 'электронная').length;
      const parts = [
        audio ? tx(lang, 'media.audio', { n: audio }) : '',
        paper ? tx(lang, 'media.paper', { n: paper }) : '',
        ebook ? tx(lang, 'media.ebook', { n: ebook }) : '',
      ].filter(Boolean);
      if (parts.length > 1) {
        extra.push(capitalize(joinList(lang, parts)) + '.');
        if (list.length <= 60) dots = { filled: audio, outlined: list.length - audio, legend: tx(lang, 'media.legend') };
      }
    }
    if (s === 'concerts') {
      const standup = list.filter(e => e.kind === 'standup').length;
      if (standup > 0 && standup < list.length) {
        extra.push(capitalize(joinList(lang, [counted(lang, 'concerts', list.length - standup), counted(lang, 'standup', standup)])) + '.');
      }
    }
    const images = list.map(e => e.image).filter((i): i is ImageRef => !!i).reverse().slice(0, 12);
    push({
      id: `${s}.count`, type: 'count', section: s, kicker: name,
      big: String(list.length), bigUnit: plural(lang, s, list.length),
      text: extra.join(' '),
      images: images.length >= 3 ? images : undefined,
      dots: images.length >= 3 ? undefined : dots,
      chips: images.length < 3 && !dots && list.length <= 14 ? list.map(e => e.title) : undefined,
    }, PRIORITY.count * weight * (list.length >= 8 ? 1 : 0.6));

    // Лучшее по рейтингу
    const rated = list.filter(e => e.rating > 0).sort((a, b) => b.rating - a.rating);
    if (rated.length >= 3) {
      const best = rated[0];
      const worst = rated[rated.length - 1];
      const share = rated.slice(0, 3).filter(e => e.creator === best.creator).length;
      push({
        id: `${s}.top`, type: 'top', section: s, kicker: tx(lang, 'top.kicker'),
        title: best.title,
        text: share === 3 && s !== 'series'
          ? tx(lang, 'top.textSweep', { creator: best.creator, rating: fmtRating(best.rating) })
          : [best.creator, fmtRating(best.rating)].filter(Boolean).join(', '),
        rows: rated.slice(0, 5).map(e => ({ label: e.title, value: e.rating, display: fmtRating(e.rating), image: e.image })),
        footnote: rated.length >= 6 ? tx(lang, 'top.bottom', { title: worst.title, rating: fmtRating(worst.rating) }) : undefined,
      }, PRIORITY.top * weight);
    }

    // Кто чаще всех: автор, режиссёр, артист; у сериалов — сериал с наибольшим числом сезонов
    const creators = topCounts(list, e => e.creator).filter(([, n]) => n >= 2);
    if (creators.length > 0 && list.length >= 4) {
      const [who, n] = creators[0];
      const unit = s === 'series' ? 'series' : s;
      const rows: SlideRow[] = creators.slice(0, 5).map(([label, value]) => ({ label: s === 'series' ? label : surname(label), value }));
      let text: string | undefined;
      // Цикл, прочитанный подряд: от первого начала до последнего конца
      if (s === 'books') {
        const theirs = list.filter(e => e.creator === who);
        const starts = theirs.map(e => e.started || '').filter(isDay).sort();
        if (starts.length === theirs.length && theirs.length >= 3) {
          const days = daysBetween(starts[0], theirs[theirs.length - 1].date);
          if (days > 0 && days < 120) text = tx(lang, 'creator.binge', { n: theirs.length, days: counted(lang, 'days', days) });
        }
      }
      push({
        id: `${s}.creator`, type: 'bars', section: s, kicker: tx(lang, s === 'series' ? 'creator.kickerSeries' : 'creator.kicker'),
        title: `${who}: ${counted(lang, unit, n)}`, rows, text,
        images: imagesOf(list.filter(e => e.creator === who)),
      }, PRIORITY.creator * weight * (n >= 3 ? 1 : 0.8));
    }

    // Где смотрели: кинотеатры, стриминги, самолёт
    if (s === 'films' || s === 'series') {
      const places = topCounts(list, e => e.place);
      if (places.length >= 2 && list.length >= 4) {
        push({
          id: `${s}.where`, type: 'bars', section: s, kicker: tx(lang, 'where.kicker'),
          title: `${places[0][0]}: ${places[0][1]}`,
          images: imagesOf(list.filter(e => e.place === places[0][0])),
          rows: places.slice(0, 5).map(([label, value]) => ({ label, value })),
        }, PRIORITY.where * weight);
      }
    }

    // Машина времени: разброс по годам выхода
    const years = list.map(e => e.pubYear).filter((y): y is number => !!y && y > 0 && y <= year);
    if (years.length >= 5) {
      const oldest = list.filter(e => e.pubYear === Math.min(...years))[0];
      const newest = list.filter(e => e.pubYear === Math.max(...years)).slice(-1)[0];
      const spanYears = newest.pubYear! - oldest.pubYear!;
      if (spanYears >= 10) {
        const langs = topCounts(list, e => e.language || '').map(([c]) => languageName(lang, c));
        push({
          id: `${s}.span`, type: 'span', section: s, kicker: tx(lang, 'span.kicker'),
          big: String(spanYears), bigUnit: plural(lang, 'years', spanYears),
          text: tx(lang, `span.text.${s}`),
          values: years,
          axis: [`${oldest.pubYear} ${surname(oldest.creator)}`, `${newest.pubYear} ${surname(newest.creator)}`],
          footnote: s === 'books' && langs.length >= 3
            ? tx(lang, 'span.langs', { count: counted(lang, 'languagesIn', langs.length), list: langs.join(', ') })
            : undefined,
        }, PRIORITY.span * weight);
      }
    }

    // Скорость чтения
    if (s === 'books') {
      const timed = list
        .filter(e => isDay(e.started || '') && isDay(e.date))
        .map(e => ({ e, days: Math.max(1, daysBetween(e.started!, e.date)) }))
        .sort((a, b) => a.days - b.days);
      if (timed.length >= 3 && timed[timed.length - 1].days > timed[0].days * 3) {
        const fast = timed.filter(x => x.days === timed[0].days);
        const slow = timed[timed.length - 1];
        push({
          id: 'books.speed', type: 'speed', section: s, kicker: tx(lang, 'speed.fast'),
          big: String(timed[0].days), bigUnit: plural(lang, 'days', timed[0].days),
          text: fast.slice(0, 2).map(x => `«${x.e.title}»`).join(` ${t(lang, 'summary.and')} `),
          second: {
            kicker: tx(lang, 'speed.slow'), big: String(slow.days), bigUnit: plural(lang, 'days', slow.days),
            text: `«${slow.e.title}»`,
          },
        }, PRIORITY.speed * weight);
      }
    }
  });

  // ── Слайды поверх разделов ──
  const live = cur.filter(e => e.section !== 'books' && e.section !== 'series' && e.city);

  const venues = topCounts(live, e => e.place);
  if (venues.length > 0 && venues[0][1] >= 3) {
    const [venue, n] = venues[0];
    const there = cur.filter(e => e.place === venue);
    const mainSection = topCounts(there, e => e.section)[0][0] as SectionId;
    push({
      id: 'cross.venue', type: 'chips', section: mainSection, kicker: tx(lang, 'venue.kicker'),
      title: `${venue.split(',')[0]}: ${counted(lang, 'times', n)}`,
      chips: there.map(e => e.title),
      images: imagesOf(there),
    }, PRIORITY.venue);
  }

  const cities = topCounts(live, e => e.city);
  if (cities.length >= 2) {
    push({
      id: 'cross.cities', type: 'chips', section: 'exhibitions', kicker: tx(lang, 'cities.kicker'),
      title: capitalize(counted(lang, 'cities', cities.length)),
      chips: cities.map(([c]) => c),
    }, PRIORITY.cities);
  }

  if (minor.length > 0) {
    const others = cur.filter(e => minor.includes(e.section));
    push({
      id: 'cross.others', type: 'chips', section: minor[0], kicker: tx(lang, major.length ? 'others.kicker' : 'others.kickerOnly'),
      title: capitalize(joinList(lang, minor.map(s => unitCount(s, by(cur, s).length)))),
      chips: others.map(e => e.title).slice(0, 16),
      images: imagesOf(others),
    }, PRIORITY.others);
  }

  const daily = cur.filter(e => isDay(e.date));
  if (daily.length >= 12) {
    const monthSections = present.map(x => x.s);
    const months = Array.from({ length: 12 }, (_, m) => {
      const inMonth = daily.filter(e => parseInt(e.date.slice(5, 7), 10) === m + 1);
      return { label: monthName(lang, m, 'narrow'), bySection: monthSections.map(s => inMonth.filter(e => e.section === s).length), total: inMonth.length };
    });
    const best = months.reduce((a, b, i) => (b.total > months[a].total ? i : a), 0);
    const inBest = daily.filter(e => parseInt(e.date.slice(5, 7), 10) === best + 1);
    push({
      id: 'cross.months', type: 'months', kicker: tx(lang, 'months.kicker'),
      title: `${capitalize(monthName(lang, best, 'long'))}: ${counted(lang, 'entries', months[best].total)}`,
      text: capitalize(joinList(lang, monthSections
        .map(s => [s, inBest.filter(e => e.section === s).length] as const)
        .filter(([, n]) => n > 0)
        .map(([s, n]) => unitCount(s, n)))) + '.',
      months: months.map(({ label, bySection }) => ({ label, bySection })),
      monthSections,
    }, PRIORITY.months);
  }

  push({ id: 'flower', type: 'flower', kicker: tx(lang, 'flower.kicker', { year }), counts }, 100);

  // Слишком много слайдов — выключаем наименее интересные
  const optional = slides.filter(s => s.score < 100).sort((a, b) => a.score - b.score);
  let visible = slides.length;
  for (const s of optional) {
    if (visible <= MAX_VISIBLE) break;
    s.hidden = true;
    visible--;
  }

  return {
    version: SUMMARY_VERSION,
    kind: 'year',
    period: String(year),
    language: lang,
    generated: today,
    slides: slides.map(({ score, ...s }) => (s.hidden ? s : { ...s, hidden: undefined })),
  };
}

function comparison(lang: Language, n: number, prev: number, prevYear: number): string {
  if (n === prev * 2) return tx(lang, 'compare.double', { year: prevYear });
  if (n === prev) return tx(lang, 'compare.same', { year: prevYear });
  return tx(lang, 'compare.prev', { year: prevYear, n: prev });
}

// Пересборка из свежих данных с сохранением ручных правок: порядок и выключенные слайды
// берутся из прежней версии по id, новые кандидаты встают на своё место из генератора
export function mergeWithPrevious(fresh: Summary, previous: Summary | null): Summary {
  if (!previous) return fresh;
  const prevIndex = new Map(previous.slides.map((s, i) => [s.id, i]));
  const prevHidden = new Map(previous.slides.map(s => [s.id, !!s.hidden]));
  const known = fresh.slides.filter(s => prevIndex.has(s.id)).sort((a, b) => prevIndex.get(a.id)! - prevIndex.get(b.id)!);
  // Слоты, которые в свежем списке занимали известные слайды, заполняем ими в прежнем порядке
  let k = 0;
  const slides = fresh.slides.map(s => {
    if (!prevIndex.has(s.id)) return s;
    const placed = known[k++];
    return { ...placed, hidden: prevHidden.get(placed.id) || undefined };
  });
  return { ...fresh, slides };
}
