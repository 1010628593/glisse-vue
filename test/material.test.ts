import { mount } from "@vue/test-utils";
import { defineComponent, h, nextTick } from "vue";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

import { Button, Glass, Menu, SegmentedControl, Switch } from "../src";

const CHROME = "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

// jsdom has no PointerEvent, and it neither inherits custom properties nor implements corner-shape.
const pointer = (type: string, init: Record<string, unknown> = {}) => {
  const event = new Event(type, { bubbles: true, cancelable: true });
  for (const [key, value] of Object.entries({ pointerId: 1, isPrimary: true, button: 0, pointerType: "mouse", clientX: 0, clientY: 0, ...init })) {
    Object.defineProperty(event, key, { value });
  }
  return event;
};

const realComputed = window.getComputedStyle.bind(window);

function cornerFromSheets(element: Element): string {
  for (const sheet of document.styleSheets) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of rules) {
      if (!(rule instanceof CSSStyleRule) || !rule.cssText.includes("corner-top-left-shape")) continue;
      try {
        if (!element.matches(rule.selectorText)) continue;
      } catch {
        continue;
      }
      const found = /corner-top-left-shape:\s*([^;}]+)/.exec(rule.cssText);
      if (found) return found[1]!.trim();
    }
  }
  return "";
}

function installComputedStyle(): void {
  vi.spyOn(window, "getComputedStyle").mockImplementation((element: Element) => {
    const style = realComputed(element);
    return new Proxy(style, {
      get(target, prop) {
        if (prop === "getPropertyValue") {
          return (name: string) => {
            if (name === "corner-top-left-shape") {
              const declared = cornerFromSheets(element);
              if (declared) return declared;
            }
            if (name.startsWith("--")) {
              const own = target.getPropertyValue(name);
              if (own) return own;
              let node = (element as HTMLElement).parentElement;
              while (node) {
                const inherited = node.style.getPropertyValue(name);
                if (inherited) return inherited;
                node = node.parentElement;
              }
              return own;
            }
            return target.getPropertyValue(name);
          };
        }
        const value = target[prop as keyof CSSStyleDeclaration];
        return typeof value === "function" ? (value as (...args: never[]) => unknown).bind(target) : value;
      },
    });
  });
}

beforeAll(() => {
  // The module calls these as free globals. jsdom doesn't provide them, and assigning only on `window` doesn't define that binding.
  globalThis.requestIdleCallback ??= ((callback: IdleRequestCallback) => {
    callback({ didTimeout: false, timeRemaining: () => 50 });
    return 1;
  }) as typeof globalThis.requestIdleCallback;
  globalThis.cancelIdleCallback ??= (() => {}) as typeof globalThis.cancelIdleCallback;
});

afterAll(() => {
  Reflect.deleteProperty(globalThis, "requestIdleCallback");
  Reflect.deleteProperty(globalThis, "cancelIdleCallback");
});

describe("press stretch", () => {
  beforeEach(() => {
    installComputedStyle();
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: query.includes("reduce"),
          media: query,
          addEventListener() {},
          removeEventListener() {},
        }) as unknown as MediaQueryList,
    );
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 100, 40));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("a drag stretches pressed glass, and --lg-press-stretch: none keeps its shape, set on it or above it", () => {
    const none = { "--lg-press-stretch": "none" };
    const Host = defineComponent({
      setup() {
        return () =>
          h("div", [
            h(Button, () => "Usual"),
            h(Button, { style: { "--lg-press-stretch": "normal" } }, () => "Normal"),
            h(Button, { style: none }, () => "Still"),
            h("div", { style: none }, [h(Button, () => "Still too")]),
          ]);
      },
    });
    const wrapper = mount(Host);
    const dragged = (name: string) => {
      const button = wrapper.findAll("button").find((node) => node.text() === name)!.element as HTMLButtonElement;
      button.dispatchEvent(pointer("pointerdown", { clientX: 50, clientY: 20 }));
      const pressed = Number(button.style.scale.split(" ")[0]);
      window.dispatchEvent(pointer("pointermove", { clientX: 150, clientY: 20 }));
      const [across, down] = button.style.scale.split(" ").map(Number);
      const pulled = parseFloat(button.style.translate);
      window.dispatchEvent(pointer("pointerup", { clientX: 150, clientY: 20 }));
      expect(button.style.scale).toBe("1 1");
      return { pressed, across: across!, down: down!, pulled };
    };

    const usual = dragged("Usual");
    expect(usual.pressed).toBeCloseTo(1.06);
    expect(usual.across).toBeGreaterThan(1.06);
    expect(usual.down).toBeLessThan(1.06);
    expect(usual.across * usual.down).toBeCloseTo(1.06 ** 2);
    expect(usual.pulled).toBeGreaterThan(0);
    expect(dragged("Normal")).toEqual(usual);

    const still = { pressed: 1.06, across: 1.06, down: 1.06, pulled: 0 };
    expect(dragged("Still")).toEqual(still);
    expect(dragged("Still too")).toEqual(still);
  });

  test("a menu card is not pulled after the pointer when stretch is off", async () => {
    const fromPoint = document.elementFromPoint?.bind(document);
    document.elementFromPoint = () => null;
    const open = async (style?: Record<string, string>) => {
      const menu = mount(Menu, {
        attrs: style ? { style } : {},
        props: { "aria-label": "More", items: [{ label: "Rename" }, { label: "Delete" }] },
      });
      await menu.get("button").trigger("click");
      await nextTick();
      const card = menu.find(".lg-menu-card").element as HTMLElement;
      card.dispatchEvent(pointer("pointerdown", { clientX: 20, clientY: 20 }));
      card.dispatchEvent(pointer("pointermove", { clientX: 80, clientY: 50 }));
      const translate = card.style.translate;
      card.dispatchEvent(pointer("pointerup", { clientX: 80, clientY: 50 }));
      menu.unmount();
      return translate;
    };
    expect(await open()).not.toBe("0px 0px");
    expect(await open({ "--lg-press-stretch": "none" })).toBe("0px 0px");
    if (fromPoint) document.elementFromPoint = fromPoint;
    else Reflect.deleteProperty(document, "elementFromPoint");
  });
});

describe("refraction and corner shape", () => {
  let boxes: Record<string, DOMRect> = {};
  let frames: FrameRequestCallback[] = [];
  let previousObserver: typeof ResizeObserver;
  let previousFrame = globalThis.requestAnimationFrame;
  let previousCancelFrame = globalThis.cancelAnimationFrame;
  const hosts: HTMLElement[] = [];
  const styles: HTMLStyleElement[] = [];

  const mountInDocument = (component: Parameters<typeof mount>[0]) => {
    const host = document.createElement("div");
    document.body.append(host);
    hosts.push(host);
    return mount(component, { attachTo: host });
  };
  const addStyle = (css: string) => {
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);
    styles.push(style);
  };

  const boxOf = (element: HTMLElement) =>
    element.hasAttribute("data-glisse-backdrop") ? new DOMRect(0, 0, 400, 300) : (boxes[element.dataset.testid ?? ""] ?? new DOMRect(0, 0, 200, 100));

  beforeEach(() => {
    boxes = {};
    frames = [];
    installComputedStyle();
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(CHROME);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return boxOf(this);
    });
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
      return boxOf(this).width;
    });
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
      return boxOf(this).height;
    });
    previousObserver = window.ResizeObserver;
    window.ResizeObserver = class {
      constructor(private callback: () => void) {}
      observe() {
        this.callback();
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    const idle = ((callback: IdleRequestCallback) => {
      callback({ didTimeout: false, timeRemaining: () => 50 });
      return 1;
    }) as typeof window.requestIdleCallback;
    const cancelIdle = (() => {}) as typeof window.cancelIdleCallback;
    globalThis.requestIdleCallback = idle;
    globalThis.cancelIdleCallback = cancelIdle;
    window.requestIdleCallback = idle;
    window.cancelIdleCallback = cancelIdle;
    const raf = ((callback: FrameRequestCallback) => {
      frames.push(callback);
      return frames.length;
    }) as typeof window.requestAnimationFrame;
    const cancelFrame = (() => {}) as typeof window.cancelAnimationFrame;
    globalThis.requestAnimationFrame = raf;
    globalThis.cancelAnimationFrame = cancelFrame;
    window.requestAnimationFrame = raf;
    window.cancelAnimationFrame = cancelFrame;
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,");
  });

  afterEach(() => {
    frames.splice(0).forEach((callback) => callback(performance.now()));
    window.ResizeObserver = previousObserver;
    globalThis.requestAnimationFrame = previousFrame;
    globalThis.cancelAnimationFrame = previousCancelFrame;
    window.requestAnimationFrame = previousFrame;
    window.cancelAnimationFrame = previousCancelFrame;
    globalThis.requestIdleCallback = ((callback: IdleRequestCallback) => {
      callback({ didTimeout: false, timeRemaining: () => 50 });
      return 1;
    }) as typeof globalThis.requestIdleCallback;
    globalThis.cancelIdleCallback = (() => {}) as typeof globalThis.cancelIdleCallback;
    vi.restoreAllMocks();
    hosts.splice(0).forEach((host) => host.remove());
    styles.splice(0).forEach((style) => style.remove());
  });

  const nextFrame = async () => {
    for (let pass = 0; pass < 4; pass++) {
      await Promise.resolve();
      const queued = frames.splice(0);
      if (!queued.length) continue;
      queued.forEach((callback) => callback(performance.now()));
    }
  };

  test("glass whose corners are a squircle's is fitted with a lens of its own", () => {
    boxes = { round: new DOMRect(0, 0, 200, 100), squircle: new DOMRect(0, 0, 200, 100), named: new DOMRect(0, 0, 200, 100) };
    addStyle(".cornered { border-top-left-radius: 24px } .squircle { corner-top-left-shape: superellipse(2) }");
    const Host = defineComponent({
      setup() {
        return () =>
          h("div", [
            h(Glass, { class: "cornered", "data-testid": "round" }),
            h(Glass, { class: "cornered squircle", "data-testid": "squircle" }),
            h(Glass, { class: "cornered squircle", "data-testid": "named" }),
          ]);
      },
    });
    const wrapper = mountInDocument(Host);
    const lens = (id: string) => (wrapper.get(`[data-testid="${id}"]`).element as HTMLElement).style.getPropertyValue("--lg-filter");
    expect(lens("round")).toMatch(/^url\("#/);
    expect(lens("squircle")).toMatch(/^url\("#/);
    expect(lens("squircle")).not.toBe(lens("round"));
    expect(lens("named")).toBe(lens("squircle"));
  });

  test("a segmented control's lifted lens is fitted for its corners' shape too", () => {
    const items = [
      { value: "day", label: "Day" },
      { value: "week", label: "Week" },
    ];
    addStyle(".lg-tab-lens { border-top-left-radius: 14px } .squircle .lg-tab-lens { corner-top-left-shape: superellipse(2) }");
    const Host = defineComponent({
      setup() {
        return () =>
          h("div", [
            h(SegmentedControl, { "aria-label": "Round", items, defaultValue: "day" }),
            h("div", { class: "squircle" }, [h(SegmentedControl, { "aria-label": "Squircle", items, defaultValue: "day" })]),
          ]);
      },
    });
    const wrapper = mountInDocument(Host);
    const [round, squircle] = [...(wrapper.element as HTMLElement).querySelectorAll(".lg-tab-lens")].map((lens) => (lens as HTMLElement).style.getPropertyValue("--lg-filter"));
    expect(round).toMatch(/^url\("#glisse-selection-/);
    expect(squircle).toMatch(/^url\("#glisse-selection-/);
    expect(squircle).not.toBe(round);
  });

  test("under data-glisse-refraction off glass keeps its rim and bends nothing, and bends again once that's on", async () => {
    boxes = { glass: new DOMRect(0, 0, 200, 100) };
    const Host = defineComponent({
      setup() {
        return () => h("div", { "data-glisse-refraction": "off" }, [h(Glass, { "data-testid": "glass" })]);
      },
    });
    const wrapper = mountInDocument(Host);
    const around = wrapper.element as HTMLElement;
    const glass = wrapper.get("[data-testid=glass]").element as HTMLElement;
    expect(glass.style.getPropertyValue("--lg-rim")).toMatch(/^url\("data:image\/png/);
    expect(glass.style.getPropertyValue("--lg-filter")).toBe("");

    around.setAttribute("data-glisse-refraction", "on");
    await nextFrame();
    expect(glass.style.getPropertyValue("--lg-filter")).toMatch(/^url\("#/);

    around.setAttribute("data-glisse-refraction", "off");
    await nextFrame();
    expect(glass.style.getPropertyValue("--lg-filter")).toBe("");
    expect(glass.style.getPropertyValue("--lg-rim")).toMatch(/^url\("data:image\/png/);
  });

  test("flat glass leaves marked content behind it alone, and the nearest setting above it is the one that says", async () => {
    boxes = { flat: new DOMRect(40, 40, 200, 100), bent: new DOMRect(40, 160, 200, 100) };
    const Host = defineComponent({
      setup() {
        return () =>
          h("div", { "data-glisse-refraction": "off" }, [
            h("p", { "data-glisse-backdrop": "" }, "Behind"),
            h(Glass, { "data-testid": "flat" }),
            h("div", { "data-glisse-refraction": "on" }, [h(Glass, { "data-testid": "bent" })]),
          ]);
      },
    });
    const wrapper = mountInDocument(Host);
    const marked = () => wrapper.get("[data-glisse-backdrop]").element as HTMLElement;
    const filterOf = (element: HTMLElement) => {
      const id = /url\("#([^"]+)"\)/.exec(element.style.filter)?.[1];
      return id ? document.getElementById(id) : null;
    };
    expect(filterOf(marked())?.querySelectorAll("feImage")).toHaveLength(3);

    wrapper.get("[data-glisse-refraction='on']").element.setAttribute("data-glisse-refraction", "off");
    await nextFrame();
    expect(filterOf(marked())).toBeNull();
    for (const name of ["flat", "bent"]) {
      expect((wrapper.get(`[data-testid=${name}]`).element as HTMLElement).style.getPropertyValue("--lg-rim")).toMatch(/^url\("data:image\/png/);
    }

    wrapper.element.removeAttribute("data-glisse-refraction");
    await nextFrame();
    expect(filterOf(marked())?.querySelectorAll("feImage")).toHaveLength(3);
  });
});

describe("a flat switch thumb", () => {
  beforeEach(() => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(CHROME);
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({ matches: query.includes("reduce"), media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList,
    );
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(80);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (!/thumb/.test(this.className)) return new DOMRect(0, 0, 80, 40);
      return new DOMRect(10, 4, 50, 32);
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4), width, height }),
      putImageData() {},
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("under data-glisse-refraction off a switch's lifted thumb bends nothing, and bends as before once that's gone", () => {
    const Host = defineComponent({
      setup() {
        return () => h("div", { "data-glisse-refraction": "off" }, [h(Switch, { "aria-label": "Wi-Fi" })]);
      },
    });
    const wrapper = mount(Host);
    const toggle = wrapper.get("button").element as HTMLButtonElement;
    const inset = toggle.querySelector<HTMLElement>(".lg-switch-inset")!;
    const filterOf = (element: HTMLElement) => {
      const id = /url\("#([^"]+)"\)/.exec(element.style.filter)?.[1];
      return id ? document.getElementById(id) : null;
    };
    const reach = () => Number(filterOf(inset)!.querySelector("feDisplacementMap")!.getAttribute("scale"));

    toggle.dispatchEvent(pointer("pointerdown", { clientX: 10, clientY: 12 }));
    expect(reach()).toBe(0);
    toggle.dispatchEvent(pointer("pointercancel"));

    wrapper.element.removeAttribute("data-glisse-refraction");
    toggle.dispatchEvent(pointer("pointerdown", { clientX: 10, clientY: 12 }));
    expect(reach()).toBeGreaterThan(0);
    toggle.dispatchEvent(pointer("pointercancel"));
  });

  test("--lg-off is the switch track colour when the switch is off", () => {
    const wrapper = mount(Switch, { attrs: { "aria-label": "Wi-Fi", style: "--lg-off: #8e8e93" } });
    expect(getComputedStyle(wrapper.get("button").element).getPropertyValue("--lg-off").trim()).toBe("#8e8e93");
  });
});
