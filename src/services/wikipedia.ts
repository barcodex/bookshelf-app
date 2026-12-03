// Поиск постера фильма в Википедии: без ключей и аккаунтов.
// IMDb id → элемент Wikidata (свойство P345) → статья в английской или русской Википедии →
// картинка из её инфобокса. Постеры там несвободные (fair use), поэтому нужен pilicense=any,
// и хранятся они уменьшенными — для приложения этого хватает.
// origin=* разрешает анонимные запросы к API из браузера (CORS).

const WIKIS = ['en', 'ru'];

export interface PosterQuery {
  imdb: string;
  title: string;
  year: string;
  season?: string;  // у сериала: сначала ищем постер этого сезона
}

export interface FoundPoster {
  blob: Blob;
  page: string;   // адрес статьи, из которой взят постер
}

async function getJson(url: string): Promise<any> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

const api = (host: string, params: Record<string, string>) =>
  `https://${host}/w/api.php?` + new URLSearchParams({ format: 'json', origin: '*', ...params }).toString();

// Статьи о фильме по языкам: { en: 'Licorice Pizza', ru: 'Лакричная пицца' }
async function articlesByImdb(imdbId: string): Promise<Record<string, string>> {
  const search = await getJson(api('www.wikidata.org', {
    action: 'query', list: 'search', srsearch: `haswbstatement:P345=${imdbId}`, srlimit: '1',
  }));
  const qid: string | undefined = search?.query?.search?.[0]?.title;
  if (!qid) return {};
  const entity = await getJson(api('www.wikidata.org', {
    action: 'wbgetentities', ids: qid, props: 'sitelinks', sitefilter: WIKIS.map(w => `${w}wiki`).join('|'),
  }));
  const links = entity?.entities?.[qid]?.sitelinks ?? {};
  const out: Record<string, string> = {};
  for (const w of WIKIS) if (links[`${w}wiki`]?.title) out[w] = links[`${w}wiki`].title;
  return out;
}

// Без IMDb: первая статья поиска «название год film» в английской Википедии
async function articleByTitle(title: string, year: string): Promise<Record<string, string>> {
  const search = await getJson(api('en.wikipedia.org', {
    action: 'query', list: 'search', srsearch: `${title} ${year} film`.trim(), srlimit: '1',
  }));
  const found: string | undefined = search?.query?.search?.[0]?.title;
  return found ? { en: found } : {};
}

// strict: статья о сезоне. Редирект на раздел другой статьи («The Expanse (season 1)» ведёт
// в список серий) — это не статья о сезоне, картинки оттуда не берём
async function pageImage(wiki: string, title: string, strict = false): Promise<string | null> {
  const data = await getJson(api(`${wiki}.wikipedia.org`, {
    action: 'query', prop: 'pageimages', titles: title, redirects: '1',
    piprop: 'original|thumbnail', pithumbsize: '600', pilicense: 'any',
  }));
  if (strict && (data?.query?.redirects ?? []).some((r: any) => r.tofragment || /^List of /.test(r.to))) return null;
  const pages = Object.values(data?.query?.pages ?? {}) as any[];
  const page = pages[0];
  return page?.thumbnail?.source ?? page?.original?.source ?? null;
}

// Статьи о сезонах в английской Википедии называются «Severance season 2»,
// у старых сериалов ещё «The Expanse (season 1)»; редиректы API разрешит само
function seasonArticles(seriesTitle: string, season: string): string[] {
  const base = seriesTitle.replace(/\s*\((?:[^)]*\s)?(?:TV series|miniseries)[^)]*\)$/i, '').trim();
  return [`${base} season ${season}`, `${base} (season ${season})`];
}

export async function findWikipediaPoster(q: PosterQuery): Promise<FoundPoster | null> {
  const imdbId = q.imdb.match(/\btt\d{5,}\b/)?.[0];
  let articles: Record<string, string> = {};
  if (imdbId) articles = await articlesByImdb(imdbId);
  else if (q.title.trim()) articles = await articleByTitle(q.title.trim(), q.year.trim());

  // Для сериала: постер сезона, если о нём есть статья, иначе постер всего сериала
  const season = q.season?.trim();
  const candidates: [string, string, boolean][] = [];
  if (season && (articles.en || q.title.trim())) {
    for (const t of seasonArticles(articles.en || q.title.trim(), season)) candidates.push(['en', t, true]);
  }
  for (const wiki of WIKIS) if (articles[wiki]) candidates.push([wiki, articles[wiki], false]);

  for (const [wiki, title, strict] of candidates) {
    const src = await pageImage(wiki, title, strict);
    if (!src || /\.svg(\.png)?$/i.test(src)) continue;
    const res = await fetch(src);
    if (!res.ok) continue;
    return {
      blob: await res.blob(),
      page: `https://${wiki}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
    };
  }
  return null;
}

// ── Обложки книг ────────────────────────────────────────────────────────
// Ищем статью о книге: в русской Википедии по названию и автору, в английской — по названию
// оригинала. Берём статью, только если её заголовок похож на название книги: иначе поиск
// легко находит статью об авторе, и в строке оказался бы его портрет.

export interface CoverQuery {
  title: string;
  original_title: string;
  author: string;
}

const simplify = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ё/g, 'е')
    .replace(/\(.*?\)/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function sameTitle(article: string, title: string): boolean {
  const a = simplify(article);
  const t = simplify(title);
  return !!t && (a === t || a.startsWith(`${t} `) || t.startsWith(`${a} `) && a.length >= 4);
}

async function bookArticle(wiki: string, title: string, author: string): Promise<string | null> {
  const lastName = author.trim().split(/\s+/).pop() ?? '';
  const search = await getJson(api(`${wiki}.wikipedia.org`, {
    action: 'query', list: 'search', srsearch: `${title} ${lastName}`.trim(), srlimit: '5',
  }));
  const hits: { title: string }[] = search?.query?.search ?? [];
  return hits.find(h => sameTitle(h.title, title))?.title ?? null;
}

export async function findWikipediaCover(q: CoverQuery): Promise<FoundPoster | null> {
  const tries: [string, string][] = [];
  if (q.title.trim()) tries.push(['ru', q.title.trim()]);
  const original = q.original_title.trim();
  if (original) tries.push(['en', original]);
  else if (q.title.trim() && !/[а-яё]/i.test(q.title)) tries.push(['en', q.title.trim()]);

  for (const [wiki, title] of tries) {
    const article = await bookArticle(wiki, title, q.author);
    if (!article) continue;
    const src = await pageImage(wiki, article);
    if (!src || /\.svg(\.png)?$/i.test(src)) continue;
    const res = await fetch(src);
    if (!res.ok) continue;
    return {
      blob: await res.blob(),
      page: `https://${wiki}.wikipedia.org/wiki/${encodeURIComponent(article.replace(/ /g, '_'))}`,
    };
  }
  return null;
}
