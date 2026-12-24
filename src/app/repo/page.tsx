import { Suspense } from "react";
import { RepoPage, RepoPageSkeleton } from "@/components/RepoPage";

export default function Page() {
  return (
    <Suspense fallback={<RepoPageSkeleton />}>
      <RepoPage />
    </Suspense>
  );
}
