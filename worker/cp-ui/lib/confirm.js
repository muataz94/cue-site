// @ts-check
// Two-press confirm for destructive actions (13o P10): the second press must come within 4000 ms.

export const CONFIRM_MS = 4000;

/**
 * @template T
 * @param {{ label: string, armedLabel: string, timers: { set(fn: () => void, ms: number): T, clear(handle: T): void },
 *   onConfirm: () => void, onChange?: (label: string) => void }} options
 */
export function createConfirm(options) {
  /** @type {{ handle: T } | null} */
  let armed = null;
  const change = () => { if (options.onChange !== undefined) options.onChange(armed === null ? options.label : options.armedLabel); };
  const disarm = () => {
    if (armed === null) return;
    options.timers.clear(armed.handle);
    armed = null;
    change();
  };
  return {
    press() {
      if (armed !== null) {
        disarm();
        options.onConfirm();
        return;
      }
      armed = { handle: options.timers.set(() => { armed = null; change(); }, CONFIRM_MS) };
      change();
    },
    cancel: disarm,
    label: () => (armed === null ? options.label : options.armedLabel),
    armed: () => armed !== null,
  };
}
