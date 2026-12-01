import { defineComponent, type PropType, type VNodeChild } from "vue";

import { Segments, type SegmentItem } from "../internal/segments";

export interface SegmentedControlItem {
  value: string;
  label: VNodeChild;
}

export const SegmentedControl = defineComponent({
  name: "SegmentedControl",
  inheritAttrs: false,
  props: {
    items: { type: Array as PropType<SegmentedControlItem[]>, required: true },
    value: { type: String as PropType<string | null>, default: undefined },
    defaultValue: { type: String as PropType<string | null>, default: null },
    size: String as PropType<"sm" | "md" | "lg">,
  },
  emits: ["valueChange", "update:value"],
  setup(props, { attrs, emit }) {
    return () => (
      <Segments
        {...attrs}
        kind="segmented"
        items={props.items as SegmentItem[]}
        value={props.value}
        defaultValue={props.defaultValue}
        data-size={props.size}
        onValueChange={(value: string) => {
          emit("update:value", value);
          emit("valueChange", value);
        }}
      />
    );
  },
});
