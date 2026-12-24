import type { Metadata } from "next";
import { Suspense } from "react";
import { RepoPage, RepoPageSkeleton } from "@/components/RepoPage";

// Every project shares this one static page, so search engines would only see
// an empty shell. The tab title is set in the browser once the project loads.
export const metadata: Metadata = {
  title: "Proje",
  robots: { index: false, follow: true },
};

export default function Page() {
  return (
    <Suspense fallback={<RepoPageSkeleton />}>
      <RepoPage />
    </Suspense>
  );
}
