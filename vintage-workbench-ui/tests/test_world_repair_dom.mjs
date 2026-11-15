// Minimal DOM double for repair UI lifecycle tests. Not browser/layout evidence.
export class RepairTestElement {
  constructor(document, tag = 'div') {
    this.ownerDocument = document; this.tagName = tag.toUpperCase(); this.children = [];
    this.parentNode = null; this.attrs = {}; this.listeners = {}; this.dataset = {};
    this.hidden = false; this.disabled = false; this.textContent = ''; this.className = '';
    this.value = ''; this.files = []; this.style = {}; this.tabIndex = -1;
    this.classList = {
      contains: name => this.className.split(/\s+/).includes(name),
      add: name => { if (!this.classList.contains(name)) this.className += ' ' + name; },
      remove: name => { this.className = this.className.split(/\s+/).filter(value => value !== name).join(' '); },
      toggle: (name, force) => { const add = force ?? !this.classList.contains(name); this.classList[add ? 'add' : 'remove'](name); return add; },
    };
  }
  append(...nodes) { for (const node of nodes) { this.children.push(node); node.parentNode = this; } }
  replaceChildren(...nodes) { for (const child of this.children) child.parentNode = null; this.children = []; this.append(...nodes); }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(node => node !== this); this.parentNode = null; }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  getAttribute(name) { return this.attrs[name] ?? null; }
  removeAttribute(name) { delete this.attrs[name]; }
  addEventListener(type, handler) { (this.listeners[type] ??= []).push(handler); }
  removeEventListener(type, handler) { this.listeners[type] = (this.listeners[type] || []).filter(value => value !== handler); }
  dispatchEvent(event) { for (const handler of this.listeners[event.type] || []) handler(event); return !event.defaultPrevented; }
  fire(type, fields = {}) {
    const event = { type, target: this, prevented: false, preventDefault() { this.prevented = true; }, ...fields };
    const promises = (this.listeners[type] || []).map(handler => handler(event));
    return Object.assign(Promise.all(promises), { event });
  }
  focus() { this.ownerDocument.activeElement = this; for (const handler of this.listeners.focus || []) handler({ target: this }); }
  click() { return this.fire('click'); }
  getContext() { return null; }
  querySelectorAll(selector) { return allNodes(this).slice(1).filter(node => selector.startsWith('.') ? node.classList.contains(selector.slice(1)) : selector.startsWith('#') ? node.id === selector.slice(1) : node.tagName === selector.toUpperCase()); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  set innerHTML(_value) { throw new Error('Repair UI must not insert untrusted HTML'); }
}
export function createRepairTestDocument() {
  const document = {
    activeElement: null,
    createElement(tag) { return new RepairTestElement(document, tag); },
    createElementNS(namespace, tag) { const node = this.createElement(tag); node.namespaceURI = namespace; return node; },
    createTextNode(text) { const node = this.createElement('text'); node.textContent = text; return node; },
  };
  return document;
}
export function allNodes(root) { return [root, ...root.children.flatMap(allNodes)]; }
export function visible(node) { for (let current = node; current; current = current.parentNode) if (current.hidden) return false; return true; }
export function byText(root, text) { return allNodes(root).find(node => node.textContent === text); }
export function byClass(root, name) { return allNodes(root).find(node => node.classList.contains(name)); }
export function deferred() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
export async function flush() { for (let index = 0; index < 20; index++) await Promise.resolve(); }
