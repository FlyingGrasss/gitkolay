"use client";

import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Downloads, GitHubReleasesLink } from "@/components/Downloads";
import { Alert } from "@/components/ui/Alert";
import { buttonClasses } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Skeleton } from "@/components/ui/Skeleton";
import { getReadmeHtml, getRepository } from "@/lib/github";
import { isValidRepo } from "@/lib/links";
import { prepareReadme } from "@/lib/readme";
import { useLoad } from "@/lib/useLoad";

const mainClasses = "mx-auto max-w-content px-4 py-8 sm:px-6 lg:px-8";
const linkClasses =
  "inline-flex items-center gap-1.5 rounded text-sm font-medium text-ink underline underline-offset-4 hover:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";

export function RepoPageSkeleton() {
  return (
    <main className={mainClasses} aria-busy="true">
      <p role="status" className="sr-only">
        Proje yükleniyor…
      </p>
      <Skeleton className="h-5 w-24" />
      <Skeleton className="mt-6 h-10 w-64" />
      <Skeleton className="mt-3 h-6 w-full max-w-xl" />
      <Skeleton className="mt-8 h-56 w-full rounded-container" />
    </main>
  );
}

function BackLink() {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-1.5 rounded text-sm font-medium text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />
      Yeni arama
    </Link>
  );
}

/** Spends the README request only when the visitor scrolls down to it. */
function LazyReadme({
  owner,
  repo,
  ready,
}: {
  owner: string;
  repo: string;
  ready: boolean;
}) {
  const marker = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!ready || !marker.current) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setVisible(true);
    });
    observer.observe(marker.current);

    return () => observer.disconnect();
  }, [ready]);

  return visible ? (
    <Readme owner={owner} repo={repo} />
  ) : (
    <div ref={marker} aria-hidden="true" className="mt-12 h-64" />
  );
}

function Readme({ owner, repo }: { owner: string; repo: string }) {
  const load = useCallback(async () => {
    const html = await getReadmeHtml(owner, repo);
    return html ? prepareReadme(html, owner, repo) : null;
  }, [owner, repo]);
  const [state, retry] = useLoad(load);

  if (state.status === "ready" && !state.data) {
    return null;
  }

  return (
    <section
      aria-labelledby="about-title"
      aria-busy={state.status === "loading"}
      className="mt-12 border-t border-line pt-8"
    >
      <h2 id="about-title" className="text-xl font-semibold text-ink">
        Proje hakkında
      </h2>
      <div className="mt-5 max-w-3xl">
        {state.status === "loading" ? (
          <Skeleton className="h-64 w-full rounded-container" />
        ) : state.status === "error" ? (
          <ErrorNotice message={state.message} onRetry={retry} />
        ) : (
          <div
            className="readme"
            dangerouslySetInnerHTML={{ __html: state.data ?? "" }}
          />
        )}
      </div>
    </section>
  );
}

function Project({ owner, repo }: { owner: string; repo: string }) {
  const load = useCallback(() => getRepository(owner, repo), [owner, repo]);
  const [state, retry] = useLoad(load);
  const [downloadsSettled, setDownloadsSettled] = useState(false);
  const handleSettled = useCallback(() => setDownloadsSettled(true), []);
  const name = state.status === "ready" ? state.data.name : null;

  useEffect(() => {
    if (name) document.title = `${name} indir — GitKolay`;
  }, [name]);

  if (state.status === "loading") {
    return <RepoPageSkeleton />;
  }

  if (state.status === "error") {
    return (
      <main className={mainClasses}>
        <BackLink />
        <div className="mt-6">
          <ErrorNotice
            title="Proje açılamadı"
            message={state.message}
            onRetry={retry}
          >
            {state.notFound ? null : (
              <GitHubReleasesLink owner={owner} repo={repo} />
            )}
          </ErrorNotice>
        </div>
      </main>
    );
  }

  const project = state.data;
  const homepage = /^https?:\/\//i.test(project.homepage ?? "")
    ? project.homepage
    : null;

  return (
    <main className={mainClasses}>
      <BackLink />

      <div className="mt-6 flex items-start gap-4">
        <img
          src={project.owner.avatar_url}
          alt=""
          width={56}
          height={56}
          className="h-14 w-14 shrink-0 rounded-container border border-line bg-subtle"
        />
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {project.name}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Yayınlayan: {project.owner.login}
          </p>
        </div>
      </div>

      {project.description ? (
        <p className="mt-4 max-w-3xl break-words text-base leading-7 text-ink">
          {project.description}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
        {homepage ? (
          <a
            href={homepage}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClasses}
          >
            Web sitesi
            <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
          </a>
        ) : null}
        <a
          href={project.html_url}
          target="_blank"
          rel="noopener noreferrer"
          className={linkClasses}
        >
          GitHub&apos;da aç
          <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
        </a>
      </div>

      <Downloads
        owner={project.owner.login}
        repo={project.name}
        onSettled={handleSettled}
      />
      <LazyReadme
        owner={project.owner.login}
        repo={project.name}
        ready={downloadsSettled}
      />
    </main>
  );
}

export function RepoPage() {
  const params = useSearchParams();
  const owner = (params.get("owner") ?? "").trim();
  const repo = (params.get("repo") ?? "").trim();

  if (!isValidRepo(owner, repo)) {
    return (
      <main className={mainClasses}>
        <Alert tone="warning" title="Proje seçilmedi">
          <p>Önce ana sayfadan bir proje bulun.</p>
          <Link
            href="/"
            className={buttonClasses({
              variant: "secondary",
              size: "sm",
              className: "mt-3",
            })}
          >
            Ana sayfaya dön
          </Link>
        </Alert>
      </main>
    );
  }

  return <Project key={`${owner}/${repo}`} owner={owner} repo={repo} />;
}
