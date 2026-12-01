import { defineComponent, onMounted, onScopeDispose, ref, type PropType, type VNodeChild } from "vue";

import { mergeClass, mergeStyle, restAttrs } from "../internal/attrs";
import { useControllable } from "../internal/controllable";
import { slotOrProp } from "../internal/nodes";
import { useRefraction } from "../internal/refraction";

export const Input = defineComponent({
  name: "Input",
  inheritAttrs: false,
  props: {
    value: { type: String as PropType<string | undefined>, default: undefined },
    defaultValue: { type: String, default: "" },
    icon: { type: [Object, String, Number] as PropType<VNodeChild> },
    trailing: { type: [Object, String, Number, Boolean] as PropType<VNodeChild> },
    clearable: { type: Boolean as PropType<boolean | undefined>, default: undefined },
    size: String as PropType<"sm" | "md" | "lg">,
    type: String,
    placeholder: String,
    disabled: Boolean,
  },
  emits: ["valueChange", "update:value"],
  setup(props, { attrs, slots, emit }) {
    const rootRef = ref<HTMLDivElement | null>(null);
    const inputRef = ref<HTMLInputElement | null>(null);
    const [value, setValue] = useControllable(
      () => props.value,
      props.defaultValue,
      (next: string) => {
        emit("update:value", next);
        emit("valueChange", next);
      },
    );
    const pressed = ref(false);
    useRefraction(rootRef);
    onMounted(() => {
      const node = rootRef.value;
      if (!node) return;
      const down = () => {
        pressed.value = true;
      };
      node.addEventListener("pointerdown", down, true);
      stop = () => node.removeEventListener("pointerdown", down, true);
    });
    let stop: (() => void) | undefined;
    onScopeDispose(() => stop?.());

    return () => {
      const icon = slotOrProp(slots.icon, props.icon);
      const trailing = slotOrProp(slots.trailing, props.trailing);
      const type = props.type ?? (attrs.type as string | undefined);
      const clear = (props.clearable ?? type === "search") && value.value && !props.disabled && attrs.disabled !== true;
      return (
        <div
          ref={rootRef}
          class={mergeClass(attrs, "lg-glass lg-input")}
          style={mergeStyle(attrs)}
          data-size={props.size}
          onFocus={(event: FocusEvent) => {
            if (event.target === inputRef.value) rootRef.value?.toggleAttribute("data-focus-ring", !pressed.value);
            pressed.value = false;
          }}
          onBlur={(event: FocusEvent) => {
            if (event.target === inputRef.value) rootRef.value?.removeAttribute("data-focus-ring");
            pressed.value = false;
          }}
          onMousedown={(event: MouseEvent) => {
            const at = event.target as Element;
            if (at === inputRef.value || at.closest("button")) return;
            event.preventDefault();
            inputRef.value?.focus();
          }}
        >
          {icon == null ? null : <span class="lg-input-icon">{icon}</span>}
          <input
            {...restAttrs(attrs, ["type"])}
            ref={inputRef}
            type={type}
            placeholder={props.placeholder}
            value={value.value}
            disabled={props.disabled || attrs.disabled === true || undefined}
            onInput={(event: Event) => {
              const input = event.target as HTMLInputElement;
              setValue(input.value);
              if (props.value !== undefined) input.value = props.value;
            }}
          />
          {trailing == null || trailing === false ? null : <span class="lg-input-trailing">{trailing}</span>}
          {clear ? (
            <button
              type="button"
              class="lg-input-clear"
              aria-label="Clear"
              onPointerdown={(event: PointerEvent) => event.preventDefault()}
              onClick={() => {
                setValue("");
                inputRef.value?.focus();
              }}
            >
              <svg viewBox="0 0 16 16" fill="currentColor" fill-rule="evenodd" aria-hidden="true">
                <path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1ZM8.00 8.99 9.80 10.79 10.79 9.80 8.99 8.00 10.79 6.20 9.80 5.21 8.00 7.01 6.20 5.21 5.21 6.20 7.01 8.00 5.21 9.80 6.20 10.79Z" />
              </svg>
            </button>
          ) : null}
        </div>
      );
    };
  },
});
