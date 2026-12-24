import { cx } from "@/lib/cx";

export const inputClasses = (className?: string): string =>
  cx(
    "block w-full rounded-field border border-line bg-surface px-3 py-2.5 text-base text-ink placeholder:text-muted focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/25 disabled:cursor-not-allowed disabled:bg-subtle disabled:text-muted",
    className,
  );

export const labelClasses = "block text-sm font-medium text-ink";

export const helpClasses = "mt-1.5 text-sm text-muted";
