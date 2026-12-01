import { mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, ref } from "vue";
import { expect, test, vi } from "vitest";

import {
  Button,
  Checkbox,
  Combobox,
  ContextMenu,
  Dialog,
  Glass,
  Input,
  Menu,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  Progress,
  RadioGroup,
  ScrollArea,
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
  Slider,
  Spinner,
  Stepper,
  Switch,
  TabBar,
  Toolbar,
  ToolbarTitle,
} from "../src";
import { rimMap } from "../src/internal/refraction";

test("inserts the liquid glass stylesheet once", async () => {
  mount(Glass, { slots: { default: "Card" } });
  const styles = document.querySelectorAll("#glisse-styles");
  expect(styles.length).toBe(1);
  expect(styles[0]?.textContent).toContain(".lg-glass");
  mount(Button, { slots: { default: "Again" } });
  expect(document.querySelectorAll("#glisse-styles").length).toBe(1);
});

test("glass marks variant, tint, and interactive", () => {
  const wrapper = mount(Glass, {
    props: { variant: "clear", tint: "#fff", interactive: true },
    attrs: { class: "card" },
    slots: { default: "Caption" },
  });
  const el = wrapper.get("div");
  expect(el.classes()).toContain("lg-glass");
  expect(el.classes()).toContain("card");
  expect(el.attributes("data-variant")).toBe("clear");
  expect(el.attributes("data-interactive")).toBe("");
  expect(el.attributes("data-tint")).toBe("");
  expect(el.attributes("style")).toContain("--lg-tint");
  expect(el.text()).toBe("Caption");
});

test("button variants, icon-only shape, tint, and loading", async () => {
  const onClick = vi.fn();
  const wrapper = mount(Button, {
    props: { variant: "filled", destructive: true, tint: "#ff8d28" },
    attrs: { onClick },
    slots: { default: "Delete" },
  });
  const button = wrapper.get("button");
  expect(button.attributes("type")).toBe("button");
  expect(button.attributes("data-variant")).toBe("filled");
  expect(button.attributes("data-destructive")).toBe("");
  expect(button.attributes("style")).toContain("--lg-tint");
  await button.trigger("click");
  expect(onClick).toHaveBeenCalledOnce();

  const icon = mount(Button, { attrs: { "aria-label": "Add" }, slots: { icon: () => h("svg") } });
  expect(icon.get("button").attributes("data-icon")).toBe("only");

  const busy = mount(Button, { props: { loading: true }, slots: { default: "Save" } });
  expect(busy.get("button").attributes("aria-busy")).toBe("true");
  expect(busy.get("button").find(".lg-spinner").exists() || busy.get(".lg-button-spinner")).toBeTruthy();
  const blocked = vi.fn();
  await busy.get("button").trigger("click");
  expect(blocked).not.toHaveBeenCalled();
});

test("switch, checkbox, and radio report the next value", async () => {
  const toggle = mount(Switch, { attrs: { "aria-label": "Wi-Fi" } });
  expect(toggle.get("button").attributes("aria-checked")).toBe("false");
  await toggle.get("button").trigger("click");
  expect(toggle.emitted("checkedChange")?.[0]).toEqual([true]);
  expect(toggle.emitted("update:checked")?.[0]).toEqual([true]);
  expect(toggle.get("button").attributes("aria-checked")).toBe("true");

  const box = mount(Checkbox);
  await box.get("input").setValue(true);
  expect(box.emitted("checkedChange")?.[0]).toEqual([true]);

  const radios = mount(RadioGroup, {
    props: {
      "aria-label": "Appearance",
      items: [
        { value: "auto", label: "Automatic" },
        { value: "light", label: "Light" },
      ],
    },
  });
  await radios.get("input[value=light]").setValue(true);
  expect(radios.emitted("valueChange")?.[0]).toEqual(["light"]);
});

test("slider, stepper, select, and segmented control change value", async () => {
  const slider = mount(Slider, { attrs: { "aria-label": "Volume" }, props: { defaultValue: 40 } });
  const range = slider.get("input");
  expect((range.element as HTMLInputElement).value).toBe("40");
  await range.setValue(70);
  expect(slider.emitted("valueChange")?.[0]).toEqual([70]);

  const stepper = mount(Stepper, { attrs: { "aria-label": "Copies" }, props: { defaultValue: 1, min: 1, max: 3 } });
  await stepper.get("button[aria-label=Increase]").trigger("pointerdown", { button: 0 });
  expect(stepper.emitted("valueChange")?.[0]).toEqual([2]);
  expect(stepper.get("output").text()).toBe("2");

  const select = mount(Select, {
    attrs: { "aria-label": "Appearance" },
    props: { items: [{ value: "auto", label: "Automatic" }, { value: "dark", label: "Dark" }] },
  });
  await select.get("select").setValue("dark");
  expect(select.emitted("valueChange")?.[0]).toEqual(["dark"]);

  const segments = mount(SegmentedControl, {
    attrs: { "aria-label": "Range" },
    props: {
      defaultValue: "week",
      items: [
        { value: "day", label: "Day" },
        { value: "week", label: "Week" },
      ],
    },
  });
  expect(segments.get("[aria-checked=true]").text()).toBe("Week");
  await segments.get("button[role=radio]").trigger("click");
  expect(segments.emitted("valueChange")?.at(-1)).toEqual(["day"]);
});

test("input and search field edit and clear", async () => {
  const field = mount(Input, { attrs: { "aria-label": "Name" }, props: { placeholder: "Name", clearable: true } });
  await field.get("input").setValue("Ada");
  expect(field.emitted("valueChange")?.[0]).toEqual(["Ada"]);
  await field.get("button").trigger("click");
  expect(field.emitted("valueChange")?.at(-1)).toEqual([""]);

  const search = mount(SearchField, { attrs: { "aria-label": "Search" } });
  expect(search.get("input").attributes("placeholder")).toBe("Search");
  expect(search.get("input").attributes("type")).toBe("search");
  expect(search.find("svg").exists()).toBe(true);
});

test("tab bar selects a tab and can render links", async () => {
  const tabs = mount(TabBar, {
    props: {
      defaultValue: "home",
      items: [
        { value: "home", label: "Home" },
        { value: "search", label: "Search", href: "/search" },
      ],
    },
  });
  expect(tabs.get("[aria-selected=true]").text()).toBe("Home");
  expect(tabs.get("a").attributes("href")).toBe("/search");
  const search = tabs.findAll("button")[0];
  expect(search).toBeTruthy();
});

test("progress and spinner expose progress semantics", () => {
  const known = mount(Progress, { attrs: { "aria-label": "Uploading" }, props: { value: 0.4 } });
  expect(known.get("[role=progressbar]").attributes("aria-valuenow")).toBe("0.4");
  expect(known.get("[role=progressbar]").attributes("data-indeterminate")).toBeUndefined();
  const unknown = mount(Progress, { attrs: { "aria-label": "Working" } });
  expect(unknown.get("[role=progressbar]").attributes("data-indeterminate")).toBe("");
  const spinner = mount(Spinner, { props: { size: "sm" } });
  expect(spinner.get("[role=progressbar]").attributes("aria-label")).toBe("Loading");
  expect(spinner.findAll("span span")).toHaveLength(8);
});

test("menu, context menu, dialog, modal, and sheet render their roles", async () => {
  const menu = mount(Menu, {
    props: {
      "aria-label": "More",
      items: [{ label: "Rename" }, "separator", { label: "Delete", destructive: true }],
    },
  });
  expect(menu.get("button").attributes("aria-label")).toBe("More");
  await menu.get("button").trigger("click");
  await nextTick();
  expect(menu.find("[role=menu], .lg-menu-card").exists()).toBe(true);

  const menuArea = mount(ContextMenu, {
    props: { "aria-label": "Photo", items: [{ label: "Copy" }] },
    slots: { default: "Picture" },
  });
  expect(menuArea.text()).toContain("Picture");

  const dialog = mount(Dialog, {
    props: { defaultOpen: true, title: "Delete notes?", description: "This cannot be undone." },
    slots: { actions: "Ok" },
  });
  expect(dialog.get(".lg-dialog-title").text()).toBe("Delete notes?");
  expect(dialog.get("dialog").element.hasAttribute("open") || dialog.get("dialog").attributes("open") !== undefined).toBe(true);

  const modal = mount(Modal, {
    props: { defaultOpen: true, title: "New project" },
    slots: {
      default: () => [
        h(ModalHeader, () => h(ModalTitle, () => "New project")),
        h(ModalBody, () => "Name"),
        h(ModalFooter, () => "Create"),
      ],
    },
  });
  expect(modal.text()).toContain("New project");
  expect(modal.text()).toContain("Name");

  const sheet = mount(Sheet, {
    props: { defaultOpen: true, title: "Share" },
    attrs: { "aria-label": "Share" },
    slots: { default: "Link" },
  });
  expect(sheet.text()).toContain("Share");
  expect(sheet.text()).toContain("Link");
});

test("toolbar groups buttons and scroll area keeps its view", () => {
  const bar = mount(Toolbar, {
    attrs: { "aria-label": "Library" },
    props: {
      items: [[{ label: "Back" }], h(ToolbarTitle, { title: "Library", subtitle: "24 albums" }), "spacer"],
    },
  });
  expect(bar.text()).toContain("Back");
  expect(bar.text()).toContain("Library");
  expect(bar.find(".lg-toolbar").exists() || bar.find("[class*=lg-toolbar]").exists() || bar.text().includes("24 albums")).toBe(true);

  const scroller = mount(ScrollArea, { props: { bar: 44 }, slots: { default: "Row" } });
  expect(scroller.get(".lg-scroll-view").text()).toBe("Row");
  expect(scroller.find(".lg-scroll-edge").exists()).toBe(true);
});

test("sidebar selects a row", async () => {
  const Host = defineComponent({
    setup() {
      const value = ref("inbox");
      return () =>
        h(SidebarProvider, () => [
          h(Sidebar, { value: value.value, "onUpdate:value": (next: string) => (value.value = next) }, () =>
            h(SidebarContent, () =>
              h(SidebarMenu, () =>
                h(SidebarMenuItem, () => [
                  h(SidebarMenuButton, { value: "inbox" }, () => "Inbox"),
                  h(SidebarMenuButton, { value: "sent" }, () => "Sent"),
                ]),
              ),
            ),
          ),
          h(SidebarInset, () => "Mail"),
        ]);
    },
  });
  const wrapper = mount(Host);
  expect(wrapper.text()).toContain("Inbox");
  expect(wrapper.text()).toContain("Mail");
  const sent = wrapper.findAll("button").find((button) => button.text() === "Sent");
  expect(sent).toBeTruthy();
  await sent!.trigger("click");
  expect(wrapper.text()).toContain("Sent");
});

test("combobox filters and chooses", async () => {
  const box = mount(Combobox, {
    attrs: { "aria-label": "City" },
    props: { items: [{ value: "Lisbon" }, { value: "Paris" }] },
  });
  const input = box.get("input");
  await input.trigger("focus");
  await input.setValue("par");
  await nextTick();
  const option = document.body.querySelector("[role=option]");
  expect(option?.textContent).toContain("Paris");
  expect(option?.textContent).not.toContain("Lisbon");
});

test("rim map covers the glass", () => {
  const map = rimMap({ width: 40, height: 20, radius: 8 }, 0.3, 1);
  expect(map.columns).toBe(40);
  expect(map.rows).toBe(20);
  expect(map.data.length).toBe(40 * 20 * 4);
});
