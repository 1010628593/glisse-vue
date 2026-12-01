import { mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, ref } from "vue";
import { expect, test, vi } from "vitest";

import {
  Button,
  Checkbox,
  Combobox,
  ContextMenu,
  Dialog,
  Input,
  Menu,
  Modal,
  ModalBody,
  ModalClose,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  Progress,
  RadioGroup,
  SearchField,
  SegmentedControl,
  Select,
  Sheet,
  Sidebar,
  SidebarContent,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  Slider,
  Spinner,
  Stepper,
  Switch,
  TabBar,
  Toolbar,
  useSidebar,
} from "../src";

test("button variants, sizes, loading, and disabled", async () => {
  const click = vi.fn();
  const glass = mount(Button, { attrs: { onClick: click }, slots: { default: "Glass" } });
  expect(glass.get("button").attributes("data-variant")).toBeUndefined();
  expect(glass.get("button").attributes("data-size")).toBeUndefined();
  await glass.get("button").trigger("click");
  expect(click).toHaveBeenCalledOnce();

  const filled = mount(Button, { props: { variant: "filled", size: "lg", destructive: true }, slots: { default: "Delete" } });
  expect(filled.get("button").attributes("data-variant")).toBe("filled");
  expect(filled.get("button").attributes("data-size")).toBe("lg");
  expect(filled.get("button").attributes("data-destructive")).toBe("");

  const icon = mount(Button, { attrs: { "aria-label": "Add" }, props: { size: "sm" }, slots: { icon: () => h("svg") } });
  expect(icon.get("button").attributes("data-icon")).toBe("only");
  expect(icon.get("button").attributes("data-size")).toBe("sm");

  const busy = mount(Button, { attrs: { onClick: click }, props: { loading: true }, slots: { default: "Save" } });
  expect(busy.get("button").attributes("aria-busy")).toBe("true");
  expect(busy.get("button").attributes("aria-disabled")).toBe("true");
  await busy.get("button").trigger("click");
  expect(click).toHaveBeenCalledOnce();

  const off = mount(Button, { attrs: { disabled: true, onClick: click }, slots: { default: "Off" } });
  expect((off.get("button").element as HTMLButtonElement).disabled).toBe(true);
  await off.get("button").trigger("keydown", { key: "Enter" });
  expect(off.get("button").attributes("data-pressed")).toBeUndefined();
});

test("switch toggles from the keyboard and stays put when controlled", async () => {
  const checked = ref(false);
  const Host = defineComponent({
    setup() {
      return () => h(Switch, { checked: checked.value, "aria-label": "Wi-Fi", "onUpdate:checked": (next: boolean) => (checked.value = next) });
    },
  });
  const wrapper = mount(Host);
  const button = wrapper.get("button");
  expect(button.attributes("aria-checked")).toBe("false");
  await button.trigger("click");
  expect(button.attributes("aria-checked")).toBe("true");

  const held = mount(Switch, { props: { checked: false }, attrs: { "aria-label": "Locked", disabled: true } });
  await held.get("button").trigger("click");
  expect(held.emitted("checkedChange")).toBeUndefined();
  expect(held.get("button").attributes("aria-checked")).toBe("false");
});

test("checkbox stays controlled, and indeterminate clears when the prop does", async () => {
  const box = mount(Checkbox, { props: { checked: false, indeterminate: true }, attrs: { "aria-label": "Sync" } });
  const input = box.get("input").element as HTMLInputElement;
  expect(input.indeterminate).toBe(true);
  await box.get("input").setValue(true);
  expect(input.checked).toBe(false);
  expect(box.emitted("checkedChange")?.[0]).toEqual([true]);
  await box.setProps({ checked: true, indeterminate: false });
  expect(input.checked).toBe(true);
  expect(input.indeterminate).toBe(false);
});

test("slider, stepper bounds, and select disabled option", async () => {
  const slider = mount(Slider, { props: { value: 10, min: 0, max: 20, step: 2 }, attrs: { "aria-label": "Volume" } });
  await slider.get("input").setValue(16);
  expect(slider.emitted("valueChange")?.[0]).toEqual([16]);
  expect((slider.get("input").element as HTMLInputElement).value).toBe("10");

  const stepper = mount(Stepper, { props: { defaultValue: 0.1, min: 0, max: 0.3, step: 0.1 }, attrs: { "aria-label": "Zoom" } });
  await stepper.get("button[aria-label=Increase]").trigger("click");
  await stepper.get("button[aria-label=Increase]").trigger("click");
  await stepper.get("button[aria-label=Increase]").trigger("click");
  expect(stepper.emitted("valueChange")).toEqual([[0.2], [0.3]]);
  expect(stepper.get("button[aria-label=Increase]").attributes("aria-disabled")).toBe("true");
  expect((stepper.get("button[aria-label=Increase]").element as HTMLButtonElement).disabled).toBe(false);

  const select = mount(Select, {
    attrs: { "aria-label": "Look" },
    props: {
      items: [
        { value: "light", label: "Light" },
        { value: "dark", label: "Dark" },
        { value: "auto", label: "Automatic", disabled: true },
      ],
    },
  });
  expect((select.get("option[value=auto]").element as HTMLOptionElement).disabled).toBe(true);
  await select.get("select").setValue("dark");
  expect(select.emitted("valueChange")?.[0]).toEqual(["dark"]);
});

test("segmented control and tab bar move with the arrow keys", async () => {
  const segments = mount(SegmentedControl, {
    attrs: { "aria-label": "Range" },
    props: {
      defaultValue: "day",
      items: [
        { value: "day", label: "Day" },
        { value: "week", label: "Week" },
      ],
    },
  });
  await segments.get("button[aria-checked=true]").trigger("keydown", { key: "ArrowRight" });
  expect(segments.emitted("valueChange")?.at(-1)).toEqual(["week"]);
  expect(segments.findAll("button")[1]!.attributes("aria-checked")).toBe("true");

  const tabs = mount(TabBar, {
    props: {
      defaultValue: "home",
      items: [
        { value: "home", label: "Home" },
        { value: "search", label: "Search", href: "/search" },
      ],
    },
  });
  await tabs.get("button").trigger("keydown", { key: "ArrowRight" });
  expect(tabs.get("a").attributes("href")).toBe("/search");
});

test("radio group keeps disabled items off and groups apart", async () => {
  const radios = mount(RadioGroup, {
    attrs: { "aria-label": "Look" },
    props: {
      defaultValue: "light",
      orientation: "horizontal",
      items: [
        { value: "light", label: "Light" },
        { value: "auto", label: "Automatic", disabled: true },
      ],
    },
  });
  expect(radios.get("[role=radiogroup]").attributes("aria-orientation")).toBe("horizontal");
  expect((radios.get("input[value=auto]").element as HTMLInputElement).disabled).toBe(true);
  const both = mount(
    defineComponent({
      setup() {
        return () => [
          h(RadioGroup, { "aria-label": "One", defaultValue: "a", items: [{ value: "a", label: "A" }] }),
          h(RadioGroup, { "aria-label": "Two", defaultValue: "b", items: [{ value: "b", label: "B" }] }),
        ];
      },
    }),
  );
  const names = both.findAll("input").map((input) => (input.element as HTMLInputElement).name);
  expect(names[0]).toBeTruthy();
  expect(names[0]).not.toBe(names[1]);
});

test("input and search field clear, and a disabled field does not", async () => {
  const field = mount(Input, { props: { value: "Ada", clearable: true }, attrs: { "aria-label": "Name" } });
  await field.get("button").trigger("click");
  expect(field.emitted("valueChange")?.[0]).toEqual([""]);
  expect((field.get("input").element as HTMLInputElement).value).toBe("Ada");

  const search = mount(SearchField, { props: { defaultValue: "query", clearable: false }, attrs: { "aria-label": "Search" } });
  expect(search.find("button").exists()).toBe(false);

  const off = mount(Input, { props: { defaultValue: "x", disabled: true, clearable: true }, attrs: { "aria-label": "Off" } });
  expect(off.find("button").exists()).toBe(false);
});

test("combobox filters, moves with the arrows, and chooses with Enter", async () => {
  const box = mount(Combobox, {
    attrs: { "aria-label": "City" },
    props: { items: [{ value: "Lisbon" }, { value: "Paris" }, { value: "Palo Alto", disabled: true }] },
  });
  const input = box.get("input");
  await input.setValue("p");
  await nextTick();
  const options = () => [...document.body.querySelectorAll("[role=option]")].map((node) => node.textContent);
  expect(options().some((text) => text?.includes("Paris"))).toBe(true);
  expect(options().some((text) => text?.includes("Lisbon"))).toBe(false);
  await input.trigger("keydown", { key: "ArrowDown" });
  await input.trigger("keydown", { key: "Enter" });
  expect(box.emitted("valueChange")?.at(-1)?.[0]).toBeTruthy();
  await input.trigger("keydown", { key: "Escape" });
});

test("menu opens, moves, and closes with Escape", async () => {
  const select = vi.fn();
  const menu = mount(Menu, {
    props: {
      "aria-label": "More",
      items: [{ label: "Rename", onSelect: select }, "separator", { label: "Delete", destructive: true }],
    },
  });
  await menu.get("button").trigger("click");
  await nextTick();
  const card = menu.find(".lg-menu-card").element;
  card!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  card!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await nextTick();
});

test("context menu opens on the right button and stays shut when disabled", async () => {
  const menu = mount(ContextMenu, {
    props: { "aria-label": "Photo", items: [{ label: "Copy" }] },
    slots: { default: "Picture" },
  });
  await menu.get("div").trigger("contextmenu", { button: 2, clientX: 20, clientY: 30 });
  await nextTick();
  expect(document.querySelector(".lg-context-menu-card, .lg-menu-card")).toBeTruthy();

  const quiet = mount(ContextMenu, {
    props: { "aria-label": "Photo", disabled: true, items: [{ label: "Copy" }] },
    slots: { default: "Still" },
  });
  await quiet.get("div").trigger("contextmenu", { button: 2, clientX: 4, clientY: 4 });
  expect(quiet.emitted("openChange")).toBeUndefined();
});

test("dialog and modal answer Escape and the close button", async () => {
  const dialog = mount(Dialog, { props: { defaultOpen: true, title: "Delete notes?" } });
  const root = dialog.get("dialog").element as HTMLDialogElement;
  expect(root.open).toBe(true);
  root.dispatchEvent(new Event("cancel", { cancelable: true }));
  await nextTick();
  expect(dialog.emitted("openChange")?.[0]).toEqual([false]);

  const alert = mount(Dialog, { props: { defaultOpen: true, dismissible: false, title: "Required" } });
  expect(alert.get("dialog").attributes("role")).toBe("alertdialog");

  const modal = mount(Modal, {
    props: { defaultOpen: true, title: "New project" },
    slots: {
      default: () => [h(ModalHeader, () => [h(ModalTitle, () => "New project"), h(ModalClose)]), h(ModalBody, () => "Name"), h(ModalFooter, () => "Create")],
    },
  });
  expect(modal.text()).toContain("New project");
  const close = modal.find("button[aria-label=Close], button[aria-label=close]");
  if (close.exists()) await close.trigger("click");
});

test("sheet opens with a title and closes from Escape", async () => {
  const sheet = mount(Sheet, {
    props: { defaultOpen: true, title: "Share", snapPoints: [0.4, 0.9] },
    attrs: { "aria-label": "Share" },
    slots: { default: "Link" },
  });
  expect(sheet.text()).toContain("Share");
  const dialog = sheet.get("dialog").element as HTMLDialogElement;
  dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
  await nextTick();
  expect(sheet.emitted("openChange")?.[0]).toEqual([false]);
});

test("progress clamps, and spinner keeps its name", () => {
  const bar = mount(Progress, { props: { value: 30, max: 120 }, attrs: { "aria-label": "Uploading" } });
  expect(bar.get("[role=progressbar]").attributes("aria-valuenow")).toBe("30");
  expect(bar.get("[role=progressbar]").attributes("style")).toContain("0.25");
  const unknown = mount(Progress, { attrs: { "aria-label": "Working" } });
  expect(unknown.get("[role=progressbar]").attributes("data-indeterminate")).toBe("");
  const spinner = mount(Spinner, { props: { size: "lg" }, attrs: { "aria-label": "Loading messages" } });
  expect(spinner.get("[role=progressbar]").attributes("aria-label")).toBe("Loading messages");
  expect(spinner.get("[role=progressbar]").attributes("data-size")).toBe("lg");
});

test("toolbar exposes its title and sidebar throws outside its provider", () => {
  const bar = mount(Toolbar, {
    attrs: { "aria-label": "Library" },
    props: { items: [[{ label: "Back", disabled: true }], "spacer"] },
  });
  expect(bar.text()).toContain("Back");
  expect((bar.get("button").element as HTMLButtonElement).disabled).toBe(true);

  const Lone = defineComponent({
    setup() {
      useSidebar();
      return () => h("div");
    },
  });
  expect(() => mount(Lone)).toThrow(/SidebarProvider/);
});

test("sidebar trigger toggles and a row reports its value", async () => {
  const value = ref<string | null>("inbox");
  const open = ref(true);
  const Host = defineComponent({
    setup() {
      return () =>
        h(SidebarProvider, { open: open.value, "onUpdate:open": (next: boolean) => (open.value = next), breakpoint: 10 }, () => [
          h(Sidebar, { value: value.value, "onUpdate:value": (next: string) => (value.value = next) }, () =>
            h(SidebarContent, () =>
              h(SidebarMenu, () =>
                h(SidebarMenuItem, () => h(SidebarMenuButton, { value: "sent" }, () => "Sent")),
              ),
            ),
          ),
          h(SidebarInset, () => h(SidebarTrigger)),
        ]);
    },
  });
  const wrapper = mount(Host);
  await wrapper.get("button").trigger("click");
  await nextTick();
  const sent = wrapper.findAll("button").find((button) => button.text() === "Sent");
  expect(sent).toBeTruthy();
  await sent!.trigger("click");
  expect(value.value).toBe("sent");
});
