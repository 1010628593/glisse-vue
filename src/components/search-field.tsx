import { defineComponent, type PropType, type VNodeChild } from "vue";

import { Input } from "./input";

const magnifier = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width={1.2} stroke-linecap="round" aria-hidden="true">
    <circle cx="7" cy="7.25" r="4.6" />
    <path d="m10.4 10.65 3.1 3.1" />
  </svg>
);

/** An input for searching: a magnifier, a Search placeholder, and a clear button once it has text. */
export const SearchField = defineComponent({
  name: "SearchField",
  inheritAttrs: false,
  props: {
    value: { type: String as PropType<string | undefined>, default: undefined },
    defaultValue: { type: String, default: "" },
    icon: { type: [Object, String, Number] as PropType<VNodeChild>, default: undefined },
    trailing: { type: [Object, String, Number, Boolean] as PropType<VNodeChild> },
    clearable: { type: Boolean as PropType<boolean | undefined>, default: undefined },
    size: String as PropType<"sm" | "md" | "lg">,
    placeholder: { type: String, default: undefined },
    disabled: Boolean,
  },
  emits: ["valueChange", "update:value"],
  setup(props, { attrs, slots, emit }) {
    return () => (
      <Input
        {...attrs}
        value={props.value}
        defaultValue={props.defaultValue}
        icon={props.icon === undefined && !slots.icon ? magnifier() : props.icon}
        trailing={props.trailing}
        clearable={props.clearable}
        size={props.size}
        disabled={props.disabled}
        type="search"
        placeholder={(props.placeholder as string | undefined) ?? (attrs.placeholder as string | undefined) ?? "Search"}
        onValueChange={(value: string) => {
          emit("update:value", value);
          emit("valueChange", value);
        }}
        v-slots={{ icon: slots.icon, trailing: slots.trailing }}
      />
    );
  },
});
