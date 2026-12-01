import { computed, onMounted, onScopeDispose, ref, toValue, watch, type ComputedRef, type MaybeRefOrGetter, type Ref } from "vue";

import { quiet, unseen } from "./lens";
import { rehearsing } from "./refraction";

// The page behind doesn't scroll while a sheet or dialog is open, however
// many are.
let locks = 0;
let unlock = (): void => {};
/** Stops the page scrolling until the function it returns is called. */
export function lock(): () => void {
  if (!locks++) {
    const root = document.documentElement;
    const body = document.body;
    const { overflow, paddingRight } = root.style;
    const gutter = window.innerWidth - root.clientWidth;
    const [left, top] = [window.scrollX, window.scrollY];
    root.style.overflow = "hidden";
    if (gutter > 0) root.style.paddingRight = `${parseFloat(getComputedStyle(root).paddingRight) + gutter}px`;
    // On a page whose body scrolls, a browser hands that scrolling up to the
    // window, and takes it back once the root has an overflow of its own:
    // the page would jump to its top. The body is put where the window was,
    // and the window back there after.
    const jumped = window.scrollX !== left || window.scrollY !== top;
    if (jumped) {
      body.scrollLeft = left;
      body.scrollTop = top;
    }
    unlock = () => {
      root.style.overflow = overflow;
      root.style.paddingRight = paddingRight;
      if (jumped) window.scrollTo({ left, top, behavior: "instant" });
    };
  }
  return () => {
    if (!--locks) unlock();
  };
}

/**
 * A sheet's or dialog's first opening is drawn ahead, as a first lift is (see
 * segments.tsx): while the page is idle its glass comes into view once, empty
 * and where it can't be seen or reached, so a browser has what it takes to
 * draw it before it's asked for. Returns whether that's under way, and what
 * to call once it's drawn. `shown` is whether the real one is in the page.
 */
export function useAhead(
  dialog: Ref<HTMLDialogElement | null>,
  shown: MaybeRefOrGetter<boolean>,
  name: string,
): [ComputedRef<boolean>, () => void] {
  const ahead = ref(false);
  const done: { current: ((drew?: boolean) => void) | null } = { current: null };

  let stopRehearsing: (() => void) | undefined;
  onMounted(() => {
    stopRehearsing = rehearsing(
      (finish) => {
        const parent = dialog.value?.parentElement;
        if (quiet() || toValue(shown) || !parent || unseen(parent)) return finish();
        done.current = finish;
        ahead.value = true;
      },
      () => {
        done.current = null;
        ahead.value = false;
      },
      () => `${name}|${dialog.value?.className ?? ""}|${dialog.value?.closest<HTMLElement>("[data-theme]")?.dataset.theme ?? ""}`,
      dialog.value?.parentElement,
    );
  });
  onScopeDispose(() => stopRehearsing?.());

  // Opened while it's being drawn ahead, the real one takes its place.
  watch(
    () => toValue(shown),
    (open) => {
      if (!open || !done.current) return;
      done.current();
      done.current = null;
      ahead.value = false;
    },
  );

  const drawn = () => {
    ahead.value = false;
    done.current?.(true);
    done.current = null;
  };

  return [computed(() => ahead.value && !toValue(shown)), drawn];
}

/** How many frames a first opening takes when it's drawn ahead. */
export const AHEAD = 20;

/** Shows a closed dialog where it can't be seen or reached, until the function it returns is called. */
export function hide(root: HTMLDialogElement): () => void {
  root.dataset.ahead = "";
  root.inert = true;
  root.setAttribute("aria-hidden", "true");
  return () => {
    delete root.dataset.ahead;
    root.inert = false;
    root.removeAttribute("aria-hidden");
  };
}
