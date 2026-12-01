import type { Slot, VNodeChild } from "vue";

/** A named slot wins over the same content passed as a prop. */
export function slotOrProp(slot: Slot | undefined, prop: VNodeChild | undefined): VNodeChild {
  if (slot) {
    const nodes = slot();
    if (nodes.length) return nodes;
  }
  return prop;
}
