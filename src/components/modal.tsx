import {
  Comment,
  Fragment,
  Text,
  createTextVNode,
  defineComponent,
  inject,
  isVNode,
  provide,
  ref,
  useId,
  type InjectionKey,
  type PropType,
  type Ref,
  type VNode,
  type VNodeChild,
} from "vue";

import { mergeClass, mergeStyle, restAttrs } from "../internal/attrs";
import { useControllable } from "../internal/controllable";
import { cx } from "../internal/cx";
import { slotOrProp } from "../internal/nodes";
import { useAhead } from "../internal/modal";
import { ScrollEdges } from "../internal/scroll";
import { Button } from "./button";
import { Card, type Latest } from "./dialog";

const node = { type: [String, Number, Object, Array] as PropType<VNodeChild> };

export interface ModalProps {
  /** Whether it's open, when controlled. */
  open?: boolean;
  /** Whether it starts open, when uncontrolled. */
  defaultOpen?: boolean;
  /** What it's for, in its top bar. Names the modal. */
  title?: VNodeChild;
  /** A button in its top corner that closes it. Left out with `false`. */
  closeButton?: boolean;
  /** What sits in its top corner, as a Done button does. The close button then takes the other corner. */
  action?: VNodeChild;
  /** The buttons along its bottom edge, the one to press last. */
  footer?: VNodeChild;
  /** Whether Escape or a press outside closes it. Its close button always does. */
  dismissible?: boolean;
  /** The size of every Button, Input, Select, Stepper and Segmented Control inside that sets none: `sm` 28, `md` 32 or `lg` 40 px. */
  size?: "sm" | "md" | "lg";
}

interface Within {
  /** The id its title takes, which names the modal. */
  title: string;
  /** What scrolls in it. */
  body: Ref<HTMLDivElement | null>;
  /** Whether a bar lies over the top of what scrolls. */
  bar: Ref<boolean>;
  close(): void;
}

const ModalKey: InjectionKey<Within> = Symbol("lg-modal");

function useModal(part: string): Within {
  const modal = inject(ModalKey, null);
  if (!modal) throw new Error(`${part} must be inside a Modal`);
  return modal;
}

function flatten(input: unknown): VNode[] {
  const out: VNode[] = [];
  const visit = (value: unknown): void => {
    if (value == null || typeof value === "boolean") return;
    if (Array.isArray(value)) {
      for (const child of value) visit(child);
      return;
    }
    if (typeof value === "string" || typeof value === "number") {
      const text = String(value);
      // Line breaks between elements are not content, as JSX leaves them out.
      if (text.includes("\n") && text.trim() === "") return;
      out.push(createTextVNode(text));
      return;
    }
    if (!isVNode(value)) return;
    if (value.type === Comment) return;
    if (value.type === Text && typeof value.children === "string" && value.children.includes("\n") && value.children.trim() === "") return;
    if (value.type === Fragment) {
      visit(value.children);
      return;
    }
    out.push(value);
  };
  visit(input);
  return out;
}

function partChildren(vnode: VNode): VNode[] {
  const children = vnode.children;
  if (children && typeof children === "object" && !Array.isArray(children)) {
    const slot = (children as { default?: unknown }).default;
    if (typeof slot === "function") return flatten((slot as () => unknown)());
  }
  return flatten(children);
}

function isPart(vnode: VNode, type: object): boolean {
  return vnode.type === type;
}

function place(vnode: VNode | null, key: string): VNode | null {
  if (!vnode) return null;
  vnode.key = key;
  return vnode;
}

function callClick(listener: unknown, event: MouseEvent): void {
  if (typeof listener === "function") (listener as (event: MouseEvent) => void)(event);
  else if (Array.isArray(listener)) for (const item of listener) callClick(item, event);
}

const classes = (attrs: Record<string, unknown>, ...names: (string | false | null | undefined)[]) => cx(...names, mergeClass(attrs));

/** The bar across its top, which what it holds scrolls under: a `ModalTitle`, a `ModalClose`, a `ModalAction`. */
export const ModalHeader = defineComponent({
  name: "ModalHeader",
  inheritAttrs: false,
  setup(_props, { attrs, slots }) {
    return () => (
      <div {...restAttrs(attrs)} class={classes(attrs, "lg-sheet-bar lg-modal-bar")} style={mergeStyle(attrs)}>
        {slots.default?.()}
      </div>
    );
  },
});

/** What it's for, in the middle of its header. Names the modal. */
export const ModalTitle = defineComponent({
  name: "ModalTitle",
  inheritAttrs: false,
  setup(_props, { attrs, slots }) {
    const modal = useModal("ModalTitle");
    return () => (
      <h2 id={modal.title} {...restAttrs(attrs)} class={classes(attrs, "lg-sheet-title")} style={mergeStyle(attrs)}>
        {slots.default?.()}
      </h2>
    );
  },
});

/** What sits in its header's far corner, as a Done button does. A close button beside it takes the other corner. */
export const ModalAction = defineComponent({
  name: "ModalAction",
  inheritAttrs: false,
  setup(_props, { attrs, slots }) {
    return () => (
      <div {...restAttrs(attrs)} class={classes(attrs, "lg-sheet-action")} style={mergeStyle(attrs)}>
        {slots.default?.()}
      </div>
    );
  },
});

/** A button that closes it. With nothing in it, the cross for its header's corner; with a label, a button as any other. */
export const ModalClose = defineComponent({
  name: "ModalClose",
  inheritAttrs: false,
  props: {
    icon: node,
    variant: String as PropType<"glass" | "filled">,
    destructive: Boolean,
    tint: String,
    loading: Boolean,
    size: String as PropType<"sm" | "md" | "lg">,
    type: String as PropType<"button" | "submit" | "reset">,
  },
  setup(props, { attrs, slots }) {
    const modal = useModal("ModalClose");
    return () => {
      const content = slots.default?.();
      const icon = slotOrProp(slots.icon, props.icon);
      const hasChildren = !!content?.some((child) => {
        if (child.type === Comment || child.type === Text) return String(child.children ?? "").trim() !== "";
        return true;
      });
      const cross = !hasChildren && (icon == null || icon === false);
      const label = attrs["aria-label"] as string | undefined;
      // Button takes the press from fallthrough attrs and calls it unless it's loading.
      const pass = {
        ...restAttrs(attrs, ["onClick", "aria-label"]),
        onClick: (event: MouseEvent) => {
          callClick(attrs.onClick, event);
          if (!event.defaultPrevented) modal.close();
        },
      };
      return (
        <Button
          {...pass}
          variant={props.variant}
          destructive={props.destructive}
          tint={props.tint}
          loading={props.loading}
          size={props.size}
          type={props.type}
          class={classes(attrs, cross && "lg-sheet-close")}
          style={mergeStyle(attrs)}
          aria-label={label ?? (cross ? "Close" : undefined)}
          icon={
            cross ? (
              <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width={1.75} stroke-linecap="round" aria-hidden="true">
                <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
              </svg>
            ) : (
              icon
            )
          }
        >
          {hasChildren ? content : null}
        </Button>
      );
    };
  },
});

/** What it holds, which scrolls under its header when it's taller than the window. */
export const ModalBody = defineComponent({
  name: "ModalBody",
  inheritAttrs: false,
  setup(_props, { attrs, slots }) {
    const modal = useModal("ModalBody");
    return () => (
      <div class="lg-scroll lg-modal-scroll">
        <div {...restAttrs(attrs)} ref={modal.body} class={classes(attrs, "lg-modal-body")} style={mergeStyle(attrs)}>
          {slots.default?.()}
        </div>
        <ScrollEdges view={modal.body} bar={modal.bar.value} />
      </div>
    );
  },
});

/** The buttons along its bottom edge, the one to press last. */
export const ModalFooter = defineComponent({
  name: "ModalFooter",
  inheritAttrs: false,
  setup(_props, { attrs, slots }) {
    return () => (
      <div {...restAttrs(attrs)} class={classes(attrs, "lg-modal-footer")} style={mergeStyle(attrs)}>
        {slots.default?.()}
      </div>
    );
  },
});

/**
 * A panel of glass in the middle of the window for whatever a page needs to
 * ask for at length, as a form: it holds the page until it's closed, and
 * what it holds scrolls when it's taller than the window.
 */
const ModalRoot = defineComponent({
  name: "Modal",
  inheritAttrs: false,
  props: {
    open: { type: Boolean as PropType<boolean | undefined>, default: undefined },
    defaultOpen: { type: Boolean, default: false },
    title: node,
    closeButton: { type: Boolean, default: true },
    action: node,
    footer: node,
    dismissible: { type: Boolean, default: true },
    size: String as PropType<"sm" | "md" | "lg">,
  },
  emits: ["update:open", "openChange"],
  setup(props, { attrs, slots, emit }) {
    const dialogRef = ref<HTMLDialogElement | null>(null);
    const bodyRef = ref<HTMLDivElement | null>(null);
    const bar = ref(false);
    const titleId = `${useId()}-title`;
    const [open, setOpen] = useControllable(() => props.open, props.defaultOpen, () => (next: boolean) => {
      emit("update:open", next);
      emit("openChange", next);
    });
    // In the page from when it opens until it has shrunk away.
    const shown = ref(open.value);
    const [ahead, drawn] = useAhead(dialogRef, () => shown.value, "modal");
    const latest: { current: Latest } = {
      current: {
        open: open.value,
        dismissible: props.dismissible,
        ask: setOpen,
        left: () => {
          shown.value = false;
        },
        drawn,
      },
    };
    const within: Within = {
      title: titleId,
      body: bodyRef,
      bar,
      close: () => latest.current.open && latest.current.ask(false),
    };
    provide(ModalKey, within);

    return () => {
      if (open.value && !shown.value) shown.value = true;
      latest.current = {
        open: open.value,
        dismissible: props.dismissible,
        ask: setOpen,
        left: () => {
          shown.value = false;
        },
        drawn,
      };
      const title = slotOrProp(slots.title, props.title);
      const action = slotOrProp(slots.action, props.action);
      const footer = slotOrProp(slots.footer, props.footer);
      // Its parts, where they're given as such: a header for the bar its props would make, a footer for `footer`, and a
      // body for everything else it holds.
      const held = flatten(slots.default?.() ?? []);
      const header =
        held.find((child) => isPart(child, ModalHeader)) ??
        (title != null || props.closeButton || action != null ? (
          <ModalHeader>
            {title != null && <ModalTitle>{title}</ModalTitle>}
            {props.closeButton && <ModalClose data-side={action != null ? "near" : "far"} />}
            {action != null && <ModalAction>{action}</ModalAction>}
          </ModalHeader>
        ) : null);
      const foot = held.find((child) => isPart(child, ModalFooter)) ?? (footer != null ? <ModalFooter>{footer}</ModalFooter> : null);
      const body =
        held.find((child) => isPart(child, ModalBody)) ??
        (
          <ModalBody>{held.filter((child) => !isPart(child, ModalHeader) && !isPart(child, ModalFooter))}</ModalBody>
        );
      const named = header != null && isPart(header, ModalHeader) && partChildren(header).some((child) => isPart(child, ModalTitle));
      bar.value = header != null;
      const labelledBy = !named || attrs["aria-label"] != null ? undefined : titleId;
      return (
        <dialog
          ref={dialogRef}
          aria-labelledby={labelledBy}
          data-size={props.size}
          {...restAttrs(attrs)}
          class={cx("lg-dialog lg-modal", mergeClass(attrs))}
          style={mergeStyle(attrs)}
        >
          {ahead.value && (
            <Card key="ahead" dialog={dialogRef} latest={latest} ahead open={false} class="lg-modal-card">
              <span class="lg-ahead-thumb" aria-hidden="true" />
            </Card>
          )}
          {shown.value && (
            <Card key="shown" dialog={dialogRef} latest={latest} ahead={false} open={open.value} class="lg-modal-card">
              {/* The bar comes last though it's drawn first, as a sheet's: focus goes to what the modal holds. */}
              {place(body, "body")}
              {place(foot, "foot")}
              {place(header, "header")}
            </Card>
          )}
        </dialog>
      );
    };
  },
});

export const Modal = Object.assign(ModalRoot, {
  Header: ModalHeader,
  Title: ModalTitle,
  Action: ModalAction,
  Close: ModalClose,
  Body: ModalBody,
  Footer: ModalFooter,
});
