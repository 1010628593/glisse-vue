import { defineComponent, onMounted, onScopeDispose, ref, type PropType } from "vue";

import { mergeClass, restAttrs } from "../internal/attrs";
import { useControllable } from "../internal/controllable";
import { usePress } from "../internal/press";
import { useRefraction } from "../internal/refraction";

export const Stepper = defineComponent({
  name: "Stepper",
  inheritAttrs: false,
  props: {
    value: { type: Number as PropType<number | undefined>, default: undefined },
    defaultValue: { type: Number, default: 0 },
    min: { type: Number, default: -Infinity },
    max: { type: Number, default: Infinity },
    step: { type: Number, default: 1 },
    name: String,
    disabled: Boolean,
    size: String as PropType<"sm" | "md" | "lg">,
  },
  emits: ["valueChange", "update:value"],
  setup(props, { attrs, emit }) {
    const root = ref<HTMLDivElement | null>(null);
    usePress(root);
    useRefraction(root);
    const [value, setValue] = useControllable(
      () => props.value,
      props.defaultValue,
      (next: number) => {
        emit("update:value", next);
        emit("valueChange", next);
      },
    );

    onMounted(() => {
      const form = root.value?.closest("form");
      if (!form || props.name == null) return;
      const reset = () => {
        if (value.value !== props.defaultValue) setValue(props.defaultValue);
      };
      form.addEventListener("reset", reset);
      stopReset = () => form.removeEventListener("reset", reset);
    });
    let stopReset: (() => void) | undefined;
    onScopeDispose(() => stopReset?.());

    const places = () => (String(props.step).split(".")[1] ?? "").length;
    const by = (direction: 1 | -1) => {
      const next = Math.min(props.max, Math.max(props.min, Number((value.value + direction * props.step).toFixed(places()))));
      if (next !== value.value) setValue(next);
    };

    const held = ref(0);
    const release = () => {
      clearTimeout(held.value);
      clearInterval(held.value);
    };
    onScopeDispose(release);
    const hold = (direction: 1 | -1) => {
      release();
      held.value = window.setTimeout(() => {
        held.value = window.setInterval(() => by(direction), 100);
      }, 450);
    };

    const button = (direction: 1 | -1, label: string, path: string) => {
      const spent = direction < 0 ? value.value <= props.min : value.value >= props.max;
      return (
        <button
          type="button"
          aria-label={label}
          aria-disabled={spent || undefined}
          disabled={props.disabled}
          onClick={(event: MouseEvent) => event.detail === 0 && by(direction)}
          onPointerdown={(event: PointerEvent) => {
            if (event.button !== 0 || spent) return;
            by(direction);
            hold(direction);
          }}
          onPointerup={release}
          onPointerleave={release}
          onPointercancel={release}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d={path} />
          </svg>
        </button>
      );
    };

    return () => (
      <div
        {...restAttrs(attrs)}
        ref={root}
        role="group"
        class={mergeClass(attrs, "lg-glass lg-stepper")}
        data-disabled={props.disabled ? "" : undefined}
        data-size={props.size}
      >
        {button(-1, "Decrease", "M3.5 8h9")}
        {button(1, "Increase", "M3.5 8h9M8 3.5v9")}
        <output class="lg-stepper-value" aria-live="polite">
          {value.value}
        </output>
        {props.name != null && <input type="hidden" name={props.name} value={value.value} disabled={props.disabled} />}
      </div>
    );
  },
});