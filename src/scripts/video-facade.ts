const idPattern = /^[A-Za-z0-9_-]{11}$/u;

export function embedSrc(id: string): string | null {
  return idPattern.test(id) ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1` : null;
}

export function initVideoFacades(root: ParentNode = document, ownerDocument: Document = document): void {
  root.querySelectorAll<HTMLElement>('.video-facade').forEach((facade) => {
    facade.addEventListener('click', (event) => {
      const click = event as MouseEvent;
      if (click.button !== 0 || click.altKey || click.ctrlKey || click.metaKey || click.shiftKey) return;
      const source = embedSrc(facade.dataset.videoId ?? '');
      if (source === null) return;

      click.preventDefault();
      const frame = ownerDocument.createElement('iframe');
      frame.setAttribute('src', source);
      frame.setAttribute('title', facade.dataset.frameTitle ?? '');
      frame.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture');
      frame.setAttribute('allowfullscreen', '');
      frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      frame.setAttribute('class', 'video-frame');
      facade.replaceWith(frame);
      frame.focus();
    });
  });
}

if (typeof document !== 'undefined') initVideoFacades();
