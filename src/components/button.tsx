import { defineComponent, onBeforeUnmount, onBeforeUpdate, onMounted, onUpdated, ref, watch, type PropType, type VNodeChild } from "vue";

import { mergeClass, mergeStyle, restAttrs } from "../internal/attrs";
import { slotOrProp } from "../internal/nodes";
import { usePress } from "../internal/press";
import { useRefraction } from "../internal/refraction";
import { createSpring, type Spring } from "../internal/spring";
import { Spinner } from "./spinner";

export interface ButtonProps {
  variant?: "glass" | "filled";
  destructive?: boolean;
  tint?: string;
  loading?: boolean;
  size?: "sm" | "md" | "lg";
  type?: "button" | "submit" | "reset";
}

/** How wide it's laid out, to the fraction of a pixel, whatever a press has scaled it to. */
const widthOf = (el: HTMLElement): number => parseFloat(getComputedStyle(el).width) || el.offsetWidth;

export const Button = defineComponent({
  name: "Button",
  inheritAttrs: false,
  props: {
    icon: { type: [Object, String, Number] as PropType<VNodeChild> },
    variant: { type: String as PropType<"glass" | "filled">, default: "glass" },
    destructive: Boolean,
    tint: String,
    loading: Boolean,
    size: String as PropType<"sm" | "md" | "lg">,
    type: { type: String as PropType<"button" | "submit" | "reset">, default: "button" },
  },
  setup(props, { attrs, slots }) {
    const root = ref<HTMLButtonElement | null>(null);
    usePress(root);
    useRefraction(root);

    const spin = ref<"in" | "out" | null>(props.loading ? "in" : null);
    const slides = () => slotOrProp(slots.icon, props.icon) == null && !!slots.default;

    watch(
      () => props.loading,
      (loading) => {
        if (loading && spin.value !== "in") spin.value = "in";
        else if (!loading && spin.value === "in") spin.value = slides() ? "out" : null;
      },
      { flush: "sync" },
    );

    const springs = ref<{ spin: Spring; width: Spring; spun: number; goal: number } | null>(null);
    const rest = { current: "" };
    const natural = { current: null as number | null };
    let seen = false;

    onMounted(() => {
      const el = root.value!;
      const settle = () => {
        el.removeAttribute("data-morphing");
        el.style.width = rest.current;
      };
      const held = {
        spun: 1,
        goal: 0,
        spin: createSpring(1, 600, 46, (value) => {
          if (value === held.spun) {
            el.style.removeProperty("--lg-spin");
            if (!value && spin.value === "out") spin.value = null;
          } else el.style.setProperty("--lg-spin", String(Math.min(1, Math.max(0, value))));
        }),
        width: createSpring(0, 600, 46, (value) => {
          if (value === held.goal) settle();
          else el.style.width = `${value}px`;
        }),
      };
      springs.value = held;
      seen = true;
    });

    onBeforeUnmount(() => {
      const el = root.value;
      const held = springs.value;
      if (!el || !held) return;
      held.spin.stop();
      held.width.stop();
      el.style.removeProperty("--lg-spin");
      if (el.hasAttribute("data-morphing")) {
        el.removeAttribute("data-morphing");
        el.style.width = rest.current;
      }
      springs.value = null;
    });

    let entered: "in" | "out" | null = spin.value;
    watch(
      spin,
      (next) => {
        const held = springs.value;
        const before = entered;
        entered = next;
        if (!held || before === next || !next) return;
        held.spun = next === "in" ? 1 : 0;
        if (before === null) held.spin.set(0, true);
        held.spin.set(held.spun);
      },
      { flush: "post" },
    );

    onBeforeUpdate(() => {
      const el = root.value;
      if (!seen || !el || el.hasAttribute("data-morphing")) return;
      natural.current = widthOf(el);
    });

    onUpdated(() => {
      const el = root.value;
      const held = springs.value;
      const before = natural.current;
      natural.current = null;
      if (!held || !seen || (before === null && !el?.hasAttribute("data-morphing")) || !el) return;

      const moving = el.hasAttribute("data-morphing");
      const from = moving ? widthOf(el) : before!;
      if (moving) el.style.width = rest.current;
      else rest.current = el.style.width;
      const spun = el.style.getPropertyValue("--lg-spin");
      if (spin.value) el.style.setProperty("--lg-spin", spin.value === "out" ? "0" : "1");
      const to = widthOf(el);
      if (spun) el.style.setProperty("--lg-spin", spun);
      else el.style.removeProperty("--lg-spin");

      if (!to || !from || from === to) {
        if (moving) {
          held.goal = to;
          held.width.set(to, true);
        }
        return;
      }
      el.setAttribute("data-morphing", "");
      el.style.width = `${from}px`;
      held.goal = to;
      if (!moving) held.width.set(from, true);
      held.width.set(to);
    });

    return () => {
      const userIcon = slotOrProp(slots.icon, props.icon);
      const showing = spin.value ? (
        <Spinner size="sm" aria-hidden="true" class="lg-button-spinner" data-slide={slides() ? "" : undefined} />
      ) : (
        userIcon
      );
      const hasIcon = showing != null && showing !== false;
      const onClick = attrs.onClick as ((event: MouseEvent) => void) | undefined;
      return (
        <button
          {...restAttrs(attrs, ["onClick"])}
          ref={root}
          type={props.type}
          class={mergeClass(attrs, "lg-glass lg-button")}
          data-icon={hasIcon ? (slots.default ? "" : "only") : undefined}
          data-variant={props.variant === "glass" ? undefined : props.variant}
          data-destructive={props.destructive ? "" : undefined}
          data-tint={props.tint ? "" : undefined}
          data-size={props.size}
          data-loading={props.loading ? "" : undefined}
          aria-busy={props.loading || undefined}
          aria-disabled={props.loading || undefined}
          style={mergeStyle(attrs, props.tint ? { "--lg-tint": props.tint } : undefined)}
          onClick={(event: MouseEvent) => {
            if (props.loading) {
              event.preventDefault();
              return;
            }
            onClick?.(event);
          }}
        >
          {hasIcon ? showing : null}
          {slots.default?.()}
        </button>
      );
    };
  },
});
