/**
 * Small DOM helpers shared by field widgets.
 *
 * @module src/widgets/dom
 */

/**
 * @param {Document} [doc]
 * @returns {Document}
 */
export function resolveDocument(doc) {
  const documentRef = doc ?? globalThis.document;
  if (!documentRef || typeof documentRef.createElement !== 'function') {
    throw new Error('A DOM document is required to render widgets');
  }
  return documentRef;
}

/**
 * @param {Document} doc
 * @param {string} tag
 * @param {Record<string, unknown>} [attrs]
 * @param {Array<Node|string>} [children]
 * @returns {HTMLElement}
 */
export function el(doc, tag, attrs = {}, children = []) {
  const node = doc.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) {
      continue;
    }
    if (key === 'className') {
      node.className = String(value);
      continue;
    }
    if (key === 'textContent') {
      node.textContent = String(value);
      continue;
    }
    if (key === 'dataset' && value && typeof value === 'object') {
      for (const [dataKey, dataValue] of Object.entries(value)) {
        node.dataset[dataKey] = String(dataValue);
      }
      continue;
    }
    if (key in node && key !== 'style' && typeof value !== 'object') {
      try {
        node[key] = value;
        continue;
      } catch {
        // Fall through to setAttribute for read-only DOM properties.
      }
    }
    if (value === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(value));
    }
  }
  for (const child of children) {
    if (child == null) {
      continue;
    }
    node.appendChild(typeof child === 'string' ? doc.createTextNode(child) : child);
  }
  return node;
}

/**
 * Apply min/max/step/length/pattern/required/placeholder attributes.
 *
 * @param {HTMLElement} control
 * @param {import('./resolve.js').ResolvedField} field
 */
export function applyControlConstraints(control, field) {
  const { constraints } = field;
  if (field.required) {
    control.required = true;
    control.setAttribute('aria-required', 'true');
  }
  if (field.placeholder) {
    control.setAttribute('placeholder', field.placeholder);
  }
  if (constraints.minLength !== undefined) {
    control.setAttribute('minlength', String(constraints.minLength));
  }
  if (constraints.maxLength !== undefined) {
    control.setAttribute('maxlength', String(constraints.maxLength));
  }
  if (constraints.pattern !== undefined) {
    control.setAttribute('pattern', String(constraints.pattern));
  }
  if (constraints.min !== undefined) {
    control.setAttribute('min', String(constraints.min));
  }
  if (constraints.max !== undefined) {
    control.setAttribute('max', String(constraints.max));
  }
  if (constraints.step !== undefined) {
    control.setAttribute('step', String(constraints.step));
  } else if (field.dataType === 'integer' && (control.type === 'number' || control.type === 'range')) {
    control.setAttribute('step', '1');
  }

  if (field.readOnly) {
    control.readOnly = true;
    control.setAttribute('aria-readonly', 'true');
  }
  if (field.disabled) {
    control.disabled = true;
  }
}

/**
 * Prevent edits on controls that do not support the HTML `readonly` attribute.
 *
 * @param {HTMLElement} control
 * @param {import('./resolve.js').ResolvedField} field
 */
export function guardReadOnly(control, field) {
  if (!field.readOnly) {
    return;
  }
  const block = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  control.addEventListener('mousedown', block);
  control.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' || event.key === 'Shift') {
      return;
    }
    block(event);
  });
  control.addEventListener('click', block);
}

/**
 * Create a simple observable value holder.
 *
 * @template T
 * @param {T} initial
 */
export function createValueStore(initial) {
  let current = initial;
  /** @type {Set<(value: T) => void>} */
  const listeners = new Set();

  return {
    get() {
      return current;
    },
    /**
     * @param {T} next
     * @param {{ silent?: boolean }} [options]
     */
    set(next, options = {}) {
      current = next;
      if (!options.silent) {
        for (const listener of listeners) {
          listener(current);
        }
      }
    },
    /**
     * @param {(value: T) => void} listener
     * @returns {() => void}
     */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
