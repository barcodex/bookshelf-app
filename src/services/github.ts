import { Settings } from './storage';

const BASE = 'https://api.github.com';

// Ветка, в которой лежат карточки: ветка по умолчанию, запомненная при подключении
const branchOf = (settings: Settings) => settings.branch ?? 'main';

export type GitHubErrorType = 'auth' | 'not_found' | 'rate_limit' | 'server' | 'network';

export class GitHubError extends Error {
  constructor(
    message: string,
    public readonly status: number | null,
    public readonly type: GitHubErrorType,
  ) {
    super(message);
    this.name = 'GitHubError';
  }
}

function classifyStatus(status: number): GitHubErrorType {
  if (status === 401 || status === 403) return 'auth';
  if (status === 404) return 'not_found';
  if (status === 429) return 'rate_limit';
  return 'server';
}

async function request<T = unknown>(
  settings: Settings,
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const url = `${BASE}${path}${path.includes('?') ? '&' : '?'}t=${Date.now()}`;
  console.log(`[GitHub API Request] ${method} ${path} | Repo: ${settings.repo}`);
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${settings.token}`,
        Accept: 'application/vnd.github.v3+json',
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    console.log('[GitHub API Network Error]', e);
    throw new GitHubError('Нет подключения к GitHub', null, 'network');
  }

  console.log(`[GitHub API Response] ${path} Status: ${res.status}`);

  if (!res.ok) {
    const msg = await res.text().catch(() => res.statusText);
    console.log(`[GitHub API Error] ${res.status}: ${msg}`);
    throw new GitHubError(`GitHub ${res.status}: ${msg}`, res.status, classifyStatus(res.status));
  }
  const data = await res.json();
  return data as T;
}

const toBase64 = (str: string): string => {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

const fromBase64 = (b64: string): string => {
  const binary = atob(b64.replace(/\n/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
};

interface GithubFile {
  content: string;
  sha: string;
}

interface GithubDirEntry {
  name: string;
  path: string;
  type: 'file' | 'dir';
}

// ref — коммит или ветка, из которых читать файл; без него читается ветка по умолчанию
export async function getFile(settings: Settings, path: string, ref?: string) {
  const query = ref ? `?ref=${encodeURIComponent(ref)}` : '';
  const data = await request<GithubFile>(settings, 'GET', `/repos/${settings.repo}/contents/${path}${query}`);
  return {
    content: fromBase64(data.content),
    sha: data.sha,
  };
}

export async function saveFile(
  settings: Settings,
  path: string,
  content: string,
  sha: string | undefined,
  message?: string,
): Promise<string> {
  const result = await request<{ commit: { sha: string } }>(
    settings, 'PUT', `/repos/${settings.repo}/contents/${path}`, {
      message: message ?? (sha ? `Update ${path}` : `Add ${path}`),
      content: toBase64(content),
      ...(sha ? { sha } : {}),
    }
  );
  return result.commit.sha;
}

// Файл для коммита: текст, двоичные данные в base64 (картинки) или удаление
export type CommitFile =
  | { path: string; content: string }
  | { path: string; base64: string }
  | { path: string; remove: true };

// Записывает несколько файлов одним коммитом в рабочую ветку (Git Data API); возвращает SHA коммита.
// Если ветка ушла вперёд после parentSha, GitHub отклонит обновление ссылки (422).
export async function commitFiles(
  settings: Settings,
  parentSha: string,
  files: CommitFile[],
  message: string,
): Promise<string> {
  const repo = `/repos/${settings.repo}`;
  const parent = await request<{ tree: { sha: string } }>(settings, 'GET', `${repo}/git/commits/${parentSha}`);
  // Двоичные файлы нельзя передать в дереве текстом — сначала создаём для них блобы
  const entries = await Promise.all(files.map(async f => {
    if ('remove' in f) return { path: f.path, mode: '100644', type: 'blob', sha: null };
    if ('base64' in f) {
      const blob = await request<{ sha: string }>(settings, 'POST', `${repo}/git/blobs`, {
        content: f.base64,
        encoding: 'base64',
      });
      return { path: f.path, mode: '100644', type: 'blob', sha: blob.sha };
    }
    return { path: f.path, mode: '100644', type: 'blob', content: f.content };
  }));
  const tree = await request<{ sha: string }>(settings, 'POST', `${repo}/git/trees`, {
    base_tree: parent.tree.sha,
    tree: entries,
  });
  const commit = await request<{ sha: string }>(settings, 'POST', `${repo}/git/commits`, {
    message,
    tree: tree.sha,
    parents: [parentSha],
  });
  await request(settings, 'PATCH', `${repo}/git/refs/heads/${branchOf(settings)}`, { sha: commit.sha });
  return commit.sha;
}

// Двоичный файл из репозитория (картинка) как Blob
export async function getRawFile(settings: Settings, path: string): Promise<Blob> {
  const url = `${BASE}/repos/${settings.repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${settings.token}`,
        Accept: 'application/vnd.github.raw',
      },
    });
  } catch {
    throw new GitHubError('Нет подключения к GitHub', null, 'network');
  }
  if (!res.ok) {
    throw new GitHubError(`GitHub ${res.status}: ${path}`, res.status, classifyStatus(res.status));
  }
  return res.blob();
}

export async function listDirectory(settings: Settings, path: string) {
  return request<GithubDirEntry[]>(settings, 'GET', `/repos/${settings.repo}/contents/${path}`);
}

export async function getLatestCommitSha(settings: Settings): Promise<string> {
  const data = await request<{ object: { sha: string } }>(
    settings, 'GET', `/repos/${settings.repo}/git/refs/heads/${branchOf(settings)}`
  );
  return data.object.sha;
}

interface ChangedFile {
  filename: string;
  status: 'added' | 'modified' | 'removed' | 'renamed';
  previous_filename?: string;
}

export async function getChangedFiles(
  settings: Settings,
  oldSha: string,
  newSha: string,
): Promise<ChangedFile[]> {
  const data = await request<{ files?: ChangedFile[] }>(
    settings, 'GET', `/repos/${settings.repo}/compare/${oldSha}...${newSha}`
  );
  return data.files ?? [];
}

export interface RepoInfo {
  default_branch: string;
  // Права того, кто подключается; у fine-grained токена GitHub их может и не прислать
  permissions?: { push?: boolean };
}

export async function validateAccess(settings: Settings): Promise<RepoInfo> {
  return request<RepoInfo>(settings, 'GET', `/repos/${settings.repo}`);
}

// Создаёт папку books, если её нет; true — папки не было (новый или пустой репозиторий)
export async function ensureBooksFolder(settings: Settings): Promise<boolean> {
  try {
    await listDirectory(settings, 'books');
    return false;
  } catch (e) {
    if (e instanceof GitHubError && e.type === 'not_found') {
      await saveFile(settings, 'books/.gitkeep', '', undefined, 'Initialize books folder');
      return true;
    }
    throw e;
  }
}
