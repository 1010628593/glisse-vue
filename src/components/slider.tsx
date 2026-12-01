import { defineComponent, onMounted, onScopeDispose, ref, watch, type CSSProperties, type PropType } from "vue";

import { mergeClass, restAttrs } from "../internal/attrs";
import { useControllable } from "../internal/controllable";
import { useLayout } from "../internal/layout";
import { createLens, quiet, understudy, unseen, type Lens, type LensOptions } from "../internal/lens";
import { createOpticLens, drawsGlass, drawsWhole, type Optic } from "../internal/optics";
import { findBackdrop, kindOf, onBackdropChange, rehearsing, type Rehearsal } from "../internal/refraction";
import { createSpring } from "../internal/spring";

const LENS: LensOptions = {
  strength: 0.75,
  strengthProperty: "--lg-slider-bend",
  dispersion: 0.65,
  depth: 2,
  dome: 5,
  splay: 0.5,
};

const OPTIC: Optic["tune"] = { depth: 0.3, bend: 2.6, dispersion: -0.4, blur: 0.3, zoom: 1.08, rim: 0.9 };

interface Parts {
  thumb: HTMLElement;
  bed: HTMLElement;
  magnified: HTMLElement;
  track: HTMLElement;
  fill: HTMLElement;
}

function lensOf({ thumb, bed, magnified, track, fill }: Parts, behind: ReturnType<typeof findBackdrop>): Lens {
  const filtered = () => createLens(thumb, magnified, LENS, bed);
  if (!drawsGlass()) return filtered();
  return createOpticLens(thumb, behind && drawsWhole(behind) ? behind : null, LENS, {
    layers: () => [track, fill],
    replaces: bed,
    tune: OPTIC,
    instead: filtered,
  });
}

const STEPS = 20;

function rehearse(root: HTMLElement, busy: () => boolean): Rehearsal {
  let copy: HTMLElement | null = null;
  let lens: Lens | null = null;
  let frame = 0;
  const end = () => {
    cancelAnimationFrame(frame);
    lens?.destroy();
    copy?.remove();
    lens = copy = null;
  };
  const run = (done: (drew?: boolean) => void) => {
    if (quiet() || busy() || unseen(root)) return done();
    copy = understudy(root);
    for (const drawn of copy.querySelectorAll(".lg-drawn")) drawn.remove();
    const part = (selector: string) => copy!.querySelector<HTMLElement>(selector)!;
    const thumb = part(".lg-slider-thumb");
    const face = part(".lg-thumb-face");
    lens = lensOf(
      {
        thumb,
        bed: part(".lg-slider-bed:not(.lg-slider-magnified)"),
        magnified: part(".lg-slider-magnified"),
        track: part(".lg-slider-magnified .lg-slider-track"),
        fill: part(".lg-slider-magnified .lg-slider-fill"),
      },
      findBackdrop(root),
    );
    const clear = drawsGlass() ? 0.95 : 0.85;
    let step = 0;
    frame = requestAnimationFrame(function next() {
      if (step === STEPS) {
        end();
        return done(true);
      }
      const amount = ++step / STEPS;
      thumb.style.scale = String(0.6 + 0.4 * amount);
      copy!.style.setProperty("--lg-lift", String(amount));
      face.style.opacity = String(1 - clear * amount);
      lens!.setActive(true);
      lens!.update();
      frame = requestAnimationFrame(next);
    });
  };
  return rehearsing(run, end, () => kindOf(root, root.querySelector(".lg-slider-thumb")!), root);
}

export const Slider = defineComponent({
  name: "Slider",
  inheritAttrs: false,
  props: {
    value: { type: Number as PropType<number | undefined>, default: undefined },
    defaultValue: Number as PropType<number>,
    min: { type: Number, default: 0 },
    max: { type: Number, default: 100 },
    step: { type: Number, default: 1 },
    disabled: Boolean,
  },
  emits: ["valueChange", "update:value"],
  setup(props, { attrs, emit }) {
    const rootRef = ref<HTMLDivElement | null>(null);
    const inputRef = ref<HTMLInputElement | null>(null);
    const bedRef = ref<HTMLSpanElement | null>(null);
    const trackRef = ref<HTMLSpanElement | null>(null);
    const fillRef = ref<HTMLSpanElement | null>(null);
    const magnifiedRef = ref<HTMLSpanElement | null>(null);
    const thumbRef = ref<HTMLSpanElement | null>(null);
    const lensRef = ref<Lens | null>(null);
    const faceRef = ref<HTMLSpanElement | null>(null);
    const rehearsal = ref<Rehearsal | null>(null);
    const [value, setValue] = useControllable(
      () => props.value,
      props.defaultValue ?? props.min,
      (next: number) => {
        emit("update:value", next);
        emit("valueChange", next);
      },
    );

    let stop: (() => void) | undefined;
    onMounted(() => {
      const input = inputRef.value!;
      const thumb = thumbRef.value!;
      const face = faceRef.value!;
      const root = rootRef.value!;
      const drawn = drawsGlass();
      const parts = { thumb, bed: bedRef.value!, magnified: magnifiedRef.value!, track: trackRef.value!, fill: fillRef.value! };
      let behind = findBackdrop(root);
      let lens = (lensRef.value = lensOf(parts, behind));
      let active = false;
      const stopFinding = onBackdropChange(() => {
        const found = findBackdrop(root);
        if (!drawn || found === behind) return;
        behind = found;
        lens.destroy();
        lens = lensRef.value = lensOf(parts, behind);
        lens.setActive(active);
        lens.update();
      });
      const lift = createSpring(0, 2000, 80, (amount) => {
        const lifted = Math.min(1, Math.max(0, amount));
        thumb.style.scale = String(0.6 + 0.4 * amount);
        root.style.setProperty("--lg-lift", String(lifted));
        face.style.opacity = String(1 - (drawn ? 0.95 : 0.85) * lifted);
        lens.setActive((active = amount > 0.01));
        lens.update();
      });

      let holding = false;
      const hold = () => {
        if (input.disabled) return;
        holding = true;
        lift.set(1);
      };
      const release = () => {
        holding = false;
        lift.set(0);
      };
      const ready = (rehearsal.value = rehearse(root, () => holding || input.disabled));
      const ends = ["pointerup", "pointercancel", "lostpointercapture", "blur"] as const;

      input.addEventListener("pointerdown", hold);
      ends.forEach((type) => input.addEventListener(type, release));
      window.addEventListener("pointerup", release);
      stop = () => {
        lift.stop();
        rehearsal.value = null;
        ready();
        stopFinding();
        lens.destroy();
        lensRef.value = null;
        input.removeEventListener("pointerdown", hold);
        ends.forEach((type) => input.removeEventListener(type, release));
        window.removeEventListener("pointerup", release);
      };
    });
    onScopeDispose(() => stop?.());

    watch(
      () => props.disabled,
      (disabled) => {
        if (!disabled) rehearsal.value?.retry();
      },
    );

    const progress = () => (props.max > props.min ? Math.min(1, Math.max(0, (value.value - props.min) / (props.max - props.min))) : 0);
    useLayout(() => {
      lensRef.value?.update();
    }, [() => progress()]);

    return () => (
      <div
        ref={rootRef}
        class={mergeClass(attrs, "lg-slider")}
        style={{ ...(typeof attrs.style === "object" && attrs.style ? attrs.style : {}), "--lg-progress": progress() } as CSSProperties}
      >
        <span ref={bedRef} class="lg-slider-bed" aria-hidden="true">
          <span class="lg-slider-track">
            <span class="lg-slider-fill" />
          </span>
        </span>
        <span ref={magnifiedRef} class="lg-slider-bed lg-slider-magnified" aria-hidden="true">
          <span ref={trackRef} class="lg-slider-track">
            <span ref={fillRef} class="lg-slider-fill" />
          </span>
        </span>
        <span ref={thumbRef} class="lg-slider-thumb" aria-hidden="true">
          <span ref={faceRef} class="lg-thumb-face" />
        </span>
        <input
          {...restAttrs(attrs)}
          ref={inputRef}
          type="range"
          min={props.min}
          max={props.max}
          step={props.step}
          value={value.value}
          disabled={props.disabled || undefined}
          onInput={(event: Event) => {
            const input = event.target as HTMLInputElement;
            setValue(input.valueAsNumber);
            if (props.value !== undefined) input.value = String(props.value);
          }}
        />
      </div>
    );
  },
});
