import { computed, shallowRef, toValue, type ComputedRef, type MaybeRefOrGetter } from "vue";

/**
 * `toValue` calls a zero-arg function. Call sites pass either the listener
 * itself or `() => (next) => emit(...)` so a listener is never invoked just
 * to read it.
 */
function listener<U>(onChange: MaybeRefOrGetter<((value: U) => void) | undefined> | undefined): ((value: U) => void) | undefined {
  if (typeof onChange !== "function") return undefined;
  if (onChange.length === 0) {
    const inner = (onChange as () => ((value: U) => void) | undefined)();
    if (typeof inner === "function") return inner;
  }
  return onChange as (value: U) => void;
}

export function useControllable<T, U extends T = T>(
  value: MaybeRefOrGetter<T | undefined>,
  defaultValue: T,
  onChange?: MaybeRefOrGetter<((value: U) => void) | undefined>,
): [ComputedRef<T>, (next: U) => void] {
  const uncontrolled = shallowRef(defaultValue) as { value: T };
  const current = computed(() => {
    const controlled = toValue(value);
    return controlled !== undefined ? controlled : uncontrolled.value;
  });
  const set = (next: U) => {
    if (toValue(value) === undefined) uncontrolled.value = next;
    listener(onChange)?.(next);
  };
  return [current, set];
}
