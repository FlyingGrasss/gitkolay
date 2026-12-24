import type { Metadata } from "next";
import { Suspense } from "react";
import { HomePage, HomeView } from "@/components/HomePage";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Page() {
  return (
    <Suspense fallback={<HomeView query="" />}>
      <HomePage />
    </Suspense>
  );
}
