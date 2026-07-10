import { Item } from "@/src/api";

type InventoryListener = (item: Item) => void;

const listeners = new Set<InventoryListener>();

export function emitInventoryItem(item: Item) {
  listeners.forEach((listener) => listener(item));
}

export function subscribeInventoryItems(listener: InventoryListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
