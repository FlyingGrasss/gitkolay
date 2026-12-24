"use client";

import { Download, PackageOpen } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatAbsoluteDate, formatSize } from "@/lib/format";
import { getReleases } from "@/lib/github";
import {
  PLATFORM_LABELS,
  describeAsset,
  detectVisitorPlatform,
  groupAssets,
  isTechnicalFile,
  pickAsset,
  type Platform,
} from "@/lib/releases";
import type { GitHubRelease, GitHubReleaseAsset } from "@/lib/types";
import { useLoad } from "@/lib/useLoad";

const summaryClasses =
  "cursor-pointer rounded px-1 py-2 text-sm font-medium text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";

function releaseDate(release: GitHubRelease): string {
  return formatAbsoluteDate(release.published_at ?? release.created_at);
}

function AssetList({ assets }: { assets: GitHubReleaseAsset[] }) {
  return (
    <ul className="divide-y divide-line">
      {assets.map((asset) => {
        const description = describeAsset(asset.name);

        return (
          <li key={asset.id} className="flex items-center gap-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="break-all text-sm font-medium text-ink">
                {asset.name}
              </p>
              <p className="mt-0.5 text-sm text-muted">
                {description ? `${description} · ` : ""}
                {formatSize(asset.size)}
              </p>
            </div>
            <a
              href={asset.browser_download_url}
              aria-label={`${asset.name} dosyasını indir`}
              className={buttonClasses({
                variant: "secondary",
                size: "sm",
                className: "shrink-0",
              })}
            >
              <Download aria-hidden="true" className="h-4 w-4" />
              İndir
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function ReleaseFiles({
  release,
  visitor,
}: {
  release: GitHubRelease;
  visitor: Platform | null;
}) {
  const technical = release.assets.filter((asset) => isTechnicalFile(asset.name));
  const useful = release.assets.filter((asset) => !isTechnicalFile(asset.name));

  if (release.assets.length === 0) {
    return (
      <p className="py-3 text-sm text-muted">
        Bu sürümde indirilecek dosya yok.
      </p>
    );
  }

  return (
    <>
      {groupAssets(useful, visitor).map((group) => (
        <div key={group.platform} className="mt-4">
          <h4 className="text-sm font-semibold text-ink">
            {PLATFORM_LABELS[group.platform]}
          </h4>
          <AssetList assets={group.assets} />
        </div>
      ))}
      {technical.length > 0 ? (
        <details className="mt-3">
          <summary className={summaryClasses}>
            Teknik dosyalar ({technical.length})
          </summary>
          <AssetList assets={technical} />
        </details>
      ) : null}
    </>
  );
}

function LatestRelease({
  release,
  visitor,
}: {
  release: GitHubRelease;
  visitor: Platform | null;
}) {
  const suggested = pickAsset(release.assets, visitor);

  return (
    <div className="rounded-container border border-line p-5 sm:p-6">
      <h3 className="break-words text-lg font-semibold text-ink">
        {release.name?.trim() || release.tag_name}
      </h3>
      <p className="mt-1 text-sm text-muted">
        {release.prerelease ? "Deneme sürümü" : "En yeni sürüm"} ·{" "}
        {releaseDate(release)}
      </p>

      {suggested && visitor ? (
        <div className="mt-5">
          <a
            href={suggested.browser_download_url}
            className={buttonClasses({
              size: "lg",
              className: "w-full sm:w-auto",
            })}
          >
            <Download aria-hidden="true" className="h-5 w-5" />
            {PLATFORM_LABELS[visitor]} için indir
          </a>
          <p className="mt-2 break-all text-sm text-muted">
            {suggested.name} ·{" "}
            <span className="whitespace-nowrap">
              {formatSize(suggested.size)}
            </span>
          </p>
        </div>
      ) : release.assets.length > 0 ? (
        <p className="mt-4 text-sm text-muted">
          Cihazınıza uygun dosyayı otomatik seçemedik. Aşağıdaki listeden
          seçebilirsiniz.
        </p>
      ) : null}

      {suggested ? (
        <details className="mt-4 border-t border-line pt-3">
          <summary className={summaryClasses}>Diğer cihazlar ve dosyalar</summary>
          <ReleaseFiles release={release} visitor={visitor} />
        </details>
      ) : (
        <ReleaseFiles release={release} visitor={visitor} />
      )}
    </div>
  );
}

export function GitHubReleasesLink({
  owner,
  repo,
}: {
  owner: string;
  repo: string;
}) {
  return (
    <a
      href={`https://github.com/${owner}/${repo}/releases`}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-ink underline underline-offset-4"
    >
      Beklemeden GitHub&apos;dan indir
    </a>
  );
}

export function Downloads({
  owner,
  repo,
  onSettled,
}: {
  owner: string;
  repo: string;
  onSettled: () => void;
}) {
  const load = useCallback(() => getReleases(owner, repo), [owner, repo]);
  const [state, retry] = useLoad(load);
  const [visitor, setVisitor] = useState<Platform | null>(null);
  const settled = state.status !== "loading";

  useEffect(() => {
    if (settled) onSettled();
  }, [settled, onSettled]);

  useEffect(() => {
    setVisitor(
      detectVisitorPlatform(navigator.userAgent, navigator.maxTouchPoints),
    );
  }, []);

  return (
    <section
      aria-labelledby="downloads-title"
      aria-busy={state.status === "loading"}
      className="mt-8"
    >
      <h2 id="downloads-title" className="mb-4 text-xl font-semibold text-ink">
        İndir
      </h2>

      {state.status === "loading" ? (
        <Skeleton className="h-56 w-full rounded-container" />
      ) : state.status === "error" ? (
        <ErrorNotice message={state.message} onRetry={retry}>
          <GitHubReleasesLink owner={owner} repo={repo} />
        </ErrorNotice>
      ) : !state.data.latest ? (
        <EmptyState
          icon={<PackageOpen aria-hidden="true" className="h-8 w-8" />}
          title="Hazır indirme yok"
          description="Bu proje GitHub'da indirilebilir bir sürüm yayınlamamış. Aşağıdaki açıklamada başka bir indirme adresi olabilir."
        />
      ) : (
        <>
          <LatestRelease release={state.data.latest} visitor={visitor} />

          {state.data.older.length > 0 ? (
            <div className="mt-8">
              <h3 className="text-base font-semibold text-ink">Diğer sürümler</h3>
              <ul className="mt-2 divide-y divide-line border-y border-line">
                {state.data.older.map((release) => (
                  <li key={release.id}>
                    <details className="py-1">
                      <summary className={summaryClasses}>
                        <span className="break-words">
                          {release.name?.trim() || release.tag_name}
                        </span>
                        <span className="font-normal text-muted">
                          {" "}
                          · {releaseDate(release)}
                          {release.prerelease ? " · Deneme sürümü" : ""}
                        </span>
                      </summary>
                      <div className="pb-3">
                        <ReleaseFiles release={release} visitor={visitor} />
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
