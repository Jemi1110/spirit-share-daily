/**
 * The look of every text field: filled, soft and roomy. Focus darkens the edge and
 * lights it with the highlighter, so it's clear where you're writing.
 */
export const fieldClass = [
  "w-full rounded-2xl border border-foreground/10 bg-muted/70 px-4 text-base text-foreground",
  "placeholder:text-muted-foreground transition-[background-color,border-color,box-shadow] duration-150",
  "hover:border-foreground/25 hover:bg-muted",
  "focus-visible:border-foreground focus-visible:bg-card focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/45",
  "disabled:cursor-not-allowed disabled:opacity-50",
  "aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/20",
].join(" ");
