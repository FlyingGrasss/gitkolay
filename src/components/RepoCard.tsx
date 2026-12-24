import { Star } from "lucide-react";
import Link from "next/link";
import { formatCount, formatUpdatedAt } from "@/lib/format";
import { repoHref } from "@/lib/links";
import type { GitHubRepo } from "@/lib/types";

export function RepoCard({ repo }: { repo: GitHubRepo }) {
  return (
    <Link
      href={repoHref(repo.owner.login, repo.name)}
      className="group flex h-full flex-col rounded-container border border-line bg-surface p-5 transition-colors hover:border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
    >
      <div className="flex items-center gap-3">
        <img
          src={repo.owner.avatar_url}
          alt=""
          width={40}
          height={40}
          loading="lazy"
          className="h-10 w-10 shrink-0 rounded-field border border-line bg-subtle"
        />
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-ink group-hover:underline">
            {repo.name}
          </h3>
          <p className="truncate text-sm text-muted">{repo.owner.login}</p>
        </div>
      </div>

      <p className="mt-3 line-clamp-2 break-words text-sm leading-5 text-muted">
        {repo.description || "Açıklama eklenmemiş."}
      </p>

      <p className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-4 text-sm text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Star aria-hidden="true" className="h-4 w-4" />
          {formatCount(repo.stargazers_count)}
          <span className="sr-only">yıldız</span>
        </span>
        <span>Güncellendi: {formatUpdatedAt(repo.updated_at)}</span>
      </p>
    </Link>
  );
}
