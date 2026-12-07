import { createElement, useState, type CSSProperties, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Button, Glass, Menu, SegmentedControl, Slider, Switch } from "glisse";

const card: CSSProperties = {
  borderRadius: 22,
  padding: "14px 16px",
  width: 148,
  textAlign: "start",
};

const lens: CSSProperties = {
  width: 132,
  height: 132,
  borderRadius: "50%",
  display: "grid",
  placeItems: "center",
  "--lg-glass-depth": 0.55,
  "--lg-glass-bend": 1.7,
  "--lg-glass-dispersion": 1.4,
  "--lg-glass-zoom": 1.29,
  "--lg-blur": "0px",
  "--lg-glass": "rgb(255 255 255 / 0.03)",
} as CSSProperties;

function Original() {
  const [on, setOn] = useState(true);
  const [volume, setVolume] = useState(42);
  const [range, setRange] = useState("week");
  return createElement(
    "div",
    { className: "pair" },
    createElement("div", { className: "pair-row" },
      createElement(Glass, { variant: "regular", style: card }, createElement("strong", null, "Regular"), createElement("div", { className: "pair-note" }, "Frosted")),
      createElement(Glass, { variant: "clear", interactive: true, style: card }, createElement("strong", null, "Clear"), createElement("div", { className: "pair-note" }, "See-through")),
      createElement(Glass, { style: lens }, "Lens"),
    ),
    createElement("div", { className: "pair-row" },
      createElement(Button, null, "Continue"),
      createElement(Button, { variant: "filled" }, "Save"),
      createElement(Button, { destructive: true }, "Delete"),
      createElement(Switch, { "aria-label": "Wi-Fi", checked: on, onCheckedChange: setOn }),
    ),
    createElement("div", { className: "pair-row" },
      createElement(Glass, { style: { ...card, borderRadius: 28, "--lg-corner-shape": "squircle" } as CSSProperties }, createElement("strong", null, "Squircle")),
      createElement("div", { "data-glisse-refraction": "off", style: { display: "contents" } }, createElement(Glass, { style: card }, createElement("strong", null, "Flat"))),
      createElement(Button, { style: { "--lg-press-stretch": "none" } as CSSProperties }, "Still"),
      createElement(Switch, { "aria-label": "Off colour", checked: on, onCheckedChange: setOn, style: { "--lg-off": "#8e8e93" } as CSSProperties }),
    ),
    createElement(Slider, { "aria-label": "Volume", value: volume, onValueChange: setVolume }),
    createElement(SegmentedControl, {
      "aria-label": "Range",
      items: [
        { value: "day", label: "Day" },
        { value: "week", label: "Week" },
        { value: "month", label: "Month" },
      ],
      value: range,
      onValueChange: setRange,
    }),
    createElement(Menu, {
      "aria-label": "More",
      items: [{ label: "Rename" }, { label: "Duplicate" }, "separator", { label: "Delete", destructive: true }],
    }),
  );
}

export function mountOriginal(host: HTMLElement): () => void {
  const root: Root = createRoot(host);
  root.render(createElement(Original) as ReactNode);
  return () => root.unmount();
}
