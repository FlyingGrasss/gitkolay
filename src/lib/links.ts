export type SearchTarget =
  | { kind: "repo"; owner: string; repo: string }
  | { kind: "search"; query: string };

const OWNER = "[a-z\\d](?:[a-z\\d-]{0,38})";
const REPO = "[\\w.-]+";
const LINK_PATTERN = new RegExp(
  `^(?:https?://)?(?:www\\.)?github\\.com/(${OWNER})(?:/(${REPO}))?/?(?:[/?#].*)?$`,
  "i",
);
const SHORT_PATTERN = new RegExp(`^(${OWNER})/(${REPO})$`, "i");

/** Turns what the visitor typed into either one project or a search. */
export function parseSearchInput(raw: string): SearchTarget {
  const value = raw.trim();
  const match = LINK_PATTERN.exec(value) ?? SHORT_PATTERN.exec(value);

  if (!match) {
    return { kind: "search", query: value };
  }

  const owner = match[1];
  const repo = match[2]?.replace(/\.git$/i, "");

  return repo
    ? { kind: "repo", owner, repo }
    : { kind: "search", query: `user:${owner}` };
}

/** Rejects values such as ".." that would reach a different API address. */
export function isValidRepo(owner: string, repo: string): boolean {
  return SHORT_PATTERN.test(`${owner}/${repo}`) && !/^\.{1,2}$/.test(repo);
}

export function repoHref(owner: string, repo: string): string {
  return `/repo?${new URLSearchParams({ owner, repo }).toString()}`;
}
