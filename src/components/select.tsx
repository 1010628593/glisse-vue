import { defineComponent, onMounted, onScopeDispose, ref, type PropType } from "vue";

import { mergeClass, mergeStyle, restAttrs } from "../internal/attrs";
import { useControllable } from "../internal/controllable";
import { useRefraction } from "../internal/refraction";

export interface SelectItem {
  value: string;
  label: string;
  disabled?: boolean;
}

export const Select = defineComponent({
  name: "Select",
  inheritAttrs: false,
  props: {
    items: { type: Array as PropType<SelectItem[]>, required: true },
    value: { type: String as PropType<string | undefined>, default: undefined },
    defaultValue: String,
    size: String as PropType<"sm" | "md" | "lg">,
    disabled: Boolean,
    name: String,
  },
  emits: ["valueChange", "update:value"],
  setup(props, { attrs, emit }) {
    const rootRef = ref<HTMLSpanElement | null>(null);
    const selectRef = ref<HTMLSelectElement | null>(null);
    useRefraction(rootRef);
    const initial = props.defaultValue ?? props.items[0]?.value ?? "";
    const [value, setValue] = useControllable(
      () => props.value,
      initial,
      (next: string) => {
        emit("update:value", next);
        emit("valueChange", next);
      },
    );

    onMounted(() => {
      const select = selectRef.value;
      const form = select?.form;
      if (!select || !form) return;
      const reset = () => {
        setTimeout(() => {
          if (value.value !== initial) setValue(initial);
          select.value = initial;
        });
      };
      form.addEventListener("reset", reset);
      stopReset = () => form.removeEventListener("reset", reset);
    });
    let stopReset: (() => void) | undefined;
    onScopeDispose(() => stopReset?.());

    return () => (
      <span
        ref={rootRef}
        class={mergeClass(attrs, "lg-glass lg-select")}
        style={mergeStyle(attrs)}
        data-disabled={props.disabled || attrs.disabled ? "" : undefined}
        data-size={props.size}
      >
        <select
          {...restAttrs(attrs)}
          ref={selectRef}
          value={value.value}
          disabled={props.disabled || undefined}
          name={props.name}
          onChange={(event: Event) => {
            const select = event.target as HTMLSelectElement;
            setValue(select.value);
            if (props.value !== undefined) select.value = props.value;
          }}
        >
          {props.items.map((item) => (
            <option key={item.value} value={item.value} disabled={item.disabled}>
              {item.label}
            </option>
          ))}
        </select>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="m5 6.5 3-3 3 3M5 9.5l3 3 3-3" />
        </svg>
      </span>
    );
  },
});
