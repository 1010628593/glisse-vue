import { defineComponent, onMounted, ref, watch, type PropType } from "vue";

import { mergeClass, restAttrs } from "../internal/attrs";
import { useControllable } from "../internal/controllable";

export const Checkbox = defineComponent({
  name: "Checkbox",
  inheritAttrs: false,
  props: {
    checked: { type: Boolean as PropType<boolean | undefined>, default: undefined },
    defaultChecked: { type: Boolean, default: false },
    /** Neither on nor off: some of what it stands for is on. */
    indeterminate: Boolean,
  },
  emits: ["checkedChange", "update:checked"],
  setup(props, { attrs, emit }) {
    const el = ref<HTMLInputElement | null>(null);
    const [checked, setChecked] = useControllable(
      () => props.checked,
      props.defaultChecked,
      (next: boolean) => {
        emit("update:checked", next);
        emit("checkedChange", next);
      },
    );
    const mark = () => {
      if (el.value) el.value.indeterminate = props.indeterminate;
    };
    onMounted(mark);
    watch(() => props.indeterminate, mark);
    return () => (
      <input
        {...restAttrs(attrs)}
        ref={el}
        type="checkbox"
        class={mergeClass(attrs, "lg-checkbox")}
        checked={checked.value}
        onChange={(event: Event) => {
          const input = event.target as HTMLInputElement;
          setChecked(input.checked);
          // Controlled: the box only moves when the parent accepts the change.
          if (props.checked !== undefined) {
            input.checked = props.checked;
            input.indeterminate = props.indeterminate;
          }
        }}
      />
    );
  },
});
