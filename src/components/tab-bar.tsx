import { defineComponent, type Component, type PropType, type VNodeChild } from "vue";

import { Segments, type SegmentItem } from "../internal/segments";

export interface TabBarItem {
  value: string;
  label: VNodeChild;
  icon?: VNodeChild;
  href?: string;
}

export const TabBar = defineComponent({
  name: "TabBar",
  inheritAttrs: false,
  props: {
    items: { type: Array as PropType<TabBarItem[]>, required: true },
    value: { type: String as PropType<string | null>, default: undefined },
    defaultValue: { type: String as PropType<string | null>, default: null },
    /** The component used for tabs with an `href`, such as a router link. */
    link: { type: [Object, String, Function] as PropType<Component | string> },
  },
  emits: ["valueChange", "update:value"],
  setup(props, { attrs, emit }) {
    return () => (
      <Segments
        {...attrs}
        kind="tab-bar"
        items={props.items as SegmentItem[]}
        value={props.value}
        defaultValue={props.defaultValue}
        link={props.link}
        onValueChange={(value: string) => {
          emit("update:value", value);
          emit("valueChange", value);
        }}
      />
    );
  },
});
