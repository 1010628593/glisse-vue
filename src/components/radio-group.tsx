import { defineComponent, useId, type PropType, type VNodeChild } from "vue";

import { mergeClass, restAttrs } from "../internal/attrs";
import { useControllable } from "../internal/controllable";

export interface RadioGroupItem {
  value: string;
  label: VNodeChild;
  disabled?: boolean;
}

export const RadioGroup = defineComponent({
  name: "RadioGroup",
  inheritAttrs: false,
  props: {
    items: { type: Array as PropType<RadioGroupItem[]>, required: true },
    value: { type: String as PropType<string | null>, default: undefined },
    defaultValue: { type: String as PropType<string | null>, default: null },
    name: String,
    disabled: Boolean,
    orientation: { type: String as PropType<"vertical" | "horizontal">, default: "vertical" },
  },
  emits: ["valueChange", "update:value"],
  setup(props, { attrs, emit }) {
    const own = useId();
    const [value, setValue] = useControllable<string | null, string>(
      () => props.value,
      props.defaultValue,
      (next) => {
        emit("update:value", next);
        emit("valueChange", next);
      },
    );
    return () => (
      <div
        {...restAttrs(attrs)}
        role="radiogroup"
        aria-orientation={props.orientation}
        class={mergeClass(attrs, "lg-radio-group")}
        data-orientation={props.orientation}
      >
        {props.items.map((item) => (
          <label key={item.value} class="lg-radio" data-disabled={props.disabled || item.disabled ? "" : undefined}>
            <input
              type="radio"
              name={props.name ?? own}
              value={item.value}
              checked={item.value === value.value}
              disabled={props.disabled || item.disabled}
              onChange={(event: Event) => {
                setValue(item.value);
                if (props.value !== undefined) (event.target as HTMLInputElement).checked = item.value === props.value;
              }}
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>
    );
  },
});
