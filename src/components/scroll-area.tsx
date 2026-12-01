import { defineComponent, ref, type PropType } from "vue";

import { mergeClass, mergeStyle, restAttrs } from "../internal/attrs";
import { ScrollEdges } from "../internal/scroll";

export const ScrollArea = defineComponent({
  name: "ScrollArea",
  inheritAttrs: false,
  props: {
    /** How deep the bar over its top is, in px or as a CSS length. */
    bar: [Number, String] as PropType<number | string>,
    /** How deep what lies over its bottom is. */
    foot: [Number, String] as PropType<number | string>,
  },
  setup(props, { attrs, slots }) {
    const view = ref<HTMLDivElement | null>(null);
    const length = (value: number | string) => (typeof value === "number" ? `${value}px` : value);
    return () => {
      const depth: Record<string, string> = {};
      if (props.bar != null) depth["--lg-edge-top-size"] = length(props.bar);
      if (props.foot != null) depth["--lg-edge-bottom-size"] = length(props.foot);
      return (
        <div
          class={mergeClass(attrs, "lg-scroll lg-scroll-area")}
          data-bar={props.bar == null ? undefined : ""}
          data-foot={props.foot == null ? undefined : ""}
          style={mergeStyle(attrs, depth)}
        >
          <div {...restAttrs(attrs)} ref={view} class="lg-scroll-view">
            {slots.default?.()}
          </div>
          <ScrollEdges view={view} bar={props.bar != null} foot={props.foot != null} />
        </div>
      );
    };
  },
});
