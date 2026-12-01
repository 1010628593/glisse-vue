import { cx } from "./cx";

/** Fallthrough attributes with `class` and `style` taken out so they can be merged. */
export function restAttrs(attrs: Record<string, unknown>, extra: string[] = []): Record<string, unknown> {
  const skip = new Set(["class", "style", ...extra]);
  const rest: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(attrs)) {
    if (!skip.has(key)) rest[key] = value;
  }
  return rest;
}

export function mergeClass(attrs: Record<string, unknown>, ...names: (string | false | null | undefined)[]): string {
  const own = attrs.class;
  const fromAttrs = typeof own === "string" ? own : Array.isArray(own) ? own.filter(Boolean).join(" ") : "";
  return cx(fromAttrs, ...names);
}

export function mergeStyle(
  attrs: Record<string, unknown>,
  extra?: Record<string, string | number | undefined>,
): Record<string, string | number> | string | undefined {
  const own = attrs.style;
  const base: Record<string, string | number> =
    own && typeof own === "object" && !Array.isArray(own) ? { ...(own as Record<string, string | number>) } : {};
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (value !== undefined) base[key] = value;
    }
  }
  if (typeof own === "string" && !extra) return own;
  return Object.keys(base).length ? base : typeof own === "string" ? own : undefined;
}
