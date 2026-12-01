import { defineComponent, onMounted, onScopeDispose, onUpdated, ref, Teleport, watch, type PropType } from "vue";

import { mergeClass, mergeStyle, restAttrs } from "../internal/attrs";
import { quiet, unseen } from "../internal/lens";
import { listen, plateOf, Rows, Surface, type MenuEntry } from "../internal/menu-rows";
import { kindOf, rehearsing } from "../internal/refraction";
import { createSpring, type Spring } from "../internal/spring";

export interface ContextMenuProps {
  items: MenuEntry[];
  /** Names the menu for assistive technology. Passed as `aria-label`. */
  "aria-label": string;
  /** Leaves the area with the browser's own menu. */
  disabled?: boolean;
}

// Ahead of its first opening the card is there for a few frames, too faint to
// see and out of reach, as a menu's is (see menu.tsx).
type Phase = "closed" | "ahead" | "open" | "leaving";

const STEPS = 12;
/** How near the window's edge the card comes, in px. */
const EDGE = 8;
/** How long a finger rests before the menu opens under it, in ms, and how far it may stray, in px. */
const HOLD = 500;
const STRAY = 10;
const clamp = (value: number) => Math.min(1, Math.max(0, value));

// Vue camelizes a declared `aria-label` prop, so the value lives on `ariaLabel`.
const readLabel = (props: object): string => {
  const bag = props as Record<string, unknown>;
  const value = bag["aria-label"] ?? bag.ariaLabel;
  return typeof value === "string" ? value : "";
};

/**
 * An area whose own menu opens where it's right-clicked, or pressed and held
 * by a finger: a card of glass as a menu's, grown out of the point.
 * The area's contents are the default slot. Opening and closing emit
 * `openChange` and `update:open`.
 */
export const ContextMenu = defineComponent({
  name: "ContextMenu",
  inheritAttrs: false,
  props: {
    items: { type: Array as PropType<MenuEntry[]>, required: true },
    "aria-label": { type: String, required: true },
    disabled: { type: Boolean, default: false },
  },
  emits: ["openChange", "update:open"],
  setup(props, { attrs, slots, emit }) {
    const phase = ref<Phase>("closed");
    // Counts its openings: each is a card of its own, grown from its own point.
    const run = ref(0);
    const areaRef = ref<HTMLDivElement | null>(null);
    const cardRef = ref<HTMLDivElement | null>(null);
    const surfaceRef = ref<HTMLSpanElement | null>(null);
    const contentRef = ref<HTMLDivElement | null>(null);
    const plateRef = ref<HTMLSpanElement | null>(null);
    const springRef: { current: Spring | null } = { current: null };
    const point = { current: { x: 0, y: 0, keys: false } };
    // Where the card was put, so a later render doesn't pull it back to the point.
    const placed = { left: 0, top: 0 };
    const before: { current: Element | null } = { current: null };
    const held = { current: -Infinity };
    const pressed: { current: Element | null } = { current: null };
    const drawn: { current: ((drew?: boolean) => void) | null } = { current: null };
    const phaseNow: { current: Phase } = { current: "closed" };
    const told = { current: false };
    const seen = { phase: "closed" as Phase, mounted: false, ahead: false, run: 0 };
    let stopCard: (() => void) | undefined;
    let stopHold: (() => void) | undefined;
    let stopRehearsing: (() => void) | undefined;
    let alive = true;

    const setPhase = (next: Phase | ((now: Phase) => Phase)) => {
      if (!alive) return;
      const value = typeof next === "function" ? next(phase.value) : next;
      if (value !== phase.value) phase.value = value;
    };

    const openAt = (x: number, y: number, keys = false) => {
      point.current = { x, y, keys };
      placed.left = x;
      placed.top = y;
      // A pointer's press has taken the focus from what had it by the time the menu is asked for.
      const had = !keys && pressed.current?.isConnected ? pressed.current : document.activeElement;
      if (phaseNow.current !== "open") before.current = had;
      pressed.current = null;
      run.value += 1;
      setPhase("open");
    };

    // A finger has no right button: it rests on the area instead. Where a
    // browser asks for the menu itself after a hold, that's the same opening.
    const bindHold = (): (() => void) | undefined => {
      const area = areaRef.value;
      if (props.disabled || !area) return;
      let timer = 0;
      let from = { x: 0, y: 0 };
      const cancel = () => clearTimeout(timer);
      const down = (event: PointerEvent) => {
        cancel();
        pressed.current = document.activeElement;
        if (event.pointerType !== "touch" || !event.isPrimary || cardRef.value?.contains(event.target as Node)) return;
        from = { x: event.clientX, y: event.clientY };
        timer = window.setTimeout(() => {
          held.current = performance.now();
          openAt(from.x, from.y);
        }, HOLD);
      };
      const move = (event: PointerEvent) => {
        if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > STRAY) cancel();
      };
      // The finger lifting isn't a press of what it rested on.
      const click = (event: MouseEvent) => {
        if (performance.now() - held.current > 1500 || cardRef.value?.contains(event.target as Node)) return;
        held.current = -Infinity;
        event.preventDefault();
        event.stopPropagation();
      };
      area.addEventListener("pointerdown", down);
      area.addEventListener("pointermove", move);
      area.addEventListener("pointerup", cancel);
      area.addEventListener("pointercancel", cancel);
      area.addEventListener("click", click, true);
      return () => {
        cancel();
        area.removeEventListener("pointerdown", down);
        area.removeEventListener("pointermove", move);
        area.removeEventListener("pointerup", cancel);
        area.removeEventListener("pointercancel", cancel);
        area.removeEventListener("click", click, true);
      };
    };

    const asked = (event: MouseEvent) => {
      const own = (attrs.onContextmenu ?? attrs.onContextMenu) as ((event: MouseEvent) => void) | undefined;
      own?.(event);
      if (props.disabled || event.defaultPrevented) return;
      event.preventDefault();
      // Its own card has no menu of its own, nor the browser's.
      if (cardRef.value?.contains(event.target as Node)) return;
      // Already open under the finger that held it.
      if (performance.now() - held.current < 1000) return;
      // From the keyboard (the Menu key, Shift F10) there's no pointer to open at: it opens on what has
      // the focus, with its first action lit. A Control click is a pointer's, though not its right button.
      const pointer = (event as Partial<PointerEvent>).pointerType;
      const keys = event.button !== 2 && !event.ctrlKey && pointer !== "mouse" && pointer !== "touch" && pointer !== "pen";
      if (keys) {
        const focused = document.activeElement;
        const box = (focused && areaRef.value!.contains(focused) ? focused : areaRef.value!).getBoundingClientRect();
        openAt(box.left + Math.min(box.width / 2, 24), box.top + Math.min(box.height / 2, 24), true);
      } else {
        openAt(event.clientX, event.clientY);
      }
    };

    const attachCard = (): (() => void) => {
      const card = cardRef.value!;
      const surface = surfaceRef.value!;
      const content = contentRef.value!;
      const plate = plateRef.value!;
      const ahead = phase.value === "ahead";
      const highlight = plateOf(card, plate);
      const width = card.offsetWidth;
      const height = card.offsetHeight;
      const radius = parseFloat(getComputedStyle(card).borderTopLeftRadius) || 0;
      // The glass starts as a drop under the pointer, no smaller than its corners.
      const seed = Math.min(2 * radius, width, height);

      // As a menu's glass leaves its trigger, this grows out of the point it
      // was asked for at, while what it lists comes up to size and into focus,
      // clipped to the glass. It keeps the menu's time (see menu.tsx).
      let leaving = false;
      // How far open it was when it was last told to go.
      let heldOpen = 1;
      let shown = 0;
      const spring = createSpring(0, 600, 46, (value) => {
        // It goes as a Mac's menu does: as large as it had come to be, fading
        // where it is, drawn a little towards the point it came from.
        // The last tenth of a spring's way is most of its time, and nothing to see: it's gone by then.
        const fade = leaving ? clamp((value / heldOpen - 0.1) / 0.9) : 1;
        const t = leaving ? heldOpen : (shown = clamp(value));
        const settled = t === 1;
        const grown = t ** 1.45;
        const w = seed + (width - seed) * grown;
        const h = seed + (height - seed) * grown;
        const scale = Math.min(1, 0.85 + 0.195 * grown);
        card.style.transform = fade === 1 ? "" : `scale(${0.96 + 0.04 * fade})`;
        surface.style.width = settled ? "" : `${w}px`;
        surface.style.height = settled ? "" : `${h}px`;
        surface.style.opacity = String(clamp(t / 0.08) * fade);
        content.style.opacity = String(clamp((t - 0.3) / 0.4) * fade);
        content.style.transform = settled ? "" : `scale(${scale})`;
        content.style.filter = settled || t < 0.3 ? "" : `blur(${6 * (1 - grown)}px)`;
        // What it lists stays inside the glass: clipped to it, mapped back through its own scale.
        const across = Math.max(0, width - w / scale);
        const down = Math.max(0, height - h / scale);
        const [top, bottom] = card.dataset.y === "end" ? [down, 0] : [0, down];
        const [left, right] = card.dataset.x === "end" ? [across, 0] : [0, across];
        content.style.clipPath = settled ? "" : `inset(${top}px ${right}px ${bottom}px ${left}px round ${radius / scale}px)`;
        if (leaving && !fade) setPhase((now) => (now === "leaving" ? "closed" : now));
      });
      spring.paint();

      if (ahead) {
        // A step further open each frame, however long the frame takes, so every stage is drawn; then gone.
        card.inert = true;
        // In the area's corner, over what will be behind it when it's asked for: glass that draws a picture makes ready to.
        const area = areaRef.value!.getBoundingClientRect();
        card.style.left = `${Math.max(0, Math.min(area.left, innerWidth - width))}px`;
        card.style.top = `${Math.max(0, Math.min(area.top, innerHeight - height))}px`;
        let step = 0;
        let frame = requestAnimationFrame(function next() {
          if (step === STEPS) return setPhase((now) => (now === "ahead" ? "closed" : now));
          spring.set(++step / STEPS, true);
          frame = requestAnimationFrame(next);
        });
        return () => {
          cancelAnimationFrame(frame);
          spring.stop();
        };
      }

      // Over everything, a dialog's card as well, which would cut it off.
      if (typeof card.showPopover === "function") {
        card.setAttribute("popover", "manual");
        try {
          card.showPopover();
        } catch {
          // Left where it is: without this, it would be hidden as a popover that isn't shown.
          card.removeAttribute("popover");
        }
      }
      // Its corner on the point, opening away from whichever edges of the window it wouldn't fit before.
      const { x, y, keys } = point.current;
      const back = x + width > innerWidth - EDGE && x - width >= EDGE;
      const up = y + height > innerHeight - EDGE && y - height >= EDGE;
      card.dataset.x = back ? "end" : "start";
      card.dataset.y = up ? "end" : "start";
      card.style.transformOrigin = `${back ? "100%" : "0"} ${up ? "100%" : "0"}`;
      const left = Math.max(EDGE, Math.min(back ? x - width : x, innerWidth - EDGE - width));
      const top = Math.max(EDGE, Math.min(up ? y - height : y, innerHeight - EDGE - height));
      card.style.left = `${left}px`;
      card.style.top = `${top}px`;
      placed.left = left;
      placed.top = top;

      springRef.current = {
        ...spring,
        set(target, instant) {
          if (target === 0 && !leaving) heldOpen = Math.max(shown, 0.05);
          leaving = target === 0;
          // Gone in a fifth of a second, without a bounce.
          if (leaving) spring.tune(900, 60);
          else spring.tune(600, 46);
          spring.set(target, instant);
        },
      };
      spring.set(1);
      // The keys are the card's from the start; a row is lit only where the keys asked for it.
      ((keys && card.querySelector<HTMLElement>(".lg-menu-item:not(:disabled)")) || card).focus({ preventScroll: true });
      const opened = performance.now();

      const close = (restoreFocus = true) => {
        setPhase((now) => (now === "open" ? "leaving" : now));
        if (restoreFocus && before.current instanceof HTMLElement) before.current.focus({ preventScroll: true });
      };
      const choose = (index: number) => {
        const item = props.items[index];
        if (!item || item === "separator") return;
        close();
        item.onSelect?.();
      };
      // Tab too returns the focus to what had it, and moves on from there.
      const unlisten = listen(card, highlight, { choose, close: () => close() });

      // The right button held since it opened, drawn to a row and let go there, chooses it.
      const released = (event: PointerEvent) => {
        if (event.button !== 2 || performance.now() - opened < 350) return;
        const row = (event.target as Element).closest<HTMLButtonElement>(".lg-menu-item");
        if (row && !row.disabled) choose(Number(row.dataset.index));
      };
      const outside = (event: Event) => {
        // The window scrolling has no element to be within it.
        if (!(event.target instanceof Node && card.contains(event.target))) close(false);
      };
      const away = () => close(false);
      card.addEventListener("pointerup", released);
      document.addEventListener("pointerdown", outside, true);
      addEventListener("scroll", outside, true);
      addEventListener("resize", away);
      addEventListener("blur", away);
      return () => {
        spring.stop();
        unlisten();
        springRef.current = null;
        card.removeEventListener("pointerup", released);
        document.removeEventListener("pointerdown", outside, true);
        removeEventListener("scroll", outside, true);
        removeEventListener("resize", away);
        removeEventListener("blur", away);
      };
    };

    const commit = () => {
      const phaseValue = phase.value;
      const mountedNow = phaseValue !== "closed";
      const aheadNow = phaseValue === "ahead";
      const runNow = run.value;
      const openNow = phaseValue === "open";
      const cardChanged = mountedNow !== seen.mounted || aheadNow !== seen.ahead || runNow !== seen.run;

      if (cardChanged) {
        stopCard?.();
        stopCard = undefined;
      }

      // Told of its opening and closing, not of the card's coming and going.
      if (told.current !== openNow) {
        told.current = openNow;
        emit("openChange", openNow);
        emit("update:open", openNow);
      }

      phaseNow.current = phaseValue;
      if (!aheadNow) {
        drawn.current?.(true);
        drawn.current = null;
      }

      if (cardChanged && mountedNow) stopCard = attachCard();

      if (phaseValue !== seen.phase && phaseValue === "leaving") springRef.current?.set(0);

      seen.phase = phaseValue;
      seen.mounted = mountedNow;
      seen.ahead = aheadNow;
      seen.run = runNow;
    };

    onMounted(() => {
      stopHold = bindHold();
      commit();
      // Drawn once while the page is idle, so that its first opening isn't held up (see menu.tsx).
      stopRehearsing = rehearsing(
        (done) => {
          if (quiet() || phaseNow.current !== "closed" || !areaRef.value || unseen(areaRef.value)) return done();
          drawn.current = done;
          setPhase("ahead");
        },
        () => setPhase((now) => (now === "ahead" ? "closed" : now)),
        () => `context-menu|${props.items.length}|${kindOf(areaRef.value!)}`,
        areaRef.value,
      );
    });
    watch(
      () => props.disabled,
      () => {
        stopHold?.();
        stopHold = bindHold();
      },
      { flush: "post" },
    );
    onUpdated(commit);
    onScopeDispose(() => {
      alive = false;
      stopRehearsing?.();
      stopHold?.();
      stopCard?.();
    });

    return () => {
      const label = readLabel(props);
      const mounted = phase.value !== "closed";
      const ahead = phase.value === "ahead";
      // Out of whatever the area is in, which could cut it off or be all its glass sees behind it,
      // though within a dialog that holds the page: outside it, it couldn't be pressed.
      const portalTo = (areaRef.value?.closest("dialog") as HTMLElement | null) ?? "body";
      return (
        <div
          {...restAttrs(attrs, ["onContextmenu", "onContextMenu"])}
          ref={areaRef}
          class={mergeClass(attrs, "lg-context-menu")}
          style={mergeStyle(attrs)}
          onContextmenu={asked}
        >
          {slots.default?.()}
          {mounted ? (
            <Teleport to={portalTo}>
              <div
                key={run.value}
                ref={cardRef}
                role="menu"
                tabindex={-1}
                aria-label={label}
                aria-hidden={ahead ? "true" : undefined}
                class="lg-menu-card lg-context-menu-card"
                data-phase={phase.value}
                data-lg-extent=""
                // At the point from its first layout, where it stays unless an edge of the window turns it: its glass
                // looks for what's behind it before this is placed, and would begin without it.
                style={ahead ? undefined : { left: `${placed.left}px`, top: `${placed.top}px` }}
                data-theme={areaRef.value?.closest("[data-theme]")?.getAttribute("data-theme") ?? undefined}
              >
                <Surface at={surfaceRef} />
                <div ref={contentRef} role="none" class="lg-menu-content">
                  {Rows(props.items, plateRef)}
                </div>
              </div>
            </Teleport>
          ) : null}
        </div>
      );
    };
  },
});
