import { defineComponent, type PropType } from "vue";

import { mergeClass, restAttrs } from "../internal/attrs";

export interface SpinnerProps {
  /** How wide it is: 16, 20 or 32 px. */
  size?: "sm" | "md" | "lg";
}

const SPOKES = [0, 1, 2, 3, 4, 5, 6, 7];

/** Spokes that light in turn while something of unknown length goes on. */
export const Spinner = defineComponent({
  name: "Spinner",
  inheritAttrs: false,
  props: {
    size: String as PropType<SpinnerProps["size"]>,
  },
  setup(props, { attrs }) {
    return () => (
      <span
        {...restAttrs(attrs)}
        role="progressbar"
        aria-label={attrs["aria-labelledby"] ? undefined : ((attrs["aria-label"] as string | undefined) ?? "Loading")}
        class={mergeClass(attrs, "lg-spinner")}
        data-size={props.size}
      >
        {SPOKES.map((spoke) => (
          <span key={spoke} aria-hidden="true" />
        ))}
      </span>
    );
  },
});
