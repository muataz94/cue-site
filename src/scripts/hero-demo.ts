type TimerHandle = ReturnType<typeof setTimeout>;

interface DemoRuntime {
  matchMedia(query: string): { matches: boolean };
  setTimeout(callback: () => void, delay: number): TimerHandle;
  clearTimeout(handle: TimerHandle): void;
}

export function initHeroDemo(root: ParentNode = document, runtime: DemoRuntime = window): void {
  const reduced = runtime.matchMedia('(prefers-reduced-motion: reduce)').matches;

  root.querySelectorAll<HTMLElement>('[data-hero-demo]').forEach((demo) => {
    const panels = Array.from(demo.querySelectorAll<HTMLElement>('[data-demo-panel]'));
    const buttons = Array.from(demo.querySelectorAll<HTMLButtonElement>('[data-demo-index]'));
    const picker = demo.querySelector<HTMLElement>('.demo-picker');
    const live = panels.map((panel) => panel.querySelector<HTMLElement>('.demo-live'));
    const prompts = live.map((element) => element?.textContent ?? '');
    let timer: TimerHandle | null = null;

    if (panels.length === 0) return;

    const start = (index: number) => {
      if (!Number.isInteger(index) || index < 0 || index >= panels.length) return;
      if (timer !== null) runtime.clearTimeout(timer);
      timer = null;
      panels.forEach((panel, panelIndex) => { panel.hidden = panelIndex !== index; });
      buttons.forEach((button, buttonIndex) => button.setAttribute('aria-pressed', String(buttonIndex === index)));

      const target = live[index];
      const prompt = prompts[index];
      if (target === null || target === undefined) return;
      if (reduced || prompt.length === 0) {
        target.textContent = prompt;
        return;
      }

      const steps = Math.min(20, prompt.length);
      let step = 0;
      target.textContent = '';
      const tick = () => {
        step += 1;
        target.textContent = prompt.slice(0, Math.ceil((prompt.length * step) / steps));
        if (step < steps) timer = runtime.setTimeout(tick, 100);
        else timer = null;
      };
      timer = runtime.setTimeout(tick, 100);
    };

    buttons.forEach((button) => {
      button.addEventListener('click', () => start(Number(button.dataset.demoIndex)));
    });
    if (picker !== null) picker.hidden = false;
    start(0);
  });
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') initHeroDemo();
