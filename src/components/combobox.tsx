import {
  computed,
  defineComponent,
  onMounted,
  onScopeDispose,
  ref,
  Teleport,
  useId,
  watch,
  type CSSProperties,
  type PropType,
  type VNodeChild,
} from "vue";

import { mergeClass, mergeStyle, restAttrs } from "../internal/attrs";
import { useControllable } from "../internal/controllable";
import { useLayout } from "../internal/layout";
import { quiet, unseen } from "../internal/lens";
import { slotOrProp } from "../internal/nodes";
import { kindOf, rehearsing, useRefraction } from "../internal/refraction";
import { createSpring, type Spring } from "../internal/spring";
import { Input } from "./input";

export interface ComboboxItem {
  value: string;
  /** What it reads as, in the list and in the field. Defaults to its value. */
  label?: string;
  disabled?: boolean;
}

type Phase = "closed" | "ahead" | "open" | "leaving";

interface Motion extends Spring {
  open(): void;
  close(): void;
}

const GAP = 6;
const STEPS = 12;
/** The size the list starts out of the field at, of its own. */
const START = 0.5;
/** How far open the list is by the time its glass has faded in whole. */
const FADE = 0.5;
/** The spring the list opens and closes on, its stiffness and damping: quick, and straight to rest. */
const SPRING = [1296, 72] as const;
/** How fast the list is thrown out of the field, in openings a second: moving from its first frame. */
const THROW = 8;
/** How far back towards the field the list goes as it closes, of an opening: it's faded out by there. */
const GIVE = 0.2;
const labelOf = (item: ComboboxItem) => item.label ?? item.value;
const holds = (item: ComboboxItem, text: string) => labelOf(item).toLowerCase().includes(text.trim().toLowerCase());

const call = (handler: unknown, event: Event) => {
  if (typeof handler === "function") handler(event);
};

const finite = (by: number) => (Number.isFinite(by) ? by : 0);

const textAttr = (attrs: Record<string, unknown>, name: "aria-label" | "aria-labelledby") => {
  const camel = name === "aria-label" ? "ariaLabel" : "ariaLabelledby";
  const value = attrs[name] ?? attrs[camel];
  return typeof value === "string" ? value : undefined;
};

/**
 * A field of glass that lists what matches as it's typed in, to choose one
 * of: the list is a card of glass under the field, or over it where there's
 * more room.
 */
export const Combobox = defineComponent({
  name: "Combobox",
  inheritAttrs: false,
  props: {
    items: { type: Array as PropType<ComboboxItem[]>, required: true },
    /** The chosen item's value, or null with none chosen, when controlled. */
    value: { type: String as PropType<string | null | undefined>, default: undefined },
    /** The value it starts with, when uncontrolled. */
    defaultValue: { type: String as PropType<string | null | undefined>, default: undefined },
    /** What's typed in the field, when controlled. */
    inputValue: { type: String as PropType<string | undefined>, default: undefined },
    /** Whether an item is listed for what's typed. Defaults to its label holding it, in either case. */
    filter: { type: Function as PropType<(item: ComboboxItem, text: string) => boolean>, default: undefined },
    /** Its field's height: `sm` 28, `md` 32 or `lg` 40 px. With none, its own, or the `size` of the Modal it's in. */
    size: String as PropType<"sm" | "md" | "lg">,
    /** What the list says when nothing matches. */
    empty: { type: [String, Object, Number, Array] as PropType<VNodeChild>, default: "No results" },
    /** Shown before the text, such as a magnifying glass. */
    icon: { type: [Object, String, Number, Array] as PropType<VNodeChild> },
    name: String,
    disabled: { type: Boolean as PropType<boolean | undefined>, default: undefined },
  },
  emits: ["valueChange", "update:value", "inputValueChange", "update:inputValue"],
  setup(props, { attrs, slots, emit }) {
    const id = useId();
    const rootRef = ref<HTMLDivElement | null>(null);
    const cardRef = ref<HTMLDivElement | null>(null);
    const surfaceRef = ref<HTMLSpanElement | null>(null);
    const listRef = ref<HTMLDivElement | null>(null);
    const plateRef = ref<HTMLSpanElement | null>(null);
    // The list's glass, there only while the list is.
    useRefraction(surfaceRef);

    const [value, setValue] = useControllable(
      () => props.value,
      props.defaultValue ?? null,
      // toValue() calls a function, so the listener has to be returned from a getter.
      () => (next: string | null) => {
        emit("update:value", next);
        emit("valueChange", next);
      },
    );
    const chosen = computed(() => props.items.find((item) => item.value === value.value));
    const read: { value: string | null; label: string | null } = {
      value: value.value,
      label: chosen.value ? labelOf(chosen.value) : null,
    };
    const [text, setText] = useControllable(
      () => props.inputValue,
      read.label ?? "",
      () => (next: string) => {
        emit("update:inputValue", next);
        emit("inputValueChange", next);
      },
    );

    const phase = ref<Phase>("closed");
    // The list is whole until something's typed: opened on a choice, it shows what else there is.
    const typed = ref(false);
    const active = ref<string | null>(null);
    const open = computed(() => phase.value === "open");
    const mounted = computed(() => phase.value !== "closed");
    const ahead = computed(() => phase.value === "ahead");
    const filterOf = (item: ComboboxItem, query: string) => (props.filter ?? holds)(item, query);
    const listed = computed(() => {
      const query = text.value;
      return typed.value && query.trim() ? props.items.filter((item) => filterOf(item, query)) : props.items;
    });
    const reachable = computed(() => listed.value.filter((item) => !item.disabled));
    const activeItem = computed(() => (open.value ? reachable.value.find((item) => item.value === active.value) : undefined));
    const optionId = (item: ComboboxItem) => `${id}-option-${props.items.indexOf(item)}`;
    const activeId = computed(() => (activeItem.value ? optionId(activeItem.value) : undefined));

    // Where the card is first laid out: under the field, as it's placed once
    // it's there, for its glass to find what's behind it from the start.
    let laid: CSSProperties | undefined;
    let lit = false;
    let spring: Motion | null = null;
    let place: (() => void) | null = null;
    let drawn: ((drew?: boolean) => void) | null = null;
    let stopMotion: (() => void) | undefined;
    let stopReset: (() => void) | undefined;
    let stopRehearsal: (() => void) | undefined;

    const fieldEl = () => rootRef.value?.querySelector<HTMLInputElement>("input:not([type='hidden'])") ?? null;

    const show = (at?: string | null) => {
      const current = chosen.value;
      const next = at === undefined ? (current && !current.disabled ? current.value : null) : at;
      typed.value = false;
      active.value = next;
      phase.value = "open";
    };

    // Left without a choice made, the field goes back to the one it had: emptied, it has none.
    const leave = () => {
      if (phase.value === "open") phase.value = "leaving";
      typed.value = false;
      const current = text.value;
      if (current.trim() === "") {
        if (value.value !== null) {
          read.value = null;
          read.label = null;
          setValue(null);
        }
        if (current !== "") setText("");
      } else {
        const label = chosen.value ? labelOf(chosen.value) : null;
        if (current !== (label ?? "")) setText(label ?? "");
      }
    };

    const choose = (item: ComboboxItem) => {
      const label = labelOf(item);
      read.value = item.value;
      read.label = label;
      if (item.value !== value.value) setValue(item.value);
      if (text.value !== label) setText(label);
      typed.value = false;
      phase.value = "leaving";
    };

    const onText = (next: string) => {
      setText(next);
      typed.value = true;
      const matches = next.trim() ? props.items.filter((item) => filterOf(item, next)) : props.items;
      active.value = next.trim() ? (matches.find((item) => !item.disabled)?.value ?? null) : null;
      phase.value = "open";
    };

    const onKeydown = (event: KeyboardEvent) => {
      call(attrs.onKeydown ?? attrs.onKeyDown, event);
      // A key pressed while text is being composed is the input method's: Enter there takes what's composed.
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const down = event.key === "ArrowDown";
        if (!open.value) {
          const all = props.items.filter((item) => !item.disabled);
          const edge = down ? all[0] : all[all.length - 1];
          const current = chosen.value;
          show(current && !current.disabled ? current.value : (edge?.value ?? null));
          return;
        }
        if (!reachable.value.length) return;
        const index = reachable.value.findIndex((item) => item.value === active.value);
        const next =
          index < 0
            ? down
              ? 0
              : reachable.value.length - 1
            : (index + (down ? 1 : -1) + reachable.value.length) % reachable.value.length;
        const item = reachable.value[next];
        if (item) active.value = item.value;
      } else if (event.key === "Enter") {
        const item = activeItem.value;
        if (!item) return;
        event.preventDefault();
        choose(item);
      } else if (event.key === "Escape") {
        if (!open.value) return;
        // The list's to close, not what the field is in.
        event.preventDefault();
        event.stopPropagation();
        leave();
      }
    };

    const onFieldClick = (event: MouseEvent) => {
      call(attrs.onClick, event);
      if (!open.value && !event.defaultPrevented) show();
    };

    const onFieldBlur = (event: FocusEvent) => {
      call(attrs.onBlur, event);
      leave();
    };

    // Chosen from outside, the field reads as the choice: as it does once the
    // choice's item arrives, where the items are fetched after the value is set.
    watch(
      () => [value.value, chosen.value ? labelOf(chosen.value) : null] as const,
      ([current, label]) => {
        if (read.value === current && read.label === label) return;
        read.value = current;
        read.label = label;
        if (phase.value !== "open" && text.value !== (label ?? "")) setText(label ?? "");
      },
    );

    watch(
      phase,
      (now) => {
        if (now === "ahead") return;
        const done = drawn;
        drawn = null;
        done?.(true);
      },
      { flush: "sync" },
    );

    watch(
      [mounted, ahead],
      ([isMounted, isAhead]) => {
        stopMotion?.();
        stopMotion = undefined;
        spring = null;
        place = null;
        if (!isMounted) return;
        const root = rootRef.value;
        const card = cardRef.value;
        const surface = surfaceRef.value;
        const list = listRef.value;
        if (!root || !card || !surface || !list) return;
        // Over everything, a dialog's card as well, which would cut it off.
        const pop = card as HTMLElement & { showPopover?: () => void };
        if (typeof pop.showPopover === "function" && !card.hasAttribute("popover")) {
          card.setAttribute("popover", "manual");
          try {
            pop.showPopover();
          } catch {
            // Left where it is: without this, it would be hidden as a popover that isn't shown.
            card.removeAttribute("popover");
          }
        }
        let over: boolean | null = null;
        // On a phone less than the window can be seen: the keyboard covers its foot, and zoomed in or panned it's a
        // part of it. The list opens in what's left, or it's cut off by what covers the rest.
        const view = window.visualViewport;
        const placeCard = () => {
          const field = root.getBoundingClientRect();
          // Where a fixed thing is put and where a thing is found aren't always measured from the same place. On iOS
          // with the keyboard up, what's fixed is put from the top of the whole window, and what's on the page is found
          // from the top of the part of it that's seen. The card is fixed, so it says how far apart the two are.
          const set = getComputedStyle(card);
          const found = card.getBoundingClientRect();
          const dx = finite(found.left - parseFloat(set.left));
          const dy = finite(found.top - parseFloat(set.top));
          const top = view ? view.offsetTop + dy : 0;
          const bottom = view ? view.offsetTop + dy + view.height : window.innerHeight;
          const below = bottom - field.bottom - GAP - 8;
          const above = field.top - top - GAP - 8;
          // On the side it opened on, whatever it comes to hold.
          over ??= card.offsetHeight > below && above > below;
          card.dataset.side = over ? "top" : "bottom";
          card.style.left = `${field.left - dx}px`;
          card.style.width = `${field.width}px`;
          card.style.top = over ? "auto" : `${field.bottom + GAP - dy}px`;
          // From the foot of what it's laid out in, which is the window whatever is seen of it (and is without a scrollbar's depth).
          card.style.bottom = over ? `${(document.documentElement.clientHeight || window.innerHeight) - field.top + GAP + dy}px` : "auto";
          card.style.setProperty("--lg-combobox-room", `${Math.max(80, over ? above : below)}px`);
        };
        // As much of the window comes or goes at once when a keyboard does: the list takes its side again.
        const fit = () => {
          over = null;
          placeCard();
        };
        placeCard();
        place = placeCard;
        window.addEventListener("scroll", placeCard, true);
        window.addEventListener("resize", placeCard);
        view?.addEventListener("resize", fit);
        view?.addEventListener("scroll", placeCard);

        const clamp = (at: number) => Math.min(1, Math.max(0, at));
        // The list comes out of the field as one thing, as a Mac's results do
        // under its search field: the glass and what it lists at one scale, about
        // the field's side of it, thrown out and easing to rest, fading in over
        // the first of it. Closing, it fades where it is, drawn a little back.
        // The glass and what's on it fade apart: faded as one, the glass would
        // have only the card to bend.
        let at = 0;
        // Where it's faded out by, once it's been closed.
        let gone: number | null = null;
        const shape = createSpring(0, SPRING[0], SPRING[1], (springValue) => {
          at = springValue;
          const t = clamp(springValue);
          const settled = springValue === 1;
          const fade = gone === null ? 1 : clamp((springValue - gone) / GIVE);
          const scale = settled ? "" : `scale(${START + (1 - START) * t})`;
          surface.style.transform = scale;
          list.style.transform = scale;
          surface.style.opacity = String(clamp(t / FADE) * fade);
          list.style.opacity = String(clamp((t - 0.2) / 0.6) * fade * fade);
          list.style.filter = t === 1 ? "" : `blur(${4 * (1 - t)}px)`;
          if (card.dataset.phase === "leaving" && fade < 0.03 && phase.value === "leaving") phase.value = "closed";
        });
        const motion: Motion = {
          ...shape,
          // Opened again as it closes, it fades back in the way it was fading out.
          open: () => shape.set(1, false, at < 0.05 ? THROW : undefined),
          close() {
            gone = at - GIVE;
            shape.set(gone);
          },
        };
        spring = motion;
        motion.paint();
        let frame = 0;
        if (isAhead) {
          // A step further open each frame, however long the frame takes, so every stage is drawn; then gone.
          let step = 0;
          frame = requestAnimationFrame(function next() {
            if (step === STEPS) {
              if (phase.value === "ahead") phase.value = "closed";
              return;
            }
            motion.set(++step / STEPS, true);
            frame = requestAnimationFrame(next);
          });
        } else motion.open();
        card.inert = isAhead;
        stopMotion = () => {
          cancelAnimationFrame(frame);
          motion.stop();
          if (spring === motion) spring = null;
          if (place === placeCard) place = null;
          window.removeEventListener("scroll", placeCard, true);
          window.removeEventListener("resize", placeCard);
          view?.removeEventListener("resize", fit);
          view?.removeEventListener("scroll", placeCard);
        };
      },
      { flush: "post" },
    );

    watch(
      phase,
      (now) => {
        if (!spring) return;
        if (now === "open") spring.open();
        else if (now === "leaving") spring.close();
      },
      { flush: "post" },
    );

    watch(
      () => listed.value.length,
      () => place?.(),
      { flush: "post" },
    );

    // The lit option is a plate that slides from one to the next, as in a menu:
    // the first lights up in place.
    useLayout(() => {
      const plate = plateRef.value;
      const row = plate && activeId.value ? document.getElementById(activeId.value) : null;
      if (!plate || !row) {
        if (plate) plate.style.opacity = "0";
        lit = false;
        return;
      }
      const first = !lit;
      lit = true;
      plate.style.height = `${row.offsetHeight}px`;
      if (first) plate.style.transition = "none";
      plate.style.transform = `translateY(${row.offsetTop}px)`;
      plate.style.opacity = "1";
      if (first) {
        void plate.offsetWidth;
        plate.style.transition = "";
      }
    }, [activeId, listed, mounted]);

    watch(
      activeId,
      (current) => {
        if (current) document.getElementById(current)?.scrollIntoView?.({ block: "nearest" });
      },
      { flush: "post" },
    );

    onMounted(() => {
      const input = fieldEl();
      const form = input?.form;
      if (input && form) {
        const reset = () =>
          // Once the form has reset it.
          setTimeout(() => {
            const next = props.defaultValue ?? null;
            const item = props.items.find((candidate) => candidate.value === next);
            const label = item ? labelOf(item) : "";
            read.value = next;
            read.label = item ? label : null;
            if (value.value !== next) setValue(next);
            setText(label);
            input.value = label;
            typed.value = false;
            if (phase.value === "open") phase.value = "leaving";
          });
        form.addEventListener("reset", reset);
        stopReset = () => form.removeEventListener("reset", reset);
      }

      // Drawn once while the page is idle, so that its first opening isn't held
      // up: by what a browser readies to draw the list, and by its glass's lens.
      const root = rootRef.value;
      stopRehearsal = rehearsing(
        (done) => {
          const host = rootRef.value;
          if (quiet() || phase.value !== "closed" || !host || unseen(host)) return done();
          drawn = done;
          phase.value = "ahead";
        },
        () => {
          if (phase.value === "ahead") phase.value = "closed";
        },
        () => {
          const host = rootRef.value!;
          return `combobox|${props.items.length}|${host.offsetWidth}|${kindOf(host)}`;
        },
        root,
      );
    });
    onScopeDispose(() => {
      stopMotion?.();
      stopRehearsal?.();
      stopReset?.();
    });

    return () => {
      if (!mounted.value) laid = undefined;
      else if (!laid) {
        const field = rootRef.value?.getBoundingClientRect();
        if (field) laid = { left: field.left, top: field.bottom + GAP, width: field.width };
      }
      const portalTo = (rootRef.value?.closest("dialog") as HTMLElement | null) ?? "body";
      const theme = rootRef.value?.closest("[data-theme]")?.getAttribute("data-theme") ?? undefined;
      const icon = slotOrProp(slots.icon, props.icon);
      return (
        <div
          ref={rootRef}
          class={mergeClass(attrs, "lg-combobox")}
          style={mergeStyle(attrs)}
          data-disabled={props.disabled ? "" : undefined}
        >
          <Input
            {...({
              role: "combobox",
              "aria-haspopup": "listbox",
              "aria-expanded": open.value ? "true" : "false",
              "aria-controls": open.value ? `${id}-list` : undefined,
              "aria-autocomplete": "list",
              "aria-activedescendant": activeId.value,
              autocomplete: "off",
              autocorrect: "off",
              spellcheck: "false",
              ...restAttrs(attrs, ["onKeydown", "onKeyDown", "onClick", "onBlur"]),
              onKeydown,
              onClick: onFieldClick,
              onBlur: onFieldBlur,
            } as Record<string, unknown>)}
            class="lg-combobox-field"
            icon={icon == null || icon === false ? undefined : icon}
            size={props.size}
            disabled={props.disabled || undefined}
            value={text.value}
            onValueChange={(next: unknown) => {
              // Input's listener is run through toValue, which calls it with no argument.
              // The field already holds what was typed; a real string is used when one is given.
              const field = fieldEl();
              const nextText = typeof next === "string" ? next : field?.value;
              if (nextText !== undefined) onText(nextText);
            }}
          />
          <button
            type="button"
            class="lg-combobox-toggle"
            tabindex={-1}
            aria-label="Show options"
            aria-expanded={open.value ? "true" : "false"}
            disabled={props.disabled || undefined}
            onMousedown={(event: MouseEvent) => event.preventDefault()}
            onClick={() => {
              fieldEl()?.focus();
              if (open.value) leave();
              else show();
            }}
          >
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4.5 6.5 8 10l3.5-3.5" />
            </svg>
          </button>
          {props.name != null ? <input type="hidden" name={props.name} value={value.value ?? ""} disabled={props.disabled || undefined} /> : null}
          {mounted.value ? (
            <Teleport to={portalTo}>
              <div
                ref={cardRef}
                class="lg-combobox-card"
                data-phase={phase.value}
                data-lg-extent=""
                aria-hidden={ahead.value ? "true" : undefined}
                style={laid}
                data-theme={theme}
                onMousedown={(event: MouseEvent) => event.preventDefault()}
              >
                <span ref={surfaceRef} class="lg-glass lg-menu-surface" aria-hidden="true" />
                <div
                  ref={listRef}
                  id={`${id}-list`}
                  role="listbox"
                  aria-label={textAttr(attrs, "aria-label")}
                  aria-labelledby={textAttr(attrs, "aria-labelledby")}
                  class="lg-combobox-list"
                >
                  <span ref={plateRef} class="lg-menu-plate" aria-hidden="true" />
                  {listed.value.map((item) => (
                    <div
                      key={item.value}
                      id={optionId(item)}
                      role="option"
                      aria-selected={item.value === value.value ? "true" : "false"}
                      aria-disabled={item.disabled ? "true" : undefined}
                      class="lg-combobox-option"
                      data-active={activeItem.value === item ? "" : undefined}
                      onPointermove={() => {
                        if (!item.disabled && active.value !== item.value) active.value = item.value;
                      }}
                      onClick={() => {
                        if (!item.disabled) choose(item);
                      }}
                    >
                      <span>{labelOf(item)}</span>
                      {item.value === value.value ? (
                        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="m3.5 8.5 3 3 6-7" />
                        </svg>
                      ) : null}
                    </div>
                  ))}
                  {!listed.value.length ? <div class="lg-combobox-empty">{slotOrProp(slots.empty, props.empty)}</div> : null}
                </div>
              </div>
            </Teleport>
          ) : null}
        </div>
      );
    };
  },
});
