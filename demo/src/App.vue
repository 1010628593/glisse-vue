<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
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
  ModalClose,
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
  SidebarHeader,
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
  ToolbarTitle,
} from "glisse-vue";
import { mountOriginal } from "./compare-react";

const wallpapers = [
  { id: "ventura", title: "Ventura" },
  { id: "sonoma", title: "Sonoma" },
  { id: "ipad", title: "iPadOS 26" },
  { id: "sky", title: "Sky" },
] as const;
type Paper = (typeof wallpapers)[number]["id"];

const theme = ref<"light" | "dark">(matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
const page = ref(location.hash === "#/compare" ? "compare" : "docs");
const paper = ref<Paper>("sonoma");
const events = ref<string[]>([]);

const wifi = ref(true);
const hidden = ref(true);
const partial = ref(false);
const indeterminate = ref(true);
const volume = ref(42);
const copies = ref(2);
const range = ref("week");
const look = ref("auto");
const city = ref<string | null>(null);
const name = ref("");
const query = ref("");
const tab = ref("home");
const upload = ref(0.4);
const dialogOpen = ref(false);
const modalOpen = ref(false);
const sheetOpen = ref(false);
const project = ref("");
const lensAt = ref({ x: 0, y: 0 });
const lensHeld = ref(false);
const grab = { x: 0, y: 0 };

const note = (message: string) => {
  const time = new Date().toLocaleTimeString("en-GB", { hour12: false });
  events.value = [`${time}  ${message}`, ...events.value].slice(0, 10);
};

watch(theme, (value) => { document.documentElement.dataset.theme = value; }, { immediate: true });

const onHash = () => { page.value = location.hash === "#/compare" ? "compare" : "docs"; };
onMounted(() => addEventListener("hashchange", onHash));
onUnmounted(() => removeEventListener("hashchange", onHash));

const src = computed(() => `/wallpapers/${paper.value}.webp`);
const thumb = (id: Paper) => `/wallpapers/${id}-thumb.webp`;

const lensStyle = computed(() => ({
  width: "150px",
  height: "150px",
  borderRadius: "50%",
  cursor: lensHeld.value ? "grabbing" : "grab",
  touchAction: "none",
  translate: `${lensAt.value.x}px ${lensAt.value.y}px`,
  scale: lensHeld.value ? 1.06 : 1,
  transition: "scale 0.45s cubic-bezier(0.3, 1.4, 0.5, 1)",
  "--lg-glass-depth": 0.55,
  "--lg-glass-bend": 1.7,
  "--lg-glass-dispersion": 1.4,
  "--lg-glass-zoom": lensHeld.value ? 1.45 : 1.29,
  "--lg-blur": "0px",
  "--lg-filter": "saturate(1)",
  "--lg-glass": "rgb(255 255 255 / 0.03)",
  "--lg-rim-shine": lensHeld.value ? 1 : 0.8,
}));

const down = (event: PointerEvent) => {
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  grab.x = event.clientX - lensAt.value.x;
  grab.y = event.clientY - lensAt.value.y;
  lensHeld.value = true;
};
const move = (event: PointerEvent) => {
  if (!(event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId)) return;
  lensAt.value = { x: event.clientX - grab.x, y: event.clientY - grab.y };
};

const original = ref<HTMLElement | null>(null);
let unmountOriginal: (() => void) | undefined;
watch([page, original], () => {
  unmountOriginal?.();
  unmountOriginal = undefined;
  if (page.value === "compare" && original.value) unmountOriginal = mountOriginal(original.value);
}, { flush: "post" });
onUnmounted(() => unmountOriginal?.());

</script>

<template>
  <div class="site">
    <nav class="nav">
      <a class="brand" href="#/">
        <strong>Glisse</strong>
        <span>Vue</span>
      </a>
      <a class="item" href="#/" :aria-current="page === 'docs' ? 'page' : undefined">Components</a>
      <a class="item" href="#/compare" :aria-current="page === 'compare' ? 'page' : undefined">Compare</a>
      <a class="item" href="#glass">Glass</a>
      <a class="item" href="#controls">Controls</a>
      <a class="item" href="#menus">Menus</a>
      <a class="item" href="#overlays">Overlays</a>
      <div class="nav-foot">
        <details class="log">
          <summary>Events</summary>
          <ul>
            <li v-if="events.length === 0">Nothing yet.</li>
            <li v-for="(line, index) in events" :key="index">{{ line }}</li>
          </ul>
        </details>
        <button class="ghost" type="button" @click="theme = theme === 'dark' ? 'light' : 'dark'">
          {{ theme === "dark" ? "Light" : "Dark" }} appearance
        </button>
      </div>
    </nav>

    <main class="page">
      <header class="lede">
        <h1>{{ page === "compare" ? "Original and Vue, on the same picture." : "Liquid Glass, for Vue." }}</h1>
        <p v-if="page === 'docs'">
          The same materials as <a href="https://glisse.kelvinzhang.ca">Glisse</a>: glass that bends a picture, then the controls made from it.
          Styles, springs, and filters are the original ones.
        </p>
        <p v-else>
          Left is this Vue port. Right is the published React package <code>glisse@1.0.2</code>, over the same wallpaper.
          Drag, toggle, and open each side on its own.
        </p>
      </header>

      <template v-if="page === 'docs'">
        <section id="glass" class="section">
          <h2>Glass</h2>
          <p class="note">A lens over a picture. Drag it. Depth, bend, dispersion, and zoom are the same custom properties as the original. <code>--lg-corner-shape</code> follows the corner, and <code>data-glisse-refraction="off"</code> leaves the rim and skips the bend.</p>
          <figure class="preview">
            <div class="preview-bar">
              <span>{{ wallpapers.find((item) => item.id === paper)?.title }}</span>
              <div class="swatches">
                <button v-for="item in wallpapers" :key="item.id" type="button" :aria-pressed="paper === item.id" :aria-label="item.title" :style="{ backgroundImage: `url(${thumb(item.id)})` }" @click="paper = item.id" />
              </div>
            </div>
            <div class="preview-stage" style="min-height: 420px" data-theme="dark">
              <img class="backdrop" data-glisse-backdrop alt="" :src="src" />
              <Glass :style="lensStyle" @pointerdown="down" @pointermove="move" @pointerup="lensHeld = false" @pointercancel="lensHeld = false" />
            </div>
          </figure>
          <figure class="preview">
            <div class="preview-bar"><span>Regular, clear, and the glass controls are made of</span></div>
            <div class="preview-stage" data-theme="dark">
              <img class="backdrop" data-glisse-backdrop alt="" :src="src" />
              <div class="preview-content">
                <Glass variant="regular" interactive style="border-radius: 22px; padding: 14px 16px; width: 148px">
                  <strong>Regular</strong>
                  <div class="card-copy">Frosted</div>
                </Glass>
                <Glass variant="clear" interactive style="border-radius: 22px; padding: 14px 16px; width: 148px">
                  <strong>Clear</strong>
                  <div class="card-copy">See-through</div>
                </Glass>
                <Glass interactive style="border-radius: 22px; padding: 14px 16px; width: 148px">
                  <strong>Default</strong>
                  <div class="card-copy">For controls</div>
                </Glass>
              </div>
            </div>
          </figure>
          <figure class="preview">
            <div class="preview-bar"><span>Squircle corners, a still press, and flat glass</span></div>
            <div class="preview-stage" data-theme="dark">
              <img class="backdrop" data-glisse-backdrop alt="" :src="src" />
              <div class="preview-content">
                <Glass interactive style="border-radius: 28px; padding: 14px 16px; width: 160px; --lg-corner-shape: squircle">
                  <strong>Squircle</strong>
                  <div class="card-copy">corner-shape</div>
                </Glass>
                <Glass data-glisse-refraction="off" style="border-radius: 22px; padding: 14px 16px; width: 160px">
                  <strong>Flat</strong>
                  <div class="card-copy">Rim, no bend</div>
                </Glass>
                <Button style="--lg-press-stretch: none">Still</Button>
                <Switch v-model:checked="wifi" aria-label="Wi-Fi" style="--lg-off: #8e8e93" />
              </div>
            </div>
          </figure>
        </section>

        <section id="controls" class="section">
          <h2>Controls</h2>
          <p class="note">Filled, glass, destructive, tint, icon, loading, and disabled. The switch thumb and the slider thumb lift into the same lenses as the original.</p>
          <figure class="preview">
            <div class="preview-bar"><span>Buttons, switch, slider, segments</span></div>
            <div class="preview-stage" data-theme="dark">
              <img class="backdrop" data-glisse-backdrop alt="" :src="src" />
              <div class="preview-content">
                <Button @click="note('button glass')">Continue</Button>
                <Button variant="filled" @click="note('button filled')">Save</Button>
                <Button destructive @click="note('button destructive')">Delete</Button>
                <Button variant="filled" tint="#ff2d55">Order</Button>
                <Button aria-label="Add"><template #icon><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 3v10M3 8h10" /></svg></template></Button>
                <Button loading>Saving</Button>
                <Button disabled>Disabled</Button>
                <Switch v-model:checked="wifi" aria-label="Wi-Fi" @checked-change="(value) => note(`switch ${value}`)" />
                <Slider v-model:value="volume" aria-label="Volume" style="width: 220px" @value-change="(value) => note(`slider ${value}`)" />
                <SegmentedControl v-model:value="range" aria-label="Range" :items="[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]" @value-change="(value) => note(`segment ${value}`)" />
              </div>
            </div>
          </figure>
          <figure class="preview">
            <div class="preview-bar"><span>Fields, over the plain page</span></div>
            <div class="preview-stage" style="background: var(--subtle); color: var(--fg); min-height: 220px">
              <div class="preview-content" style="color: var(--fg)">
                <div class="stack">
                  <label class="note"><Checkbox v-model:checked="hidden" @checked-change="(v) => note(`checkbox ${v}`)" /> Show hidden files</label>
                  <label class="note"><Checkbox :checked="partial" :indeterminate="indeterminate" @checked-change="(v) => { partial = v; indeterminate = false; note(`mixed ${v}`) }" /> Some files</label>
                  <Stepper v-model:value="copies" aria-label="Copies" :min="1" :max="10" @value-change="(v) => note(`stepper ${v}`)" />
                  <RadioGroup v-model:value="look" aria-label="Appearance" :items="[{ value: 'auto', label: 'Automatic' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark', disabled: true }]" />
                  <Select aria-label="Appearance" :items="[{ value: 'auto', label: 'Automatic' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark', disabled: true }]" @value-change="(v) => note(`select ${v}`)" />
                  <Input v-model:value="name" aria-label="Name" placeholder="Name" clearable />
                  <SearchField v-model:value="query" aria-label="Search" />
                  <Combobox v-model:value="city" aria-label="City" :items="[{ value: 'Lisbon' }, { value: 'Paris' }, { value: 'Kyoto' }]" @value-change="(v) => note(`city ${v}`)" />
                </div>
              </div>
            </div>
          </figure>
          <figure class="preview">
            <div class="preview-bar"><span>Tab bar and toolbar</span></div>
            <div class="preview-stage" data-theme="dark">
              <img class="backdrop" data-glisse-backdrop alt="" :src="src" />
              <div class="preview-content" style="flex-direction: column">
                <TabBar v-model:value="tab" :items="[{ value: 'home', label: 'Home' }, { value: 'search', label: 'Search' }, { value: 'library', label: 'Library' }]" @value-change="(v) => note(`tab ${v}`)" />
                <Toolbar aria-label="Library" :items="[[{ label: 'Back' }, { label: 'Forward' }], 'spacer']" />
                <ToolbarTitle title="Library" subtitle="24 albums" />
              </div>
            </div>
          </figure>
        </section>

        <section id="menus" class="section">
          <h2>Menus</h2>
          <p class="note">The menu grows out of its button. The context menu opens where you right-click.</p>
          <figure class="preview">
            <div class="preview-bar"><span>Menu and context menu</span></div>
            <div class="preview-stage" data-theme="dark">
              <img class="backdrop" data-glisse-backdrop alt="" :src="src" />
              <div class="preview-content">
                <Menu aria-label="More" :items="[{ label: 'Rename', onSelect: () => note('menu Rename') }, { label: 'Duplicate' }, 'separator', { label: 'Delete', destructive: true, onSelect: () => note('menu Delete') }]" />
                <ContextMenu aria-label="Photo" :items="[{ label: 'Copy', onSelect: () => note('context Copy') }, { label: 'Share' }]">
                  <Glass style="border-radius: 18px; padding: 22px 28px">Right-click</Glass>
                </ContextMenu>
              </div>
            </div>
          </figure>
        </section>

        <section id="overlays" class="section">
          <h2>Overlays</h2>
          <p class="note">Dialog, modal, and sheet use the same springs and the native dialog top layer.</p>
          <div class="preview-content" style="justify-content: flex-start; padding-left: 0">
            <Button @click="dialogOpen = true; note('dialog open')">Delete notes</Button>
            <Button variant="filled" @click="modalOpen = true; note('modal open')">New project</Button>
            <Button @click="sheetOpen = true; note('sheet open')">Share</Button>
            <Progress aria-label="Uploading" :value="upload" style="width: 180px" />
            <Spinner />
          </div>
          <Dialog v-model:open="dialogOpen" title="Delete notes?" description="You can’t undo this action." @open-change="(v) => note(`dialog ${v ? 'open' : 'closed'}`)">
            <template #actions>
              <Button @click="dialogOpen = false">Cancel</Button>
              <Button destructive @click="dialogOpen = false">Delete</Button>
            </template>
          </Dialog>
          <Modal v-model:open="modalOpen" size="md" @open-change="(v) => note(`modal ${v ? 'open' : 'closed'}`)">
            <ModalHeader>
              <ModalTitle>New project</ModalTitle>
              <ModalClose />
            </ModalHeader>
            <ModalBody>
              <Input v-model:value="project" aria-label="Project name" placeholder="Project name" />
            </ModalBody>
            <ModalFooter>
              <ModalClose>Cancel</ModalClose>
              <Button variant="filled" @click="modalOpen = false">Create</Button>
            </ModalFooter>
          </Modal>
          <Sheet v-model:open="sheetOpen" aria-label="Share" title="Share" close-button :snap-points="[0.42, 0.86]" @open-change="(v) => note(`sheet ${v ? 'open' : 'closed'}`)">
            <p>Send a link, or copy it.</p>
          </Sheet>

          <h2 style="margin-top: 28px">Sidebar</h2>
          <p class="note">A window, not a picture: the sidebar is the same glass as on macOS.</p>
          <div class="window">
            <SidebarProvider :breakpoint="520">
              <Sidebar collapsible="icon" default-value="inbox">
                <SidebarHeader><SidebarTrigger /> Mail</SidebarHeader>
                <SidebarContent>
                  <SidebarMenu>
                    <SidebarMenuItem><SidebarMenuButton value="inbox">Inbox</SidebarMenuButton></SidebarMenuItem>
                    <SidebarMenuItem><SidebarMenuButton value="sent">Sent</SidebarMenuButton></SidebarMenuItem>
                  </SidebarMenu>
                </SidebarContent>
              </Sidebar>
              <SidebarInset>
                <ScrollArea :bar="8" style="height: 320px">
                  <p v-for="n in 8" :key="n" style="margin: 0; padding: 12px 16px">Message {{ n }}</p>
                </ScrollArea>
              </SidebarInset>
            </SidebarProvider>
          </div>
        </section>
      </template>

      <section v-else class="section">
        <figure class="preview">
          <div class="preview-bar">
            <span>Same wallpaper, same props</span>
            <div class="swatches">
              <button v-for="item in wallpapers" :key="item.id" type="button" :aria-pressed="paper === item.id" :aria-label="item.title" :style="{ backgroundImage: `url(${thumb(item.id)})` }" @click="paper = item.id" />
            </div>
          </div>
          <div class="preview-stage compare-stage" data-theme="dark" style="min-height: 640px; display: block">
            <img class="backdrop" data-glisse-backdrop alt="" :src="src" />
            <div class="compare-split">
              <div class="compare-col">
                <p class="tag">Vue</p>
                <div class="vue-pair">
                  <div class="row">
                    <Glass variant="regular" style="border-radius: 22px; padding: 14px 16px; width: 148px"><strong>Regular</strong><div class="pair-note">Frosted</div></Glass>
                    <Glass variant="clear" interactive style="border-radius: 22px; padding: 14px 16px; width: 148px"><strong>Clear</strong><div class="pair-note">See-through</div></Glass>
                    <Glass style="width: 132px; height: 132px; border-radius: 50%; display: grid; place-items: center; --lg-glass-depth: 0.55; --lg-glass-bend: 1.7; --lg-glass-dispersion: 1.4; --lg-glass-zoom: 1.29; --lg-blur: 0px; --lg-filter: saturate(1); --lg-glass: rgb(255 255 255 / 0.03)">Lens</Glass>
                  </div>
                  <div class="row">
                    <Button>Continue</Button>
                    <Button variant="filled">Save</Button>
                    <Button destructive>Delete</Button>
                    <Switch v-model:checked="wifi" aria-label="Wi-Fi" />
                  </div>
                  <div class="row">
                    <Glass style="border-radius: 28px; padding: 14px 16px; width: 148px; --lg-corner-shape: squircle"><strong>Squircle</strong></Glass>
                    <Glass data-glisse-refraction="off" style="border-radius: 22px; padding: 14px 16px; width: 148px"><strong>Flat</strong></Glass>
                    <Button style="--lg-press-stretch: none">Still</Button>
                    <Switch v-model:checked="wifi" aria-label="Off colour" style="--lg-off: #8e8e93" />
                  </div>
                  <Slider v-model:value="volume" aria-label="Volume" />
                  <SegmentedControl v-model:value="range" aria-label="Range" :items="[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]" />
                  <Menu aria-label="More" :items="[{ label: 'Rename' }, { label: 'Duplicate' }, 'separator', { label: 'Delete', destructive: true }]" />
                </div>
              </div>
              <div class="compare-col">
                <p class="tag">Original</p>
                <div ref="original" />
              </div>
            </div>
          </div>
        </figure>
      </section>
    </main>
  </div>
</template>
