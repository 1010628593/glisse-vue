import {
  computed,
  defineComponent,
  h,
  inject,
  provide,
  ref,
  Teleport,
  useId,
  watch,
  type Component,
  type CSSProperties,
  type InjectionKey,
  type PropType,
  type VNodeChild,
} from "vue";

import { mergeClass, mergeStyle, restAttrs } from "../internal/attrs";
import { useControllable } from "../internal/controllable";
import { useLayout } from "../internal/layout";
import { slotOrProp } from "../internal/nodes";
import { useRefraction } from "../internal/refraction";
import { Button } from "./button";

/** How a sidebar gets out of the way: off the edge, down to its icons, or not at all. */
export type SidebarCollapsible = "offcanvas" | "icon" | "none";

export interface SidebarContextValue {
  /** `open` in a word, for styling. */
  state: "expanded" | "collapsed";
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Whether it's shown over the content, where there's no room beside it. */
  openMobile: boolean;
  setOpenMobile: (open: boolean) => void;
  /** Whether there's no room beside the content, and it lies over it instead. */
  isMobile: boolean;
  toggleSidebar: () => void;
}

interface Shared extends SidebarContextValue {
  /** The sidebar's id, for what shows and hides it to point at. */
  id: string;
}

const SidebarKey: InjectionKey<Shared> = Symbol("glisse-sidebar");

function requireSidebar(): Shared {
  const context = inject(SidebarKey, null);
  if (!context) throw new Error("useSidebar must be used within a SidebarProvider.");
  return context;
}

/** The sidebar's state, and what changes it, anywhere under a `SidebarProvider`. */
export function useSidebar(): SidebarContextValue {
  return requireSidebar();
}

export interface SidebarProviderProps {
  /** Whether the sidebar starts open, when uncontrolled. */
  defaultOpen?: boolean;
  /** Whether the sidebar is open, when controlled. Absent means uncontrolled. */
  open?: boolean;
  /** The key that, held with ⌘ or Ctrl, shows and hides it. `false` for none. */
  shortcut?: string | false;
  /** Narrower than this many px, the sidebar lies over the content rather than beside it. */
  breakpoint?: number;
}

/**
 * Holds a sidebar and the content beside it, and whether the sidebar is open:
 * what `SidebarTrigger` and `useSidebar` reach.
 */
export const SidebarProvider = defineComponent({
  name: "SidebarProvider",
  inheritAttrs: false,
  props: {
    defaultOpen: { type: Boolean, default: true },
    open: { type: Boolean as PropType<boolean | undefined>, default: undefined },
    shortcut: { type: [String, Boolean] as PropType<string | false>, default: "b" },
    breakpoint: { type: Number, default: 768 },
  },
  emits: ["update:open", "openChange"],
  setup(props, { attrs, slots, emit }) {
    const root = ref<HTMLDivElement | null>(null);
    const id = useId();
    const [open, setOpen] = useControllable(
      () => props.open,
      props.defaultOpen ?? true,
      () => (next: boolean) => {
        emit("update:open", next);
        emit("openChange", next);
      },
    );
    const openMobile = ref(false);
    const isMobile = ref(false);
    const context: Shared = {
      id,
      get state() {
        return open.value ? "expanded" : "collapsed";
      },
      get open() {
        return open.value;
      },
      setOpen,
      get openMobile() {
        return openMobile.value;
      },
      setOpenMobile(next) {
        openMobile.value = next;
      },
      get isMobile() {
        return isMobile.value;
      },
      toggleSidebar() {
        if (isMobile.value) openMobile.value = !openMobile.value;
        else setOpen(!open.value);
      },
    };
    provide(SidebarKey, context);

    // By its own width, not the window's: it may be a pane of a larger page.
    // A window being resized isn't a sidebar being closed: where the width
    // crosses the breakpoint the layout changes in that same frame, and
    // without the slide that a press plays. `data-resizing` is set before the
    // state change so the paint that applies the new layout still has it.
    useLayout(() => {
      const wrapper = root.value;
      if (!wrapper) return;
      const narrow = () => wrapper.offsetWidth > 0 && wrapper.offsetWidth < props.breakpoint;
      let was = narrow();
      let settled = 0;
      isMobile.value = was;
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => {
        const now = narrow();
        if (now === was) return;
        was = now;
        wrapper.setAttribute("data-resizing", "");
        isMobile.value = now;
        cancelAnimationFrame(settled);
        settled = requestAnimationFrame(() => {
          settled = requestAnimationFrame(() => wrapper.removeAttribute("data-resizing"));
        });
      });
      observer.observe(wrapper);
      return () => {
        observer.disconnect();
        cancelAnimationFrame(settled);
        wrapper.removeAttribute("data-resizing");
      };
    }, [() => props.breakpoint]);

    watch(
      () => props.shortcut,
      (shortcut, _previous, onCleanup) => {
        if (!shortcut || typeof shortcut !== "string") return;
        const pressed = (event: KeyboardEvent) => {
          const key = props.shortcut;
          if (!key || typeof key !== "string") return;
          if (event.key.toLowerCase() !== key.toLowerCase() || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey)
            return;
          event.preventDefault();
          context.toggleSidebar();
        };
        window.addEventListener("keydown", pressed);
        onCleanup(() => window.removeEventListener("keydown", pressed));
      },
      { immediate: true },
    );

    return () => (
      <div
        ref={root}
        {...restAttrs(attrs)}
        class={mergeClass(attrs, "lg-sidebar-wrapper")}
        data-state={context.state}
        style={mergeStyle(attrs)}
      >
        {slots.default?.()}
      </div>
    );
  },
});

interface Within {
  collapsible: SidebarCollapsible;
  /** Whether it's down to its icons. */
  icons: boolean;
  value: string | null;
  select: (value: string) => void;
  /** Where a trigger written inside it goes: over the panel, so that it stays when the panel leaves. */
  bar?: HTMLElement | null;
  /** Says that there is such a trigger, until what it returns is called. */
  claim?: () => () => void;
}

const fallbackWithin: Within = {
  collapsible: "none",
  icons: false,
  value: null,
  select() {},
};

const WithinKey: InjectionKey<Within> = Symbol("glisse-sidebar-within");

function useWithin(): Within {
  return inject(WithinKey, fallbackWithin);
}

export interface SidebarProps {
  /** The edge of the content it's on. Put it after the content for `"end"`. */
  side?: "start" | "end";
  /** How it collapses: off the edge, as on macOS, down to a rail of its icons, or not at all. */
  collapsible?: SidebarCollapsible;
  /** The open row's `value`, when controlled. Absent means uncontrolled. */
  value?: string | null;
  /** The row open to start with, when uncontrolled. */
  defaultValue?: string | null;
}

const ROW = "[data-lg-sidebar-row]";

/**
 * A column of glass down the side of a window that lists where to go, as a
 * macOS or iPadOS sidebar does. It's put together from its parts: a header, a
 * scrolling `SidebarContent` of groups of rows, and a footer.
 */
export const Sidebar = defineComponent({
  name: "Sidebar",
  inheritAttrs: false,
  props: {
    side: { type: String as PropType<"start" | "end">, default: "start" },
    collapsible: { type: String as PropType<SidebarCollapsible>, default: "offcanvas" },
    value: { type: String as PropType<string | null>, default: undefined },
    defaultValue: { type: String as PropType<string | null>, default: null },
  },
  emits: ["update:value", "valueChange"],
  setup(props, { attrs, slots, emit }) {
    const panelRef = ref<HTMLElement | null>(null);
    useRefraction(panelRef);
    const shared = inject(SidebarKey, null);
    // With nothing to open and close it, it stays as it is.
    const collapsible = computed<SidebarCollapsible>(() => (shared ? props.collapsible : "none"));
    const isMobile = computed(() => !!shared?.isMobile && collapsible.value !== "none");
    const open = computed(() => (isMobile.value ? shared!.openMobile : collapsible.value === "none" || shared!.open));
    const icons = computed(() => !open.value && collapsible.value === "icon" && !isMobile.value);

    const barEl = ref<HTMLElement | null>(null);
    const triggers = ref(0);
    const claim = () => {
      triggers.value += 1;
      return () => {
        triggers.value -= 1;
      };
    };
    const [value, setValue] = useControllable<string | null, string>(
      () => props.value,
      props.defaultValue ?? null,
      () => (next: string) => {
        emit("update:value", next);
        emit("valueChange", next);
      },
    );
    const select = (next: string) => {
      if (next !== value.value) setValue(next);
      // Over the content, it's in the way of what was just opened.
      if (isMobile.value) shared!.setOpenMobile(false);
    };
    const within: Within = {
      get collapsible() {
        return collapsible.value;
      },
      get icons() {
        return icons.value;
      },
      get value() {
        return value.value;
      },
      select,
      get bar() {
        return shared && collapsible.value !== "none" ? barEl.value : undefined;
      },
      claim,
    };
    provide(WithinKey, within);

    // Over the content it takes the keyboard while it's there, and Escape
    // closes it; what was focused before it has the keyboard back.
    useLayout(() => {
      if (!isMobile.value || !open.value) return;
      const before = document.activeElement as HTMLElement | null;
      const panel = panelRef.value;
      if (!panel) return;
      if (!panel.contains(before)) (panel.querySelector<HTMLElement>(`${ROW}[aria-current]`) ?? panel).focus({ preventScroll: true });
      const pressed = (event: KeyboardEvent) => {
        if (event.key === "Escape" && !event.defaultPrevented) shared!.setOpenMobile(false);
      };
      document.addEventListener("keydown", pressed);
      return () => {
        document.removeEventListener("keydown", pressed);
        if (panel.contains(document.activeElement)) before?.focus?.({ preventScroll: true });
      };
    }, [isMobile, open]);

    // Gone off the edge, it can't keep the keyboard: its trigger takes it.
    useLayout(() => {
      const panel = panelRef.value;
      if (!panel) return;
      if (open.value || collapsible.value !== "offcanvas" || !panel.contains(document.activeElement)) return;
      const trigger = [...document.querySelectorAll<HTMLElement>("[aria-controls]")].find(
        (button) => button.getAttribute("aria-controls") === panel.id,
      );
      if (trigger) trigger.focus({ preventScroll: true });
      else (document.activeElement as HTMLElement).blur();
    }, [open, collapsible]);

    // The arrows move between its rows, as in a macOS sidebar; left and right
    // close and open a row that holds others (see SidebarMenuButton), and left
    // from one of those goes back to it.
    const step = (event: KeyboardEvent) => {
      listener<KeyboardEvent>(attrs, "onKeydown", "onKeyDown")?.(event);
      if (event.defaultPrevented) return;
      const at = (event.target as HTMLElement).closest<HTMLElement>(ROW);
      if (!at || !panelRef.value) return;
      const by = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      const edge = event.key === "Home" ? 0 : event.key === "End" ? -1 : null;
      const back = event.key === (getComputedStyle(at).direction === "rtl" ? "ArrowRight" : "ArrowLeft");
      let to: HTMLElement | null | undefined;
      if (by || edge !== null) {
        const rows = [...panelRef.value.querySelectorAll<HTMLElement>(ROW)].filter((row) => !row.closest("[data-lg-collapsed]"));
        to = edge === null ? rows[rows.indexOf(at) + by] : rows.at(edge);
      } else if (back) {
        to = at.closest(".lg-sidebar-menu-sub")?.closest(".lg-sidebar-menu-item")?.querySelector<HTMLElement>(ROW);
      }
      if (!to) return;
      event.preventDefault();
      to.focus();
    };

    return () => (
      <div
        class="lg-sidebar"
        data-state={open.value ? "expanded" : "collapsed"}
        data-collapsible={collapsible.value}
        data-side={props.side}
        data-mobile={isMobile.value ? "" : undefined}
        data-trigger={triggers.value > 0 ? "" : undefined}
      >
        {isMobile.value && (
          <div class="lg-sidebar-scrim" aria-hidden="true" onClick={() => shared!.setOpenMobile(false)} />
        )}
        <div ref={barEl} class="lg-sidebar-bar" />
        <nav
          ref={panelRef}
          id={shared?.id}
          tabindex={isMobile.value ? -1 : undefined}
          {...restAttrs(attrs, ["onKeydown", "onKeyDown"])}
          class={mergeClass(attrs, "lg-glass", "lg-sidebar-panel")}
          style={mergeStyle(attrs)}
          onKeydown={step}
        >
          {slots.default?.()}
        </nav>
      </div>
    );
  },
});

const sidebarIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">
    <rect x="2.25" y="3.75" width="13.5" height="10.5" rx="2.75" />
    <path d="M6.75 3.75v10.5" />
  </svg>
);

const chevron = () => (
  <svg
    class="lg-sidebar-chevron"
    width="10"
    height="10"
    viewBox="0 0 10 10"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="m3.5 1.5 3.5 3.5-3.5 3.5" />
  </svg>
);

/**
 * A glass button that shows and hides the sidebar. In the sidebar's header it's
 * the window's own: it rides the panel's corner as that slides away and stops
 * at the content's. In the content's toolbar it stays where it is.
 */
export const SidebarTrigger = defineComponent({
  name: "SidebarTrigger",
  inheritAttrs: false,
  props: {
    icon: { type: [Object, String, Number, Array, Boolean] as PropType<VNodeChild>, default: undefined },
  },
  setup(props, { attrs, slots }) {
    const shared = requireSidebar();
    const within = useWithin();
    useLayout(() => {
      if (within.bar === undefined || !within.claim) return;
      return within.claim();
    }, [() => within.bar !== undefined, () => within.claim]);

    return () => {
      const provided = slotOrProp(slots.icon, props.icon);
      const icon = provided === undefined ? sidebarIcon() : provided;
      const shown = shared.isMobile ? shared.openMobile : shared.open;
      const button = h(
        Button,
        {
          icon,
          "aria-label": "Toggle Sidebar",
          "aria-controls": shared.id,
          "aria-expanded": shown,
          class: mergeClass(attrs, "lg-sidebar-trigger"),
          style: mergeStyle(attrs),
          ...restAttrs(attrs, ["onClick"]),
          onClick: (event: MouseEvent) => {
            listener<MouseEvent>(attrs, "onClick")?.(event);
            if (!event.defaultPrevented) shared.toggleSidebar();
          },
        },
        slots.default?.(),
      );
      if (within.bar === undefined) return button;
      return (
        <>
          <span class="lg-sidebar-trigger-slot" aria-hidden="true" />
          {within.bar ? <Teleport to={within.bar}>{button}</Teleport> : null}
        </>
      );
    };
  },
});

function part(name: string, className: string) {
  return defineComponent({
    name,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => (
        <div {...restAttrs(attrs)} class={mergeClass(attrs, className)} style={mergeStyle(attrs)}>
          {slots.default?.()}
        </div>
      );
    },
  });
}

/** The content beside the sidebar, which takes the room it leaves. */
export const SidebarInset = defineComponent({
  name: "SidebarInset",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () => (
      <main {...restAttrs(attrs)} class={mergeClass(attrs, "lg-sidebar-inset")} style={mergeStyle(attrs)}>
        {slots.default?.()}
      </main>
    );
  },
});

/** Stays at the sidebar's top: a search field, a title, an account. */
export const SidebarHeader = /* @__PURE__ */ part("SidebarHeader", "lg-sidebar-header");
/** Stays at the sidebar's foot. */
export const SidebarFooter = /* @__PURE__ */ part("SidebarFooter", "lg-sidebar-footer");
/** The sidebar's groups, which scroll between its header and footer. */
export const SidebarContent = /* @__PURE__ */ part("SidebarContent", "lg-sidebar-content");

/** A line between two parts of the sidebar. */
export const SidebarSeparator = defineComponent({
  name: "SidebarSeparator",
  inheritAttrs: false,
  setup(_, { attrs }) {
    return () => <hr {...restAttrs(attrs)} class={mergeClass(attrs, "lg-sidebar-separator")} style={mergeStyle(attrs)} />;
  },
});

interface Disclosure {
  collapsible: boolean;
  open: boolean;
  toggle: (open?: boolean) => void;
  /** Ids for what's shown and hidden, and for what names it. */
  content: string;
  label: string;
}

/** Lets a group or a row show and hide what it holds. `open` absent means uncontrolled. */
export interface SidebarCollapses {
  collapsible?: boolean;
  /** Whether what's inside it shows to start with, when uncontrolled. */
  defaultOpen?: boolean;
  /** Whether what's inside it shows, when controlled. */
  open?: boolean;
}

function useDisclosure(source: SidebarCollapses, onChange: (open: boolean) => void): Disclosure {
  const id = useId();
  const [open, setOpen] = useControllable(
    () => source.open,
    source.defaultOpen ?? true,
    () => (next: boolean) => onChange(next),
  );
  return {
    get collapsible() {
      return !!source.collapsible;
    },
    get open() {
      return open.value || !source.collapsible;
    },
    toggle(to?: boolean) {
      const next = to === undefined ? !open.value : to;
      if (source.collapsible && next !== open.value) setOpen(next);
    },
    content: `${id}content`,
    label: `${id}label`,
  };
}

const Collapse = defineComponent({
  name: "SidebarCollapse",
  props: {
    open: Boolean,
  },
  setup(props, { slots }) {
    return () => (
      <div class="lg-sidebar-collapse" data-lg-collapsed={props.open ? undefined : ""}>
        {slots.default?.()}
      </div>
    );
  },
});

const GroupKey: InjectionKey<Disclosure> = Symbol("glisse-sidebar-group");
const ItemKey: InjectionKey<Disclosure> = Symbol("glisse-sidebar-item");

export interface SidebarGroupProps extends SidebarCollapses {}

/** A section of the sidebar: a `SidebarGroupLabel` over a `SidebarGroupContent`. With `collapsible`, its label shows and hides its content. */
export const SidebarGroup = defineComponent({
  name: "SidebarGroup",
  inheritAttrs: false,
  props: {
    collapsible: Boolean,
    defaultOpen: { type: Boolean, default: true },
    open: { type: Boolean as PropType<boolean | undefined>, default: undefined },
  },
  emits: ["update:open", "openChange"],
  setup(props, { attrs, slots, emit }) {
    const disclosure = useDisclosure(props, (next) => {
      emit("update:open", next);
      emit("openChange", next);
    });
    provide(GroupKey, disclosure);
    return () => (
      <div
        data-open={disclosure.open ? "" : undefined}
        {...restAttrs(attrs)}
        class={mergeClass(attrs, "lg-sidebar-group")}
        style={mergeStyle(attrs)}
      >
        {slots.default?.()}
      </div>
    );
  },
});

/** A group's heading. In a collapsible group it's the button that shows and hides the group's content. */
export const SidebarGroupLabel = defineComponent({
  name: "SidebarGroupLabel",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    const group = inject(GroupKey, null);
    return () => {
      if (!group?.collapsible) {
        return (
          <div id={group?.label} {...restAttrs(attrs)} class={mergeClass(attrs, "lg-sidebar-group-label")} style={mergeStyle(attrs)}>
            {slots.default?.()}
          </div>
        );
      }
      return (
        <button
          type="button"
          id={group.label}
          class={mergeClass(attrs, "lg-sidebar-group-label")}
          style={mergeStyle(attrs)}
          data-lg-sidebar-row=""
          aria-expanded={group.open}
          aria-controls={group.content}
          {...restAttrs(attrs, ["onClick"])}
          onClick={(event: MouseEvent) => {
            listener<MouseEvent>(attrs, "onClick")?.(event);
            if (!event.defaultPrevented) group.toggle();
          }}
        >
          <span>{slots.default?.()}</span>
          {chevron()}
        </button>
      );
    };
  },
});

/** A small button in a group's heading, at its far end: to add to the group, say. Give it an `aria-label`. */
export const SidebarGroupAction = defineComponent({
  name: "SidebarGroupAction",
  inheritAttrs: false,
  props: {
    type: { type: String as PropType<"button" | "submit" | "reset">, default: "button" },
  },
  setup(props, { attrs, slots }) {
    return () => (
      <button type={props.type} {...restAttrs(attrs)} class={mergeClass(attrs, "lg-sidebar-group-action")} style={mergeStyle(attrs)}>
        {slots.default?.()}
      </button>
    );
  },
});

/** What a group holds under its label: a `SidebarMenu`, most often. */
export const SidebarGroupContent = defineComponent({
  name: "SidebarGroupContent",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    const group = inject(GroupKey, null);
    const within = useWithin();
    return () => {
      const content = (
        <div id={group?.content} {...restAttrs(attrs)} class={mergeClass(attrs, "lg-sidebar-group-content")} style={mergeStyle(attrs)}>
          {slots.default?.()}
        </div>
      );
      // Closed by its height, and out of reach while closed. Down to icons, it stays open.
      return group?.collapsible ? <Collapse open={group.open || within.icons}>{content}</Collapse> : content;
    };
  },
});

/** A list of rows. */
export const SidebarMenu = defineComponent({
  name: "SidebarMenu",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () => (
      <ul {...restAttrs(attrs)} class={mergeClass(attrs, "lg-sidebar-menu")} style={mergeStyle(attrs)}>
        {slots.default?.()}
      </ul>
    );
  },
});

export interface SidebarMenuItemProps extends SidebarCollapses {}

/**
 * One row of a menu: a `SidebarMenuButton`, and beside it a badge or an
 * action. With `collapsible`, it gets a chevron that shows and hides the
 * `SidebarMenuSub` under it.
 */
export const SidebarMenuItem = defineComponent({
  name: "SidebarMenuItem",
  inheritAttrs: false,
  props: {
    collapsible: Boolean,
    defaultOpen: { type: Boolean, default: true },
    open: { type: Boolean as PropType<boolean | undefined>, default: undefined },
  },
  emits: ["update:open", "openChange"],
  setup(props, { attrs, slots, emit }) {
    const disclosure = useDisclosure(props, (next) => {
      emit("update:open", next);
      emit("openChange", next);
    });
    provide(ItemKey, disclosure);
    return () => (
      <li
        data-open={disclosure.collapsible && disclosure.open ? "" : undefined}
        {...restAttrs(attrs)}
        class={mergeClass(attrs, "lg-sidebar-menu-item")}
        style={mergeStyle(attrs)}
      >
        {slots.default?.()}
        {disclosure.collapsible && (
          // Named by its row, and out of the tab order: the row's arrow keys do the same.
          <button
            type="button"
            class="lg-sidebar-menu-disclosure"
            tabindex={-1}
            aria-labelledby={disclosure.label}
            aria-expanded={disclosure.open}
            aria-controls={disclosure.content}
            onClick={() => disclosure.toggle()}
          >
            {chevron()}
          </button>
        )}
      </li>
    );
  },
});

export interface SidebarRowProps {
  /** Marks it as the open row. Or give the row a `value`, and the `Sidebar` the open one's. */
  isActive?: boolean;
  /** What it's known by to the `Sidebar`'s `value`, which a press on it sets. */
  value?: string;
  /**
   * Component or tag drawn instead of a button: `"a"`, or a router link.
   * Takes the place of React's `render` element. With `href`, the row is an anchor.
   */
  as?: Component | string;
  href?: string;
}

function listener<T>(attrs: Record<string, unknown>, ...names: string[]): ((event: T) => void) | undefined {
  for (const name of names) {
    const value = attrs[name];
    if (typeof value === "function") return value as (event: T) => void;
  }
  return undefined;
}

function hostOf(value: unknown): HTMLElement | null {
  if (value instanceof HTMLElement) return value;
  if (value && typeof value === "object" && "$el" in value) {
    const el = (value as { $el?: unknown }).$el;
    if (el instanceof HTMLElement) return el;
  }
  return null;
}

const rowProps = {
  isActive: { type: Boolean as PropType<boolean | undefined>, default: undefined },
  value: { type: String as PropType<string | undefined>, default: undefined },
  as: { type: [Object, String, Function] as PropType<Component | string>, default: undefined },
  href: String,
};

// The label of a row that's down to its icon, shown beside it while the
// pointer or the keyboard is on it.
const Tip = defineComponent({
  name: "SidebarTip",
  props: {
    of: { type: Object as PropType<HTMLElement>, required: true },
  },
  setup(props, { slots }) {
    const tipRef = ref<HTMLDivElement | null>(null);
    useRefraction(tipRef);
    return () => {
      const of = props.of;
      const box = of.getBoundingClientRect();
      const rtl = getComputedStyle(of).direction === "rtl";
      const end = of.closest(".lg-sidebar")?.getAttribute("data-side") === "end";
      const style: CSSProperties = { top: box.top + box.height / 2 };
      if (rtl !== end) style.right = window.innerWidth - box.left + 10;
      else style.left = box.right + 10;
      return (
        <Teleport to="body">
          <div ref={tipRef} role="tooltip" class="lg-glass lg-sidebar-tooltip" style={style}>
            {slots.default?.()}
          </div>
        </Teleport>
      );
    };
  },
});

export interface SidebarMenuButtonProps extends SidebarRowProps {
  /** `lg` is a taller row that holds anything: a picture beside two lines, as a conversation or a city has. */
  size?: "sm" | "default" | "lg";
  /** Its label, shown beside it once the sidebar is down to its icons. */
  tooltip?: VNodeChild;
}

/**
 * A row's button: an icon and a label, or anything else. In a row that holds
 * others, → shows them and ← hides them.
 */
export const SidebarMenuButton = defineComponent({
  name: "SidebarMenuButton",
  inheritAttrs: false,
  props: {
    ...rowProps,
    size: { type: String as PropType<"sm" | "default" | "lg">, default: "default" },
    tooltip: { type: [String, Number, Object, Array, Boolean] as PropType<VNodeChild>, default: undefined },
  },
  setup(props, { attrs, slots }) {
    const elRef = ref<HTMLElement | null>(null);
    const item = inject(ItemKey, null);
    const within = useWithin();
    const tipped = ref(false);

    return () => {
      const disclosure = item;
      const icons = within.icons;
      const parent = !!disclosure?.collapsible && props.value === undefined && props.as == null && props.href == null && !icons;
      const active = props.isActive ?? (props.value !== undefined && props.value === within.value);
      const tooltip = slotOrProp(slots.tooltip, props.tooltip);
      const tips = tooltip != null && icons;
      const show = () => {
        tipped.value = true;
      };
      const hide = () => {
        tipped.value = false;
      };
      const Comp = (props.as ?? (props.href != null ? "a" : "button")) as Component | string;
      const onClick = (event: MouseEvent) => {
        listener<MouseEvent>(attrs, "onClick")?.(event);
        if (parent && !event.defaultPrevented) disclosure!.toggle();
        if (props.value !== undefined && !event.defaultPrevented) within.select(props.value);
      };
      const onKeydown = (event: KeyboardEvent) => {
        listener<KeyboardEvent>(attrs, "onKeydown", "onKeyDown")?.(event);
        if (event.defaultPrevented || !disclosure?.collapsible || icons) return;
        const rtl = getComputedStyle(event.currentTarget as HTMLElement).direction === "rtl";
        const opens = event.key === (rtl ? "ArrowLeft" : "ArrowRight");
        const closes = event.key === (rtl ? "ArrowRight" : "ArrowLeft");
        if ((opens && !disclosure.open) || (closes && disclosure.open)) {
          event.preventDefault();
          disclosure.toggle(opens);
        }
      };
      const node = h(
        Comp,
        {
          ref: elRef,
          ...(Comp === "button" ? { type: "button" } : {}),
          href: props.href,
          id: disclosure?.collapsible ? disclosure.label : undefined,
          class: mergeClass(attrs, "lg-sidebar-menu-button"),
          style: mergeStyle(attrs),
          "data-size": props.size === "default" ? undefined : props.size,
          "aria-expanded": disclosure?.collapsible ? disclosure.open : undefined,
          onPointerenter: tips ? show : undefined,
          onPointerleave: tips ? hide : undefined,
          onFocus: tips ? show : undefined,
          onBlur: tips ? hide : undefined,
          ...restAttrs(attrs, ["onClick", "onKeydown", "onKeyDown"]),
          "data-lg-sidebar-row": "",
          "data-active": active ? "" : undefined,
          "aria-current": active ? "page" : undefined,
          onKeydown,
          onClick,
        },
        slots.default?.(),
      );
      const host = hostOf(elRef.value);
      return (
        <>
          {node}
          {tips && tipped.value && host ? <Tip of={host}>{tooltip}</Tip> : null}
        </>
      );
    };
  },
});

export interface SidebarMenuActionProps {
  /** Shows it only while the pointer or the keyboard is on its row. */
  showOnHover?: boolean;
  type?: "button" | "submit" | "reset";
}

/** A small button at a row's far end, apart from the row's own: to eject a disk, say. Give it an `aria-label`. */
export const SidebarMenuAction = defineComponent({
  name: "SidebarMenuAction",
  inheritAttrs: false,
  props: {
    showOnHover: Boolean,
    type: { type: String as PropType<"button" | "submit" | "reset">, default: "button" },
  },
  setup(props, { attrs, slots }) {
    return () => (
      <button
        {...restAttrs(attrs)}
        type={props.type}
        class={mergeClass(attrs, "lg-sidebar-menu-action")}
        style={mergeStyle(attrs)}
        data-hover={props.showOnHover ? "" : undefined}
      >
        {slots.default?.()}
      </button>
    );
  },
});

/** A count at a row's far end: unread messages, say. */
export const SidebarMenuBadge = /* @__PURE__ */ part("SidebarMenuBadge", "lg-sidebar-menu-badge");

/** The rows under a row, set in from it. Its `SidebarMenuItem` shows and hides it when that's `collapsible`. */
export const SidebarMenuSub = defineComponent({
  name: "SidebarMenuSub",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    const item = inject(ItemKey, null);
    const within = useWithin();
    return () => {
      const list = (
        <ul id={item?.content} {...restAttrs(attrs)} class={mergeClass(attrs, "lg-sidebar-menu-sub")} style={mergeStyle(attrs)}>
          {slots.default?.()}
        </ul>
      );
      return item?.collapsible ? <Collapse open={item.open || within.icons}>{list}</Collapse> : list;
    };
  },
});

/** One of the rows under a row. */
export const SidebarMenuSubItem = defineComponent({
  name: "SidebarMenuSubItem",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () => (
      <li {...restAttrs(attrs)} class={mergeClass(attrs, "lg-sidebar-menu-sub-item")} style={mergeStyle(attrs)}>
        {slots.default?.()}
      </li>
    );
  },
});

export interface SidebarMenuSubButtonProps extends SidebarRowProps {}

/** The button of a row under a row. */
export const SidebarMenuSubButton = defineComponent({
  name: "SidebarMenuSubButton",
  inheritAttrs: false,
  props: { ...rowProps },
  setup(props, { attrs, slots }) {
    const elRef = ref<HTMLElement | null>(null);
    const within = useWithin();
    return () => {
      const active = props.isActive ?? (props.value !== undefined && props.value === within.value);
      const Comp = (props.as ?? (props.href != null ? "a" : "button")) as Component | string;
      return h(
        Comp,
        {
          ref: elRef,
          ...(Comp === "button" ? { type: "button" } : {}),
          href: props.href,
          class: mergeClass(attrs, "lg-sidebar-menu-sub-button"),
          style: mergeStyle(attrs),
          ...restAttrs(attrs, ["onClick"]),
          "data-lg-sidebar-row": "",
          "data-active": active ? "" : undefined,
          "aria-current": active ? "page" : undefined,
          onClick: (event: MouseEvent) => {
            listener<MouseEvent>(attrs, "onClick")?.(event);
            if (props.value !== undefined && !event.defaultPrevented) within.select(props.value);
          },
        },
        slots.default?.(),
      );
    };
  },
});
