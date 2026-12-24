"use client";

import { Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, type FormEvent } from "react";
import { RepoCard } from "@/components/RepoCard";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Skeleton } from "@/components/ui/Skeleton";
import { helpClasses, inputClasses, labelClasses } from "@/components/ui/form";
import { searchRepos } from "@/lib/github";
import { parseSearchInput, repoHref } from "@/lib/links";
import type { GitHubRepo } from "@/lib/types";
import { useLoad, type LoadState } from "@/lib/useLoad";

function SearchForm({ query }: { query: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const shownQuery = useRef("");

  // The browser owns the text, so typing before the page's script loads is
  // kept. Only follow the address bar when it changes (search, back, forward).
  useEffect(() => {
    if (input.current && shownQuery.current !== query) {
      input.current.value = query;
      shownQuery.current = query;
    }
  }, [query]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const target = parseSearchInput(input.current?.value ?? "");

    if (target.kind === "repo") {
      router.push(repoHref(target.owner, target.repo));
    } else if (target.query) {
      router.push(`/?${new URLSearchParams({ q: target.query }).toString()}`);
    }
  };

  return (
    <form role="search" onSubmit={handleSubmit} className="mt-8 max-w-2xl">
      <label htmlFor="project-search" className={labelClasses}>
        Program adı veya GitHub bağlantısı
      </label>
      <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
        <input
          id="project-search"
          ref={input}
          name="q"
          type="text"
          defaultValue={query}
          aria-describedby="project-search-help"
          autoCapitalize="none"
          autoComplete="off"
          enterKeyHint="search"
          spellCheck={false}
          required
          className={inputClasses()}
        />
        <Button type="submit" size="lg" className="h-auto min-h-11 shrink-0">
          <Search aria-hidden="true" className="h-4 w-4" />
          Ara
        </Button>
      </div>
      <p id="project-search-help" className={helpClasses}>
        Örneğin: obs studio
      </p>
    </form>
  );
}

function SearchResults({ query }: { query: string }) {
  const load = useCallback(() => searchRepos(query), [query]);
  const [state, retry] = useLoad(load);

  return (
    <>
      <p role="status" className="sr-only">
        {state.status === "loading"
          ? "Projeler aranıyor…"
          : state.status === "ready"
            ? `${state.data.length} proje listelendi.`
            : ""}
      </p>
      <ResultList state={state} retry={retry} />
    </>
  );
}

function ResultList({
  state,
  retry,
}: {
  state: LoadState<GitHubRepo[]>;
  retry: () => void;
}) {
  if (state.status === "error") {
    return <ErrorNotice message={state.message} onRetry={retry} />;
  }

  if (state.status === "loading") {
    return (
      <div aria-busy="true">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-44 rounded-container" />
          ))}
        </div>
      </div>
    );
  }

  if (state.data.length === 0) {
    return (
      <EmptyState
        icon={<Search aria-hidden="true" className="h-8 w-8" />}
        title="Sonuç bulunamadı"
        description="Yazımı kontrol edin veya projenin GitHub bağlantısını yapıştırın."
      />
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {state.data.map((repo) => (
        <li key={repo.id}>
          <RepoCard repo={repo} />
        </li>
      ))}
    </ul>
  );
}

export function HomeView({ query }: { query: string }) {
  return (
    <main className="mx-auto max-w-content px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
        GitHub&apos;dan kolayca indirin
      </h1>
      <p className="mt-3 max-w-2xl text-base leading-7 text-muted">
        Programı bulun, cihazınıza uygun dosyayı indirin.
      </p>

      <SearchForm query={query} />

      {query ? (
        <section aria-labelledby="results-title" className="mt-10">
          <h2 id="results-title" className="mb-4 text-xl font-semibold text-ink">
            Sonuçlar
          </h2>
          <SearchResults query={query} />
        </section>
      ) : null}
    </main>
  );
}

export function HomePage() {
  const router = useRouter();
  const query = (useSearchParams().get("q") ?? "").trim();
  const target = parseSearchInput(query);
  const projectHref =
    target.kind === "repo" ? repoHref(target.owner, target.repo) : null;

  // A link submitted before the page's script loaded arrives here as a query.
  useEffect(() => {
    if (projectHref) router.replace(projectHref);
  }, [projectHref, router]);

  return <HomeView query={target.kind === "search" ? target.query : ""} />;
}
