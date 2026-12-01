import { defineComponent, ref, type PropType } from "vue";

import { mergeClass, mergeStyle, restAttrs } from "../internal/attrs";
import { usePress } from "../internal/press";
import { useRefraction } from "../internal/refraction";

export const Glass = defineComponent({
  name: "Glass",
  inheritAttrs: false,
  props: {
    /** `regular` frosts; `clear` lets what's behind through. Left out, the glass every control is made of. */
    variant: String as PropType<"regular" | "clear">,
    /** Lights up, grows, and flexes after a drag. */
    interactive: Boolean,
    /** A colour that tints the glass. */
    tint: String,
  },
  setup(props, { attrs, slots }) {
    const el = ref<HTMLDivElement | null>(null);
    usePress(el, () => props.interactive);
    useRefraction(el);
    return () => (
      <div
        ref={el}
        {...restAttrs(attrs)}
        class={mergeClass(attrs, "lg-glass")}
        data-variant={props.variant}
        data-interactive={props.interactive ? "" : undefined}
        data-tint={props.tint ? "" : undefined}
        style={mergeStyle(attrs, props.tint ? { "--lg-tint": props.tint } : undefined)}
      >
        {slots.default?.()}
      </div>
    );
  },
});
