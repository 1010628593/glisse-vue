import { defineComponent, type PropType } from "vue";

import { mergeClass, mergeStyle, restAttrs } from "../internal/attrs";

/** A bar that fills as something gets done, as a macOS progress bar. */
export const Progress = defineComponent({
  name: "Progress",
  inheritAttrs: false,
  props: {
    /** How far along it is, from 0 to `max`. Left out, it isn't known, and the bar keeps moving. */
    value: Number as PropType<number>,
    max: { type: Number, default: 1 },
  },
  setup(props, { attrs }) {
    return () => {
      const done = props.value == null ? undefined : Math.min(1, Math.max(0, props.max > 0 ? props.value / props.max : 0));
      return (
        <div
          {...restAttrs(attrs)}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={props.max}
          aria-valuenow={props.value == null ? undefined : Math.min(props.max, Math.max(0, props.value))}
          class={mergeClass(attrs, "lg-progress")}
          data-indeterminate={done === undefined ? "" : undefined}
          style={done === undefined ? mergeStyle(attrs) : mergeStyle(attrs, { "--lg-progress": done })}
        >
          <span class="lg-progress-fill" />
        </div>
      );
    };
  },
});
