import type { GitHubRelease, GitHubRepo } from "@/lib/types";

const API_BASE = "https://api.github.com";
const API_VERSION = "2022-11-28";
const REQUEST_TIMEOUT_MS = 15_000;
// GitHub allows few anonymous requests per hour, so going back must not refetch.
const CACHE_TTL_MS = 5 * 60_000;

export class GitHubApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "GitHubApiError";
    this.status = status;
  }
}

function rateLimitMessage(response: Response): string {
  const reset = Number(response.headers.get("x-ratelimit-reset"));

  if (!reset) {
    return "GitHub'ın istek sınırı doldu. Biraz sonra tekrar deneyin.";
  }

  const time = new Intl.DateTimeFormat("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(reset * 1000));

  return `GitHub'ın istek sınırı doldu. Saat ${time} sonrasında tekrar deneyin.`;
}

function errorMessage(response: Response): string {
  const { status } = response;

  if (status === 404) return "Bu proje bulunamadı. Adı veya bağlantıyı kontrol edin.";
  if (status === 422) return "Bu arama yapılamadı. Farklı bir ad deneyin.";
  if (
    status === 429 ||
    (status === 403 && response.headers.get("x-ratelimit-remaining") === "0")
  ) {
    return rateLimitMessage(response);
  }
  if (status >= 500) {
    return "GitHub şu anda yanıt vermiyor. Biraz sonra tekrar deneyin.";
  }
  return "GitHub isteği tamamlanamadı. Biraz sonra tekrar deneyin.";
}

async function fetchText(path: string, accept: string): Promise<string> {
  let response: Response;
  let text: string;

  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers: { Accept: accept, "X-GitHub-Api-Version": API_VERSION },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    text = await response.text();
  } catch {
    throw new Error(
      "GitHub'a ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.",
    );
  }

  if (!response.ok) {
    throw new GitHubApiError(response.status, errorMessage(response));
  }

  return text;
}

const cache = new Map<string, { expires: number; text: Promise<string> }>();

function request(
  path: string,
  accept = "application/vnd.github+json",
): Promise<string> {
  const cached = cache.get(path);

  if (cached && cached.expires > Date.now()) {
    return cached.text;
  }

  const text = fetchText(path, accept);
  cache.set(path, { expires: Date.now() + CACHE_TTL_MS, text });
  text.catch(() => cache.delete(path));

  return text;
}

async function requestJson<T>(path: string): Promise<T> {
  return JSON.parse(await request(path)) as T;
}

async function nullWhenMissing<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof GitHubApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

function repoPath(owner: string, repo: string): string {
  return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

export async function searchRepos(query: string): Promise<GitHubRepo[]> {
  const params = new URLSearchParams({ q: query, per_page: "24" });
  const result = await requestJson<{ items: GitHubRepo[] }>(
    `/search/repositories?${params.toString()}`,
  );
  return result.items;
}

export function getRepository(owner: string, repo: string): Promise<GitHubRepo> {
  return requestJson<GitHubRepo>(repoPath(owner, repo));
}

export interface ReleaseList {
  latest: GitHubRelease | null;
  older: GitHubRelease[];
}

export async function getReleases(
  owner: string,
  repo: string,
): Promise<ReleaseList> {
  const base = `${repoPath(owner, repo)}/releases`;
  // The newest entry can be a beta or a patch to an old version, so ask GitHub
  // which release the project itself marks as the latest one.
  const [releases, marked] = await Promise.all([
    requestJson<GitHubRelease[]>(`${base}?per_page=15`),
    nullWhenMissing(requestJson<GitHubRelease>(`${base}/latest`)),
  ]);
  const latest = marked ?? releases[0] ?? null;

  return {
    latest,
    older: releases.filter((release) => release.id !== latest?.id),
  };
}

export function getReadmeHtml(
  owner: string,
  repo: string,
): Promise<string | null> {
  return nullWhenMissing(
    request(`${repoPath(owner, repo)}/readme`, "application/vnd.github.html+json"),
  );
}

export function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Beklenmeyen bir sorun oluştu. Tekrar deneyin.";
}
