import { Suspense } from "react";
import { HomePage, HomeView } from "@/components/HomePage";

export default function Page() {
  return (
    <Suspense fallback={<HomeView query="" />}>
      <HomePage />
    </Suspense>
  );
}
