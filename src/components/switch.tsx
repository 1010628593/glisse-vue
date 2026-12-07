import { defineComponent, onMounted, onScopeDispose, ref, watch, watchEffect } from "vue";

import { mergeClass, mergeStyle, restAttrs } from "../internal/attrs";
import { useControllable } from "../internal/controllable";
import { held } from "../internal/hold";
import { boxUnits, createLens, liftAhead, quiet, understudy, unseen, type LensOptions } from "../internal/lens";
import { createOpticLens, drawsGlass, type Optic } from "../internal/optics";
import { kindOf, rehearsing, type Rehearsal } from "../internal/refraction";
import { createSpring, type Spring } from "../internal/spring";

const TRAVEL = 57.9 * (26 / 67);
const unit = (value: number) => Math.min(1, Math.max(0, value));

const LENS: LensOptions = {
  strength: 0.45,
  strengthProperty: "--lg-switch-bend",
  dispersion: 1,
  depth: 2,
  dome: 6,
  splay: 0.4,
};

const OPTIC: Optic["tune"] = { depth: 0.35, bend: 0.6, dispersion: 0.5, blur: 1, zoom: 0.8, saturate: 1.45, rim: 0.9 };

const STEPS = 20;

function rehearse(el: HTMLButtonElement, travel: () => number, busy: () => boolean): Rehearsal {
  let copy: HTMLElement | null = null;
  let lens: ReturnType<typeof createLens> | null = null;
  let frame = 0;
  const end = () => {
    cancelAnimationFrame(frame);
    lens?.destroy();
    copy?.remove();
    lens = copy = null;
  };
  const run = (done: (drew?: boolean) => void) => {
    if (quiet() || busy() || unseen(el)) return done();
    copy = understudy(el);
    const part = (selector: string) => copy!.querySelector<HTMLElement>(selector)!;
    const thumb = part(".lg-switch-thumb");
    const face = part(".lg-thumb-face");
    lens = createLens(thumb, part(".lg-switch-inset"), LENS, part(".lg-switch-bed"));
    let step = 0;
    frame = requestAnimationFrame(function next() {
      if (step === STEPS) {
        end();
        return done(true);
      }
      const amount = ++step / STEPS;
      thumb.style.transform = `translate(${amount * travel()}px, -50%) scale(${0.65 + 0.25 * amount})`;
      face.style.opacity = String(1 - 0.85 * amount);
      copy!.style.setProperty("--lg-lift", String(amount));
      lens!.setActive(true);
      lens!.update();
      frame = requestAnimationFrame(next);
    });
  };
  return rehearsing(run, end, () => kindOf(el, el.querySelector(".lg-switch-thumb")!), el);
}

export const Switch = defineComponent({
  name: "Switch",
  inheritAttrs: false,
  props: {
    checked: { type: Boolean as () => boolean | undefined, default: undefined },
    defaultChecked: { type: Boolean, default: false },
    disabled: Boolean,
  },
  emits: ["checkedChange", "update:checked"],
  setup(props, { attrs, emit }) {
    const root = ref<HTMLButtonElement | null>(null);
    const bedRef = ref<HTMLSpanElement | null>(null);
    const trackRef = ref<HTMLSpanElement | null>(null);
    const insetRef = ref<HTMLSpanElement | null>(null);
    const fillRef = ref<HTMLSpanElement | null>(null);
    const insetFillRef = ref<HTMLSpanElement | null>(null);
    const thumbRef = ref<HTMLSpanElement | null>(null);
    const faceRef = ref<HTMLSpanElement | null>(null);
    const [checked, setChecked] = useControllable(
      () => props.checked,
      props.defaultChecked,
      (next: boolean) => {
        emit("update:checked", next);
        emit("checkedChange", next);
      },
    );
    const latest = ref({ checked: checked.value, setChecked, travel: TRAVEL });
    const springs = ref<{ position: Spring; color: Spring } | null>(null);
    const rehearsal = ref<Rehearsal | null>(null);

    watchEffect(() => {
      latest.value = { checked: checked.value, setChecked, travel: TRAVEL };
      springs.value?.position.set(checked.value ? 1 : 0);
      springs.value?.color.set(checked.value ? 1 : 0);
    });

    onMounted(() => {
      const el = root.value!;
      const fills = [fillRef.value!, insetFillRef.value!];
      const thumb = thumbRef.value!;
      const face = faceRef.value!;
      const filtered = () => createLens(thumb, insetRef.value!, LENS, bedRef.value!);
      const drawn = boxUnits() && drawsGlass();
      const lens = drawn
        ? createOpticLens(thumb, null, LENS, {
            layers: () => [trackRef.value!, fillRef.value!],
            replaces: bedRef.value!,
            tune: OPTIC,
            instead: filtered,
          })
        : filtered();
      let x = 0;
      let scale = 0.65;
      const paint = () => {
        thumb.style.transform = `translate(${x}px, -50%) scale(${scale})`;
        lens.update();
      };

      const initial = latest.value.checked ? 1 : 0;
      const position = createSpring(initial, 1000, 80, (value) => {
        x = value * latest.value.travel;
        paint();
      });
      const color = createSpring(initial, 1000, 80, (value) => {
        for (const fill of fills) fill.style.opacity = String(unit(value));
      });
      const lift = createSpring(0, 2000, 80, (value) => {
        scale = 0.65 + 0.25 * value;
        face.style.opacity = String(1 - 0.85 * unit(value));
        el.style.setProperty("--lg-lift", String(unit(value)));
        lens.setActive(value > 0.01);
        paint();
      });
      springs.value = { position, color };
      position.paint();
      color.paint();
      lift.paint();

      let gesture: { id: number; x: number; y: number; from: number; moved: boolean; at: number; box: DOMRect; scale: number } | null = null;
      let ignoreClick = false;
      const busy = () => !!gesture || el.disabled;
      const ready = drawn
        ? liftAhead((amount) => lift.set(amount, true), busy)
        : (rehearsal.value = rehearse(el, () => latest.value.travel, busy));

      const sync = () => {
        position.set(latest.value.checked ? 1 : 0);
        color.set(latest.value.checked ? 1 : 0);
      };

      const settle = (next?: boolean) => {
        const old = gesture;
        gesture = null;
        lift.set(0);
        if (old && el.hasPointerCapture(old.id)) el.releasePointerCapture(old.id);
        if (next === undefined || next === latest.value.checked) return sync();
        latest.value.setChecked(next);
        requestAnimationFrame(sync);
      };

      const down = (event: PointerEvent) => {
        if (!event.isPrimary || event.button !== 0 || el.disabled) return;
        event.preventDefault();
        ignoreClick = false;
        const box = el.getBoundingClientRect();
        gesture = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          from: latest.value.checked ? 1 : 0,
          moved: false,
          at: performance.now(),
          box,
          scale: el.offsetWidth && box.width ? box.width / el.offsetWidth : 1,
        };
        el.setPointerCapture(event.pointerId);
        lift.set(1);
      };

      const move = (event: PointerEvent) => {
        if (event.pointerId !== gesture?.id) return;
        const dx = (event.clientX - gesture.x) / gesture.scale;
        const dy = Math.abs(event.clientY - gesture.y);
        if (!held(gesture.at, gesture.moved) && dy > 10 && dy > Math.abs(dx) + 4) {
          ignoreClick = true;
          return settle();
        }
        if (!gesture.moved && Math.abs(dx) < 4) return;
        gesture.moved = true;
        const value = gesture.from + dx / latest.value.travel;
        const overshoot = value < 0 ? value : value > 1 ? value - 1 : 0;
        position.set(unit(value) + overshoot / 22);
        color.set(value > 0.5 ? 1 : 0);
      };

      const up = (event: PointerEvent) => {
        if (event.pointerId !== gesture?.id) return;
        ignoreClick = true;
        const { from, x: origin, moved, box, scale: shown } = gesture;
        const value = from + (event.clientX - origin) / shown / latest.value.travel;
        const near = event.clientY >= box.top - 24 && event.clientY <= box.bottom + 24;
        settle(moved ? value > 0.5 : near ? !latest.value.checked : undefined);
      };

      const keep = (event: TouchEvent) => {
        if (gesture && event.cancelable && held(gesture.at, gesture.moved)) event.preventDefault();
      };

      const cancel = () => {
        if (!gesture) return;
        ignoreClick = true;
        settle();
      };

      const click = () => {
        if (ignoreClick) ignoreClick = false;
        else if (!el.disabled) latest.value.setChecked(!latest.value.checked);
      };

      el.addEventListener("pointerdown", down);
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", cancel);
      el.addEventListener("lostpointercapture", cancel);
      el.addEventListener("touchmove", keep, { passive: false });
      el.addEventListener("click", click);
      stop = () => {
        springs.value = null;
        rehearsal.value = null;
        ready();
        [position, color, lift].forEach((spring) => spring.stop());
        lens.destroy();
        el.removeEventListener("pointerdown", down);
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerup", up);
        el.removeEventListener("pointercancel", cancel);
        el.removeEventListener("lostpointercapture", cancel);
        el.removeEventListener("touchmove", keep);
        el.removeEventListener("click", click);
      };
    });
    let stop: (() => void) | undefined;
    onScopeDispose(() => stop?.());

    watch(
      () => props.disabled,
      (disabled) => {
        if (!disabled) rehearsal.value?.retry();
      },
    );

    return () => (
      <button
        {...restAttrs(attrs)}
        ref={root}
        type="button"
        role="switch"
        aria-checked={checked.value}
        disabled={props.disabled || undefined}
        class={mergeClass(attrs, "lg-switch")}
        style={mergeStyle(attrs)}
      >
        <span ref={bedRef} class="lg-switch-bed" aria-hidden="true">
          <span ref={trackRef} class="lg-switch-track">
            <span ref={fillRef} class="lg-switch-fill" />
          </span>
        </span>
        <span ref={insetRef} class="lg-switch-bed lg-switch-inset" aria-hidden="true">
          <span class="lg-switch-track">
            <span ref={insetFillRef} class="lg-switch-fill" />
          </span>
        </span>
        <span ref={thumbRef} class="lg-switch-thumb" aria-hidden="true">
          <span ref={faceRef} class="lg-thumb-face" />
        </span>
      </button>
    );
  },
});
