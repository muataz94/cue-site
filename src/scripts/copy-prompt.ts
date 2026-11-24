// Copy button for the prompt page. The button ships `hidden` and is revealed here, so
// without JavaScript there is no dead control and the prompt stays selectable text.
// Writes only `textContent`, `hidden` and `dataset`; never touches the prompt element.

type ClipboardLike = { writeText(text: string): Promise<void> } | undefined;

const RESET_MS = 2000;

export async function copyText(text: string, clipboard: ClipboardLike): Promise<boolean> {
  if (clipboard == null || typeof clipboard.writeText !== 'function') return false;
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function initCopyButtons(root: ParentNode = document): void {
  root.querySelectorAll<HTMLButtonElement>('button[data-copy-target]').forEach((button) => {
    const targetId = button.dataset.copyTarget ?? '';
    const target = targetId === '' ? null : document.getElementById(targetId);
    if (target === null) return;
    const status = button.parentElement?.querySelector<HTMLElement>('.copy-status') ?? null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let latest = 0;

    const clearTimer = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };
    const show = (text: string) => {
      if (status !== null) status.textContent = text;
    };

    button.hidden = false;
    button.addEventListener('click', async () => {
      latest += 1;
      const click = latest;
      clearTimer();
      delete button.dataset.state;
      show('');
      const copied = await copyText(target.textContent ?? '', globalThis.navigator?.clipboard);
      if (click !== latest) return;
      clearTimer();
      if (copied) {
        button.dataset.state = 'copied';
        show(button.dataset.copied ?? '');
        timer = setTimeout(() => {
          timer = null;
          delete button.dataset.state;
          show('');
        }, RESET_MS);
        return;
      }
      show(button.dataset.failed ?? '');
      globalThis.getSelection?.()?.selectAllChildren(target);
    });
  });
}

if (typeof document !== 'undefined') initCopyButtons();
