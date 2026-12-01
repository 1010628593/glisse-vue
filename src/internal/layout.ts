import { onMounted, onScopeDispose, watch, type WatchSource } from "vue";

/**
 * Runs after the DOM is updated, including the first mount, and again when
 * `deps` change. The same role as React's `useLayoutEffect` in the original.
 */
export function useLayout(effect: () => void | (() => void), deps: WatchSource<unknown>[]): void {
  let cleanup: (() => void) | undefined;
  const run = () => {
    cleanup?.();
    const next = effect();
    cleanup = typeof next === "function" ? next : undefined;
  };
  onMounted(run);
  const stop = watch(deps, run, { flush: "post" });
  onScopeDispose(() => {
    stop();
    cleanup?.();
  });
}
