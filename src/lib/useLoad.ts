import { useCallback, useEffect, useState } from "react";
import { GitHubApiError, getErrorMessage } from "@/lib/github";

export type LoadState<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "error"; message: string; notFound: boolean };

/** Runs a memoized loader and ignores answers that arrive after it changed. */
export function useLoad<T>(load: () => Promise<T>): [LoadState<T>, () => void] {
  const [state, setState] = useState<LoadState<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setState({ status: "loading" });

    load().then(
      (data) => {
        if (current) setState({ status: "ready", data });
      },
      (error: unknown) => {
        if (!current) return;
        setState({
          status: "error",
          message: getErrorMessage(error),
          notFound: error instanceof GitHubApiError && error.status === 404,
        });
      },
    );

    return () => {
      current = false;
    };
  }, [load, attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  return [state, retry];
}
