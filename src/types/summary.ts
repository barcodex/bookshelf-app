import { SectionId } from '../utils/sections';

// Итоги года (позже и месяца): готовая презентация из слайдов-сторис.
// Хранится в репозитории дневника как summaries/<год>/<год>.json. Слайды описаны данными
// (тип, цифры, подписи, ссылки на картинки), а не картинками: приложение рисует их само,
// поэтому старые итоги можно показать в новом оформлении, а PNG и видео делаются на лету.

export const SUMMARY_VERSION = 1;

export interface ImageRef {
  folder: string;  // 'books'
  slug: string;
  name: string;    // имя файла в <folder>/images/<slug>/
}

export interface SlideRow {
  label: string;
  value: number;
  display?: string;      // как показать значение, если не просто число («9.93»)
  section?: SectionId;   // цвет полоски
  image?: ImageRef;
}

export interface SlideCount {
  section: SectionId;
  n: number;
  label: string;  // «книг»
}

export type SlideType =
  | 'cover'    // обложка: год и цветок
  | 'total'    // всего записей и полоски по разделам
  | 'count'    // большое число раздела, ряд обложек или точки
  | 'top'      // лучшие по рейтингу
  | 'bars'     // кто или где чаще всего
  | 'span'     // разброс по годам выхода
  | 'speed'    // быстрее и дольше всего
  | 'chips'    // список названий плашками
  | 'months'   // активность по месяцам
  | 'flower';  // финал: цветок с лепестками по разделам

export interface Slide {
  id: string;            // кандидат, из которого собран слайд: 'books.count', 'cross.months'
  type: SlideType;
  section?: SectionId;   // цвет фона; без него — нейтральный
  hidden?: boolean;      // выключен в презентации, но остаётся в файле, чтобы его можно было вернуть
  kicker?: string;       // строчка над главным
  big?: string;          // большое число
  bigUnit?: string;      // подпись мелким шрифтом справа от числа
  title?: string;
  text?: string;
  footnote?: string;     // мелко внизу (антипремии и пояснения)
  rows?: SlideRow[];
  counts?: SlideCount[];
  chips?: string[];
  images?: ImageRef[];
  dots?: { filled: number; outlined: number; legend: string };
  values?: number[];     // span: годы выхода
  axis?: [string, string];
  months?: { label: string; bySection: number[] }[];  // bySection в порядке monthSections
  monthSections?: SectionId[];
  second?: { kicker: string; big: string; bigUnit?: string; text?: string };
}

export interface Summary {
  version: number;
  kind: 'year';
  period: string;        // '2026'
  language: string;      // язык подписей
  generated: string;     // дата сборки YYYY-MM-DD
  slides: Slide[];
}
