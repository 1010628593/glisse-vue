import {
  cloneVNode,
  defineComponent,
  isVNode,
  onMounted,
  onScopeDispose,
  onUpdated,
  ref,
  type PropType,
  type VNode,
  type VNodeChild,
  type VNodeRef,
} from "vue";

import { mergeClass, mergeStyle, restAttrs } from "../internal/attrs";
import { quiet, unseen } from "../internal/lens";
import { listen, plateOf, Rows, Surface, type MenuEntry, type MenuItem } from "../internal/menu-rows";
import { slotOrProp } from "../internal/nodes";
import { kindOf, rehearsing } from "../internal/refraction";
import { createSpring, type Spring } from "../internal/spring";
import { Button } from "./button";

export type { MenuEntry, MenuItem };

export interface MenuProps {
  items: MenuEntry[];
  /** Names the trigger and the menu for assistive technology. Passed as `aria-label`. */
  "aria-label": string;
  /** The trigger's icon. Defaults to an ellipsis. A slot named `icon` overrides this. */
  icon?: VNodeChild;
  /** The trigger edge the menu lines up with as it opens across it: its end is the right edge, and the left where text runs right to left. */
  align?: "start" | "end";
}

// Ahead of its first opening the card is there for a few frames, too faint to
// see and out of reach: see the effect that sets it.
type Phase = "closed" | "ahead" | "open" | "leaving";

const STEPS = 20;
const LIT = 16;
const clamp = (value: number) => Math.min(1, Math.max(0, value));

// Read off an iOS menu opening, frame by frame, against how far the card's
// spring has run, a twentieth at a time: how far the glass's top has fallen
// below the trigger's, of the furthest it falls; how far its outer edge has
// drawn in, likewise; and how many degrees it leans.
const FALL = [0, 0.02, 0.07, 0.13, 0.21, 0.3, 0.38, 0.47, 0.56, 0.65, 0.73, 0.82, 0.89, 0.95, 0.99, 1, 0.98, 0.92, 0.78, 0.5, 0];
const INSET = [0, 0.07, 0.24, 0.46, 0.69, 0.88, 1, 0.98, 0.89, 0.8, 0.72, 0.64, 0.57, 0.52, 0.42, 0.31, 0.21, 0.1, 0, 0, 0];
const TILT = [0, 0.4, 0.8, 4.5, 9.5, 11.1, 10.1, 8.4, 6.8, 4.9, 2.9, 1.9, 1.1, 0.2, 0, 0, 0, 0, 0, 0, 0];
const LEAN = Math.max(...TILT);
const curve = (points: number[], at: number) => {
  const index = Math.min(points.length - 2, Math.floor(at * (points.length - 1)));
  return points[index]! + (points[index + 1]! - points[index]!) * (at * (points.length - 1) - index);
};

// A vnode can be mounted once. The icon is drawn on the trigger and again in
// the glass that leaves it, so each place gets its own tree.
const cloneTree = (node: VNode): VNode => {
  const cloned = cloneVNode(node) as VNode & { dynamicChildren: VNode[] | null };
  cloned.el = null;
  cloned.anchor = null;
  cloned.component = null;
  cloned.dynamicChildren = null;
  if (Array.isArray(node.children)) {
    cloned.children = node.children.map((child) => (isVNode(child) ? cloneTree(child) : child));
  }
  return cloned;
};

const cloneChild = (node: VNodeChild): VNodeChild => {
  if (isVNode(node)) return cloneTree(node);
  if (Array.isArray(node)) return node.map((child) => (isVNode(child) ? cloneTree(child) : child));
  return node;
};

// Vue camelizes a declared `aria-label` prop, so the value lives on `ariaLabel`.
const readLabel = (props: object): string => {
  const bag = props as Record<string, unknown>;
  const value = bag["aria-label"] ?? bag.ariaLabel;
  return typeof value === "string" ? value : "";
};

const ellipsis = (): VNodeChild => (
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <circle cx="3" cy="8" r="1.4" />
    <circle cx="8" cy="8" r="1.4" />
    <circle cx="13" cy="8" r="1.4" />
  </svg>
);

export const Menu = defineComponent({
  name: "Menu",
  inheritAttrs: false,
  props: {
    items: { type: Array as PropType<MenuEntry[]>, required: true },
    "aria-label": { type: String, required: true },
    // Boolean is left out: Vue would cast an absent icon to `false` and replace the ellipsis.
    icon: { type: [String, Number, Object, Array] as PropType<VNodeChild> },
    align: { type: String as PropType<"start" | "end">, default: "end" },
  },
  setup(props, { attrs, slots }) {
    const phase = ref<Phase>("closed");
    const rootRef = ref<HTMLDivElement | null>(null);
    const triggerRef = ref<HTMLButtonElement | null>(null);
    const cardRef = ref<HTMLDivElement | null>(null);
    const surfaceRef = ref<HTMLSpanElement | null>(null);
    const glyphRef = ref<HTMLSpanElement | null>(null);
    const contentRef = ref<HTMLDivElement | null>(null);
    const plateRef = ref<HTMLSpanElement | null>(null);
    const morphRef: { current: Spring | null } = { current: null };
    const drawn: { current: ((drew?: boolean) => void) | null } = { current: null };
    const phaseNow: { current: Phase } = { current: "closed" };
    const seen = { phase: "closed" as Phase, mounted: false, ahead: false };
    let stopCard: (() => void) | undefined;
    let stopRehearsing: (() => void) | undefined;
    let alive = true;

    const setPhase = (next: Phase | ((now: Phase) => Phase)) => {
      if (!alive) return;
      const value = typeof next === "function" ? next(phase.value) : next;
      if (value !== phase.value) phase.value = value;
    };

    // Button's ref is the component instance. The spring measures the button.
    const bindTrigger: VNodeRef = (value) => {
      const el = value && typeof value === "object" && "$el" in value ? (value as { $el: unknown }).$el : null;
      triggerRef.value = el instanceof HTMLButtonElement ? el : null;
    };

    const attachCard = (): (() => void) => {
      const trigger = triggerRef.value!;
      const card = cardRef.value!;
      const surface = surfaceRef.value!;
      const glyph = glyphRef.value!;
      const content = contentRef.value!;
      const plate = plateRef.value!;
      const ahead = phase.value === "ahead";

      // As on iOS, the glass leaves the trigger as a drop. The trigger draws
      // in, falls away leaning back towards where it was, and fills out below
      // as a capsule that squares up into the card last; its icon goes with it
      // for a moment, and the items are laid out inside, clipped to it and
      // coming into focus. Closing runs it back.
      const from = { width: trigger.offsetWidth, height: trigger.offsetHeight };
      const to = { width: card.offsetWidth, height: card.offsetHeight };
      const radius = parseFloat(getComputedStyle(card).borderTopLeftRadius);
      // Held by the trigger's start or end as the text runs: its left edge or its right.
      const trailing = (card.dataset.align !== "start") !== (getComputedStyle(card).direction === "rtl");
      card.dataset.held = trailing ? "end" : "start";
      // With no room to fall it rises instead: the same motion turned over, from the trigger's foot.
      const up = !ahead && rises(trigger, to.height);
      card.dataset.side = up ? "top" : "bottom";
      const side = (trailing ? 1 : -1) * (up ? -1 : 1);
      const drop = Math.min(1.85 * from.height, 0.3 * Math.max(0, to.height - from.height));
      content.style.transformOrigin = "0 0";
      glyph.style.width = `${from.width}px`;
      glyph.style.height = `${from.height}px`;
      let leaving = false;
      const shape = createSpring(0, 600, 46, (value) => {
        const t = clamp(value);
        const settled = t === 1;
        // Drawn in to two thirds before it grows.
        const dip = t < 0.4 ? Math.sin((Math.PI * t) / 0.4) ** 2 : 0;
        const grown = clamp((t - 0.27) / 0.73) ** 1.45;
        const width = from.width * (1 - 0.32 * dip) + (to.width - from.width) * grown;
        const fall = drop * curve(FALL, t);
        // Taller than it's wide while it falls, as far as the card's foot allows.
        const tall = Math.min(width * (1 + 0.45 * clamp(t / 0.18) * clamp((0.9 - t) / 0.4)), to.height - fall);
        const height = Math.max(from.height * (1 - 0.2 * dip) + (to.height - from.height) * grown, tall);
        const left = trailing ? to.width - width - 0.41 * from.width * curve(INSET, t) : 0.41 * from.width * curve(INSET, t);
        const top = up ? to.height - fall - height : fall;
        const lean = side * curve(TILT, t);
        // A capsule, whose corners tighten to the card's only as it lands; and
        // while it leans, a drop: narrow at its head, towards the trigger.
        const round = Math.min(width, height) / 2;
        const corner = round + (radius - round) * clamp((t - 0.9) / 0.09) ** 2;
        const egg = curve(TILT, t) / LEAN;
        const head = corner + ((up ? 0.38 : 0.62) * height - corner) * egg;
        const foot = corner + ((up ? 0.62 : 0.38) * height - corner) * egg;
        const corners = (by: number) => `${corner / by}px / ${head / by}px ${head / by}px ${foot / by}px ${foot / by}px`;
        const x = left + width / 2;
        const y = top + height / 2;
        if (settled || t === 0) delete card.dataset.morphing;
        else card.dataset.morphing = "";
        surface.style.width = settled ? "" : `${width}px`;
        surface.style.height = settled ? "" : `${height}px`;
        surface.style.transform = settled ? "" : `translate(${left - (trailing ? to.width - width : 0)}px, ${top}px) rotate(${lean}deg)`;
        surface.style.borderRadius = settled ? "" : corners(1);
        // Its edge gives way to the card's rim as its corners come to the card's (see styles.css).
        surface.style.setProperty("--lg-landed", settled ? "" : String(clamp((t - 0.9) / 0.09) ** 2));
        surface.style.opacity = String(clamp(t / 0.08));
        trigger.style.opacity = t === 0 || ahead ? "" : String(1 - clamp(t / 0.08));
        // The trigger's icon goes with the glass as it draws in, and is lost in it.
        glyph.style.opacity = String(1 - clamp((t - 0.06) / 0.16));
        glyph.style.transform = `translate(${x - (trailing ? to.width - from.width / 2 : from.width / 2)}px, ${y - from.height / 2}px) rotate(${lean}deg) scale(${width / from.width})`;
        glyph.style.filter = t === 0 ? "" : `blur(${5 * clamp(t / 0.2)}px)`;
        // The items are larger than the glass they're in until it's most of the
        // card's width: laid out from its top, about its middle, and clipped to it.
        const scale = to.width ? Math.min(1, (1.3 * width) / to.width) : 1;
        const across = left + (width - to.width * scale) / 2;
        content.style.opacity = String(leaving ? clamp((t - 0.55) / 0.45) : clamp((t - 0.3) / 0.4));
        // Laid out from the edge the trigger is at.
        const start = up ? top + height - to.height * scale : top;
        const hidden = Math.max(0, to.height - height / scale);
        content.style.transform = settled
          ? ""
          : `translate(${x}px, ${y}px) rotate(${lean}deg) translate(${across - x}px, ${start - y}px) scale(${scale})`;
        content.style.filter = settled || t < 0.3 ? "" : `blur(${6 * (1 - grown)}px)`;
        content.style.clipPath = settled
          ? ""
          : `inset(${up ? hidden : 0}px ${to.width - (left + width - across) / scale}px ${up ? 0 : hidden}px ${(left - across) / scale}px round ${corners(scale)})`;
        if (leaving && value <= 0) setPhase("closed");
      });
      const morph: Spring = {
        ...shape,
        set(target, instant) {
          leaving = target === 0;
          // Back up more slowly than it came down, and through its start, so it's gone at once.
          if (leaving) shape.tune(121, 15.4);
          else shape.tune(600, 46);
          shape.set(target, instant);
        },
      };
      shape.paint();

      const highlight = plateOf(card, plate);

      if (ahead) {
        // A step further open each frame, however long the frame takes, so
        // every stage is drawn; then gone.
        card.inert = true;
        // Then its last stages again with a row lit, as the row under a mouse
        // that opened it is: a browser draws the blurred items another way
        // once the plate is behind them.
        const row = card.querySelector<HTMLButtonElement>(".lg-menu-item:not(:disabled)");
        let step = 0;
        let frame = requestAnimationFrame(function next() {
          if (step === STEPS + LIT) return setPhase((now) => (now === "ahead" ? "closed" : now));
          if (++step === STEPS + 1) highlight(row);
          shape.set(step > STEPS ? 1 - (0.4 * (STEPS + LIT - step)) / LIT : step / STEPS, true);
          frame = requestAnimationFrame(next);
        });
        return () => {
          cancelAnimationFrame(frame);
          shape.stop();
          card.inert = false;
        };
      }
      morphRef.current = morph;
      morph.set(1);
      card.querySelector<HTMLButtonElement>(".lg-menu-item:not(:disabled)")?.focus({ preventScroll: true });

      const close = (restoreFocus = true) => {
        setPhase("leaving");
        if (restoreFocus) trigger.focus({ preventScroll: true });
      };
      const unlisten = listen(card, highlight, {
        choose(index) {
          const item = props.items[index];
          if (!item || item === "separator") return;
          close();
          item.onSelect?.();
        },
        close,
      });

      const outside = (event: PointerEvent) => {
        const target = event.target as Node;
        if (!card.contains(target) && !trigger.contains(target)) close(false);
      };
      document.addEventListener("pointerdown", outside, true);
      return () => {
        shape.stop();
        unlisten();
        morphRef.current = null;
        trigger.style.opacity = "";
        document.removeEventListener("pointerdown", outside, true);
      };
    };

    // React runs every passive-effect cleanup, then every setup, after the
    // card is in the document. onUpdated is that commit.
    const commit = () => {
      const phaseValue = phase.value;
      const mountedNow = phaseValue !== "closed";
      const aheadNow = phaseValue === "ahead";
      const cardChanged = mountedNow !== seen.mounted || aheadNow !== seen.ahead;

      if (cardChanged) {
        stopCard?.();
        stopCard = undefined;
      }

      phaseNow.current = phaseValue;
      if (!aheadNow) {
        drawn.current?.(true);
        drawn.current = null;
      }

      if (phaseValue !== seen.phase) {
        if (phaseValue === "open") morphRef.current?.set(1);
        if (phaseValue === "leaving") morphRef.current?.set(0);
      }

      if (cardChanged && mountedNow) stopCard = attachCard();

      seen.phase = phaseValue;
      seen.mounted = mountedNow;
      seen.ahead = aheadNow;
    };

    onMounted(() => {
      if (!triggerRef.value) triggerRef.value = rootRef.value?.querySelector(":scope > button") ?? null;
      commit();
      // A browser readies what the opening card is drawn with only as it's first
      // drawn, which holds the first opening up by several frames. So while the
      // page is idle the card opens once, a hundredth as opaque as it will be.
      // And again once what it opens over has changed, as a lifted control does.
      const trigger = triggerRef.value;
      stopRehearsing = rehearsing(
        (done) => {
          if (quiet() || phaseNow.current !== "closed" || !triggerRef.value || unseen(triggerRef.value)) return done();
          drawn.current = done;
          setPhase("ahead");
        },
        () => setPhase((now) => (now === "ahead" ? "closed" : now)),
        () => `menu|${props.items.length}|${kindOf(triggerRef.value!)}`,
        trigger,
      );
    });
    onUpdated(commit);
    onScopeDispose(() => {
      alive = false;
      stopRehearsing?.();
      stopCard?.();
    });

    return () => {
      const label = readLabel(props);
      // The slot (or icon prop) is read once. Each place it is drawn mounts its own tree.
      const icon = slotOrProp(slots.icon, props.icon);
      const paintIcon = (): VNodeChild => (icon === undefined ? ellipsis() : cloneChild(icon));
      const mounted = phase.value !== "closed";
      const ahead = phase.value === "ahead";
      return (
        <div {...restAttrs(attrs)} ref={rootRef} class={mergeClass(attrs, "lg-menu")} style={mergeStyle(attrs)}>
          <Button
            ref={bindTrigger}
            {...{
              icon: paintIcon(),
              "aria-label": label,
              "aria-haspopup": "menu",
              "aria-expanded": phase.value === "open" ? "true" : "false",
              onClick: () => setPhase(phase.value === "open" ? "leaving" : "open"),
            }}
          />
          {mounted ? (
            <div
              ref={cardRef}
              role="menu"
              aria-label={label}
              aria-hidden={ahead ? "true" : undefined}
              class="lg-menu-card"
              data-phase={phase.value}
              data-lg-extent=""
              data-align={props.align}
            >
              <Surface at={surfaceRef} />
              <span ref={glyphRef} class="lg-menu-glyph" aria-hidden="true">
                {paintIcon()}
              </span>
              <div ref={contentRef} role="none" class="lg-menu-content">
                {Rows(props.items, plateRef)}
              </div>
            </div>
          ) : null}
        </div>
      );
    };
  },
});

/** Whether a card this tall, falling from the trigger, would pass the window's foot or be cut off by what it's in, with more room above. */
function rises(trigger: HTMLElement, height: number): boolean {
  const at = trigger.getBoundingClientRect();
  let top = 0;
  let bottom = innerHeight;
  for (let around = trigger.parentElement; around; around = around.parentElement) {
    const flow = getComputedStyle(around).overflowY;
    if (!flow || flow === "visible") continue;
    const rect = around.getBoundingClientRect();
    top = Math.max(top, rect.top);
    bottom = Math.min(bottom, rect.bottom);
  }
  const below = bottom - at.top - height;
  const above = at.bottom - height - top;
  return below < 8 && above > below;
}
