# Glisse Vue

A Vue 3 port of [Glisse](https://github.com/0kzh/glisse) by Kelvin Zhang: Apple’s Liquid Glass for the web. Filters, shaders, and the stylesheet are the original material. Props stay props, callbacks become emits, and children become slots.

## Install

Vue 3.5 or newer is required (`useId`).

```bash
npm install glisse-vue
```

Importing the package inserts its stylesheet. For the first server-rendered paint, also import the stylesheet yourself:

```ts
import "glisse-vue/styles.css";
import { Button, Switch } from "glisse-vue";
```

## Example

```vue
<script setup lang="ts">
import { ref } from "vue";
import { Button, Switch } from "glisse-vue";

const wifi = ref(true);
</script>

<template>
  <Switch v-model:checked="wifi" aria-label="Wi-Fi" />
  <Button variant="filled">Continue</Button>
</template>
```

```vue
<Slider v-model:value="volume" aria-label="Volume" />
<SegmentedControl
  v-model:value="range"
  aria-label="Range"
  :items="[
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
  ]"
/>
```

Glass needs something behind it. Mark that content with `data-glisse-backdrop`. Theme with the `--lg-*` custom properties from the original project (`--lg-fill`, `--lg-glass`, `--lg-blur`, and the rest). `--lg-corner-shape` follows CSS `corner-shape` (`squircle`, or another superellipse), and the rim and the bend follow that edge. `--lg-press-stretch: none` keeps pressed glass its shape and place under a drag. `--lg-off` sets a switch's track when it is off. `data-glisse-refraction="off"` on the glass or an ancestor turns the bend off and leaves the rim; `"on"`, or removing the attribute, turns the bend back on. Force appearance with `data-theme="light"` or `data-theme="dark"` on an ancestor.

## How the API differs from React Glisse

| React (`glisse`) | Vue (`glisse-vue`) |
| --- | --- |
| `onValueChange`, `onCheckedChange`, `onOpenChange` | `v-model:value`, `v-model:checked`, `v-model:open`. The same updates are also emitted as `valueChange`, `checkedChange`, and `openChange`. |
| `children` | The default slot. `icon`, `title`, `actions`, `footer`, and `trailing` are slots of the same name, and still accept a prop when you pass a vnode or string. |
| `className` | `class` |
| `SidebarMenuButton` `render={<Link />}` | `as` (a component or tag) and `href` |
| `TabBar` `link={Link}` | `link` is still the component used for tabs that have an `href` |
| A ref is the DOM node | A template ref is the component instance. On a single root, the element is `$el`. `Slider`’s root is the track; the range input is inside it. `ScrollArea`’s root is the frame; the scrolling view is `.lg-scroll-view`. |
| `useSidebar()` returns plain state | The same fields are getters. Read them during render. |

Item actions stay `onSelect` on the item object. There is no `onChange`.

## Components

`Glass`, `Button`, `Switch`, `Checkbox`, `Slider`, `Stepper`, `SegmentedControl`, `RadioGroup`, `Select`, `Combobox`, `Input`, `SearchField`, `TabBar`, `Toolbar`, `ToolbarTitle`, `ScrollArea`, `Sidebar` and its parts, `Menu`, `ContextMenu`, `Dialog`, `Modal` and its parts, `Sheet`, `Progress`, `Spinner`.

## Develop

```bash
npm test
npm run build
npm run dev
```

`npm run dev` serves the docs against this repo’s source. `#/compare` renders this port beside the original React package. That package is a dev dependency of this repo and is not published with `glisse-vue`.

This port last synced upstream glisse@1.0.2 plus commits through `91ea5e93786588b57c952ba28add1a4192caecc0` (2026-12-01).

## License

MIT. Copyright (c) 2026 Kelvin Zhang for the original [Glisse](https://github.com/0kzh/glisse) library. This port includes that work and is distributed under the same license. See [LICENSE](LICENSE).
