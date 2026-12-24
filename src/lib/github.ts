import { cached, remember } from "@/lib/cache";
import { findLatest } from "@/lib/releases";
import type { GitHubRelease, GitHubRepo } from "@/lib/types";

const API_BASE = "https://api.github.com";
const API_VERSION = "2022-11-28";
const REQUEST_TIMEOUT_MS = 15_000;
const RELEASE_COUNT = 15;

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

async function request(
  path: string,
  accept = "application/vnd.github+json",
): Promise<string> {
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

// GitHub sends far more than we show; keep only that so it fits in storage.
function trimRepo(repo: GitHubRepo): GitHubRepo {
  return {
    id: repo.id,
    name: repo.name,
    full_name: repo.full_name,
    owner: { login: repo.owner.login, avatar_url: repo.owner.avatar_url },
    description: repo.description,
    homepage: repo.homepage,
    updated_at: repo.updated_at,
    html_url: repo.html_url,
    stargazers_count: repo.stargazers_count,
  };
}

function trimRelease(release: GitHubRelease): GitHubRelease {
  return {
    id: release.id,
    name: release.name,
    tag_name: release.tag_name,
    html_url: release.html_url,
    prerelease: release.prerelease,
    published_at: release.published_at,
    created_at: release.created_at,
    assets: release.assets.map((asset) => ({
      id: asset.id,
      name: asset.name,
      size: asset.size,
      browser_download_url: asset.browser_download_url,
    })),
  };
}

export function searchRepos(query: string): Promise<GitHubRepo[]> {
  // GitHub hides forks by default, but some popular programs are forks
  // (cagritaskn/GoodbyeDPI-Turkey). The order stays GitHub's own best match.
  const q = `${query} fork:true`;

  return cached(`search:${q}`, async () => {
    const params = new URLSearchParams({ q, per_page: "24" });
    const result = await requestJson<{ items: GitHubRepo[] }>(
      `/search/repositories?${params.toString()}`,
    );
    const repos = result.items.map(trimRepo);
    // Searches have their own limit, so opening a result costs one request less.
    for (const repo of repos) {
      remember(repoPath(repo.owner.login, repo.name), repo);
    }
    return repos;
  });
}

export function getRepository(owner: string, repo: string): Promise<GitHubRepo> {
  const path = repoPath(owner, repo);
  return cached(path, async () => trimRepo(await requestJson<GitHubRepo>(path)));
}

export interface ReleaseList {
  latest: GitHubRelease | null;
  older: GitHubRelease[];
}

export function getReleases(owner: string, repo: string): Promise<ReleaseList> {
  const base = `${repoPath(owner, repo)}/releases`;

  return cached(base, async () => {
    const releases = (
      await requestJson<GitHubRelease[]>(`${base}?per_page=${RELEASE_COUNT}`)
    ).map(trimRelease);
    let latest = findLatest(releases, releases.length < RELEASE_COUNT);

    // The list alone can be unclear (patches to old versions, several products
    // in one project). Only then spend a request on GitHub's own answer.
    if (latest === undefined) {
      const marked = await nullWhenMissing(
        requestJson<GitHubRelease>(`${base}/latest`),
      );
      latest = marked ? trimRelease(marked) : releases[0];
    }

    return {
      latest,
      older: releases.filter((release) => release.id !== latest?.id),
    };
  });
}

export function getReadmeHtml(
  owner: string,
  repo: string,
): Promise<string | null> {
  const path = `${repoPath(owner, repo)}/readme`;
  return cached(path, () =>
    nullWhenMissing(request(path, "application/vnd.github.html+json")),
  );
}

export function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Beklenmeyen bir sorun oluştu. Tekrar deneyin.";
}
