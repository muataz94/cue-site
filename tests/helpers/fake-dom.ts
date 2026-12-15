// Minimal DOM for the CP UI tests (13o, B100): only what lib/dom.js mount uses, plus finders.
// innerHTML and outerHTML throw, so any HTML-string path fails a test.
export type FakeEvent = { type: string; key: string; defaultPrevented: boolean; preventDefault: () => void };
type Listener = (event: FakeEvent) => void;
type FakeNode = FakeElement | FakeText;

export class FakeText {
  parent: FakeElement | null = null;
  constructor(public data: string) {}
  get textContent(): string { return this.data; }
}

export class FakeElement {
  readonly attributes = new Map<string, string>();
  childNodes: FakeNode[] = [];
  parent: FakeElement | null = null;
  private dirtyValue: string | null = null;
  get value(): string {
    if (this.dirtyValue !== null) return this.dirtyValue;
    if (this.tagName === 'textarea') return this.textContent;
    return this.tagName === 'input' ? this.getAttribute('value') ?? '' : '';
  }
  set value(value: string) { this.dirtyValue = String(value); }
  checked = false;
  namespaceURI: string | null = null;
  private readonly listeners = new Map<string, Listener[]>();
  constructor(readonly tagName: string, readonly ownerDocument: FakeDocument) {}

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, String(value));
    if (name === 'checked') this.checked = true;
  }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  hasAttribute(name: string): boolean { return this.attributes.has(name); }
  removeAttribute(name: string): void { this.attributes.delete(name); }
  append(...nodes: FakeNode[]): void {
    for (const node of nodes) {
      if (node.parent !== null) node.parent.childNodes = node.parent.childNodes.filter((child) => child !== node);
      node.parent = this;
      this.childNodes.push(node);
    }
  }
  replaceChildren(...nodes: FakeNode[]): void {
    for (const child of this.childNodes) child.parent = null;
    this.childNodes = [];
    this.append(...nodes);
  }
  addEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  dispatch(type: string, init: { key?: string } = {}): FakeEvent {
    const event: FakeEvent = { type, key: init.key ?? '', defaultPrevented: false, preventDefault: () => { event.defaultPrevented = true; } };
    for (const listener of this.listeners.get(type) ?? []) listener(event);
    return event;
  }
  focus(): void { this.ownerDocument.activeElement = this; }
  get textContent(): string { return this.childNodes.map((child) => child.textContent).join(''); }
  get children(): FakeElement[] { return this.childNodes.filter((child): child is FakeElement => child instanceof FakeElement); }
  get innerHTML(): string { throw new Error('innerHTML is banned in the CP UI'); }
  set innerHTML(_value: string) { throw new Error('innerHTML is banned in the CP UI'); }
  get outerHTML(): string { throw new Error('outerHTML is banned in the CP UI'); }
  set outerHTML(_value: string) { throw new Error('outerHTML is banned in the CP UI'); }
}

export class FakeDocument {
  activeElement: FakeElement | null = null;
  readonly body: FakeElement;
  constructor() { this.body = new FakeElement('body', this); }
  createElement(tag: string): FakeElement { return new FakeElement(tag.toLowerCase(), this); }
  createElementNS(ns: string, tag: string): FakeElement { const el = new FakeElement(tag, this); el.namespaceURI = ns; return el; }
  createTextNode(text: string): FakeText { return new FakeText(String(text)); }
  getElementById(id: string): FakeElement | null { return elements(this.body).find((element) => element.getAttribute('id') === id) ?? null; }
}

export function elements(root: FakeElement): FakeElement[] {
  return root.children.flatMap((child) => [child, ...elements(child)]);
}
export const byTag = (root: FakeElement, tag: string): FakeElement[] => elements(root).filter((element) => element.tagName === tag);
export const byAttr = (root: FakeElement, name: string, value?: string): FakeElement[] =>
  elements(root).filter((element) => element.hasAttribute(name) && (value === undefined || element.getAttribute(name) === value));
export const byText = (root: FakeElement, text: string): FakeElement[] =>
  elements(root).filter((element) => element.textContent === text);
export function oneByText(root: FakeElement, text: string, tag?: string): FakeElement {
  const found = byText(root, text).filter((element) => tag === undefined || element.tagName === tag);
  const first = found[0];
  if (first === undefined) throw new Error(`no element with text ${JSON.stringify(text)}`);
  return first;
}
export const countElements = (root: FakeElement): number => elements(root).length;
