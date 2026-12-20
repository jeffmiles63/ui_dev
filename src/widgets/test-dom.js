/**
 * Minimal DOM used by widget tests in Node. It implements the subset of
 * `document` and element APIs that the field renderer calls.
 *
 * @module src/widgets/test-dom
 */

let nextId = 1;

class MiniEvent {
  /**
   * @param {string} type
   * @param {Record<string, unknown>} [init]
   */
  constructor(type, init = {}) {
    this.type = type;
    this.key = init.key;
    this.defaultPrevented = false;
    this.cancelBubble = false;
    this.target = null;
    this.currentTarget = null;
  }

  preventDefault() {
    this.defaultPrevented = true;
  }

  stopPropagation() {
    this.cancelBubble = true;
  }
}

class MiniClassList {
  /** @param {MiniElement} element */
  constructor(element) {
    this.element = element;
  }

  get tokens() {
    return this.element.className.split(/\s+/).filter(Boolean);
  }

  set tokens(values) {
    this.element.className = values.join(' ');
  }

  /** @param {string} name */
  contains(name) {
    return this.tokens.includes(name);
  }

  /** @param {...string} names */
  add(...names) {
    const tokens = new Set(this.tokens);
    for (const name of names) {
      tokens.add(name);
    }
    this.tokens = [...tokens];
  }

  /** @param {...string} names */
  remove(...names) {
    this.tokens = this.tokens.filter((token) => !names.includes(token));
  }

  /**
   * @param {string} name
   * @param {boolean} [force]
   */
  toggle(name, force) {
    const shouldAdd = force === undefined ? !this.contains(name) : Boolean(force);
    if (shouldAdd) {
      this.add(name);
    } else {
      this.remove(name);
    }
    return shouldAdd;
  }
}

class MiniNode {
  /**
   * @param {MiniDocument} ownerDocument
   * @param {number} nodeType
   * @param {string} nodeName
   */
  constructor(ownerDocument, nodeType, nodeName) {
    this.ownerDocument = ownerDocument;
    this.nodeType = nodeType;
    this.nodeName = nodeName;
    this.parentNode = null;
    this.childNodes = [];
  }

  get firstChild() {
    return this.childNodes[0] ?? null;
  }

  /**
   * @param {MiniNode} child
   * @returns {MiniNode}
   */
  appendChild(child) {
    if (child.parentNode) {
      child.parentNode.removeChild(child);
    }
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }

  /**
   * @param {MiniNode} child
   * @returns {MiniNode}
   */
  removeChild(child) {
    const index = this.childNodes.indexOf(child);
    if (index === -1) {
      throw new Error('Node is not a child');
    }
    this.childNodes.splice(index, 1);
    child.parentNode = null;
    return child;
  }

  /** @param {...(MiniNode|string)} nodes */
  append(...nodes) {
    for (const node of nodes) {
      this.appendChild(typeof node === 'string' ? this.ownerDocument.createTextNode(node) : node);
    }
  }

  replaceChildren(...nodes) {
    for (const child of [...this.childNodes]) {
      this.removeChild(child);
    }
    this.append(...nodes);
  }

  remove() {
    this.parentNode?.removeChild(this);
  }
}

class MiniText extends MiniNode {
  /**
   * @param {MiniDocument} ownerDocument
   * @param {string} data
   */
  constructor(ownerDocument, data) {
    super(ownerDocument, 3, '#text');
    this.data = String(data);
  }

  get textContent() {
    return this.data;
  }

  set textContent(value) {
    this.data = String(value);
  }
}

class MiniElement extends MiniNode {
  /**
   * @param {MiniDocument} ownerDocument
   * @param {string} tagName
   */
  constructor(ownerDocument, tagName) {
    super(ownerDocument, 1, tagName.toUpperCase());
    this.tagName = tagName.toUpperCase();
    this.attributes = new Map();
    this.style = {};
    this.dataset = {};
    this.classList = new MiniClassList(this);
    this.listeners = new Map();
    this._value = '';
    this._checked = false;
    this._selected = false;
    this._disabled = false;
    this._readOnly = false;
    this._required = false;
    this._hidden = false;
    this._id = '';
    this._className = '';
    this._htmlFor = '';
    this.uid = nextId;
    nextId += 1;
  }

  get id() {
    return this._id;
  }

  set id(value) {
    this._id = String(value);
    this.attributes.set('id', this._id);
    this.ownerDocument.indexId(this);
  }

  get className() {
    return this._className;
  }

  set className(value) {
    this._className = String(value);
    this.attributes.set('class', this._className);
  }

  get htmlFor() {
    return this._htmlFor;
  }

  set htmlFor(value) {
    this._htmlFor = String(value);
    this.attributes.set('for', this._htmlFor);
  }

  get hidden() {
    return this._hidden;
  }

  set hidden(value) {
    this._hidden = Boolean(value);
    if (this._hidden) {
      this.attributes.set('hidden', '');
    } else {
      this.attributes.delete('hidden');
    }
  }

  get disabled() {
    return this._disabled;
  }

  set disabled(value) {
    this._disabled = Boolean(value);
    if (this._disabled) {
      this.attributes.set('disabled', '');
    } else {
      this.attributes.delete('disabled');
    }
  }

  get readOnly() {
    return this._readOnly;
  }

  set readOnly(value) {
    this._readOnly = Boolean(value);
    if (this._readOnly) {
      this.attributes.set('readonly', '');
    } else {
      this.attributes.delete('readonly');
    }
  }

  get required() {
    return this._required;
  }

  set required(value) {
    this._required = Boolean(value);
    if (this._required) {
      this.attributes.set('required', '');
    } else {
      this.attributes.delete('required');
    }
  }

  get type() {
    return this.getAttribute('type') ?? (this.tagName === 'BUTTON' ? 'submit' : 'text');
  }

  set type(value) {
    this.setAttribute('type', String(value));
  }

  get name() {
    return this.getAttribute('name') ?? '';
  }

  set name(value) {
    this.setAttribute('name', String(value));
  }

  get value() {
    if (this.tagName === 'SELECT') {
      const selected = this.options.find((option) => option.selected);
      return selected ? selected.value : (this.options[0]?.value ?? '');
    }
    return this._value;
  }

  set value(next) {
    const text = next == null ? '' : String(next);
    if (this.tagName === 'SELECT') {
      for (const option of this.options) {
        option.selected = option.value === text;
      }
      return;
    }
    this._value = text;
  }

  get checked() {
    return this._checked;
  }

  set checked(value) {
    this._checked = Boolean(value);
  }

  get selected() {
    return this._selected;
  }

  set selected(value) {
    this._selected = Boolean(value);
  }

  get options() {
    return this.tagName === 'SELECT'
      ? this.childNodes.filter((child) => child.tagName === 'OPTION')
      : [];
  }

  get textContent() {
    return this.childNodes.map((child) => child.textContent).join('');
  }

  set textContent(value) {
    this.replaceChildren();
    if (value !== '' && value != null) {
      this.appendChild(this.ownerDocument.createTextNode(String(value)));
    }
  }

  /**
   * @param {string} name
   * @param {string} value
   */
  setAttribute(name, value) {
    const key = String(name);
    const text = String(value);
    this.attributes.set(key, text);
    if (key === 'id') {
      this.id = text;
    } else if (key === 'class') {
      this._className = text;
    } else if (key === 'for') {
      this._htmlFor = text;
    } else if (key === 'hidden') {
      this._hidden = true;
    } else if (key === 'disabled') {
      this._disabled = true;
    } else if (key === 'readonly') {
      this._readOnly = true;
    } else if (key === 'required') {
      this._required = true;
    } else if (key === 'value' && this.tagName !== 'SELECT') {
      this._value = text;
    } else if (key.startsWith('data-')) {
      this.dataset[toDatasetKey(key.slice(5))] = text;
    }
  }

  /**
   * @param {string} name
   * @returns {string|null}
   */
  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }

  /**
   * @param {string} name
   * @returns {boolean}
   */
  hasAttribute(name) {
    return this.attributes.has(name);
  }

  /** @param {string} name */
  removeAttribute(name) {
    this.attributes.delete(name);
    if (name === 'hidden') this._hidden = false;
    if (name === 'disabled') this._disabled = false;
    if (name === 'readonly') this._readOnly = false;
    if (name === 'required') this._required = false;
    if (name === 'id') this._id = '';
  }

  /**
   * @param {string} type
   * @param {(event: MiniEvent) => void} listener
   */
  addEventListener(type, listener) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type).add(listener);
  }

  /**
   * @param {string} type
   * @param {(event: MiniEvent) => void} listener
   */
  removeEventListener(type, listener) {
    this.listeners.get(type)?.delete(listener);
  }

  /**
   * @param {MiniEvent|string} event
   * @returns {boolean}
   */
  dispatchEvent(event) {
    const evt = typeof event === 'string' ? new MiniEvent(event) : event;
    evt.target = this;
    let node = this;
    while (node) {
      evt.currentTarget = node;
      for (const listener of node.listeners?.get(evt.type) ?? []) {
        listener.call(node, evt);
      }
      if (evt.cancelBubble) {
        break;
      }
      node = node.parentNode;
    }
    return !evt.defaultPrevented;
  }

  /**
   * @param {string} selector
   * @returns {MiniElement|null}
   */
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  /**
   * @param {string} selector
   * @returns {MiniElement[]}
   */
  querySelectorAll(selector) {
    /** @type {MiniElement[]} */
    const matches = [];
    walk(this, (node) => {
      if (node !== this && node.nodeType === 1 && matchesSelector(node, selector)) {
        matches.push(node);
      }
    });
    return matches;
  }

  focus() {}
}

class MiniDocument {
  constructor() {
    this.ids = new Map();
    this.body = this.createElement('body');
    this.documentElement = this.createElement('html');
    this.documentElement.appendChild(this.body);
  }

  /** @param {string} tag */
  createElement(tag) {
    return new MiniElement(this, tag);
  }

  /** @param {string} data */
  createTextNode(data) {
    return new MiniText(this, data);
  }

  /** @param {MiniElement} element */
  indexId(element) {
    if (element.id) {
      this.ids.set(element.id, element);
    }
  }

  /** @param {string} id */
  getElementById(id) {
    return this.ids.get(id) ?? this.body.querySelector(`#${id}`);
  }

  /**
   * @param {string} selector
   * @returns {MiniElement|null}
   */
  querySelector(selector) {
    return this.body.querySelector(selector);
  }
}

/**
 * @returns {MiniDocument}
 */
export function createTestDocument() {
  return new MiniDocument();
}

/**
 * @param {MiniNode} node
 * @param {(node: MiniNode) => void} visit
 */
function walk(node, visit) {
  visit(node);
  for (const child of node.childNodes) {
    walk(child, visit);
  }
}

/**
 * @param {MiniElement} element
 * @param {string} selector
 * @returns {boolean}
 */
function matchesSelector(element, selector) {
  const parts = selector.trim().split(/\s+/);
  const last = parts[parts.length - 1];
  if (last.startsWith('#')) {
    return element.id === last.slice(1);
  }
  if (last.startsWith('.')) {
    return element.classList.contains(last.slice(1));
  }
  const attrMatch = last.match(/^([a-z0-9-]+)?\[([a-z0-9-]+)(?:=["']?([^"'\]]+)["']?)?\]$/i);
  if (attrMatch) {
    const [, tag, attr, value] = attrMatch;
    if (tag && element.tagName !== tag.toUpperCase()) {
      return false;
    }
    if (!element.hasAttribute(attr) && element[attr] === undefined) {
      return false;
    }
    if (value === undefined) {
      return true;
    }
    return String(element.getAttribute(attr) ?? element[attr] ?? '') === value;
  }
  return element.tagName === last.toUpperCase();
}

/**
 * @param {string} value
 * @returns {string}
 */
function toDatasetKey(value) {
  return value.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

export { MiniEvent };
