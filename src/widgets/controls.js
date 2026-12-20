/**
 * Accessible browser controls for every widget in `WIDGETS_BY_TYPE`.
 *
 * @module src/widgets/controls
 */

import { applyControlConstraints, createValueStore, el, guardReadOnly, resolveDocument } from './dom.js';
import {
  coerceFieldValue,
  emptyValueForType,
  parseControlValue,
  toDateTimeLocalValue,
  valueToControlString,
} from './values.js';

/**
 * @typedef {object} ControlInstance
 * @property {HTMLElement} element Root node that contains the interactive control.
 * @property {HTMLElement} input Primary focusable control.
 * @property {() => unknown} getValue
 * @property {(value: unknown) => void} setValue
 * @property {(listener: (value: unknown) => void) => () => void} subscribe
 * @property {() => void} destroy
 */

/**
 * Create the control that matches `field.widget`.
 *
 * @param {import('./resolve.js').ResolvedField} field
 * @param {{ document?: Document }} [options]
 * @returns {ControlInstance}
 */
export function createControl(field, options = {}) {
  const doc = resolveDocument(options.document);
  switch (field.widget) {
    case 'textarea':
    case 'json':
      return createTextareaControl(doc, field);
    case 'password':
      return createInputControl(doc, field, 'password');
    case 'email':
      return createInputControl(doc, field, 'email');
    case 'url':
      return createInputControl(doc, field, 'url');
    case 'number':
      return createInputControl(doc, field, 'number');
    case 'slider':
      return createSliderControl(doc, field);
    case 'toggle':
      return createBooleanControl(doc, field, 'toggle');
    case 'checkbox':
      return createBooleanControl(doc, field, 'checkbox');
    case 'datepicker':
      return createInputControl(doc, field, 'date');
    case 'datetimepicker':
      return createInputControl(doc, field, 'datetime-local');
    case 'select':
      return createSelectControl(doc, field);
    case 'radio':
      return createRadioControl(doc, field);
    case 'tags':
      return createTagsControl(doc, field);
    case 'text':
    default:
      return createInputControl(doc, field, field.dataType === 'email' ? 'email' : field.dataType === 'url' ? 'url' : 'text');
  }
}

/**
 * @param {Document} doc
 * @param {import('./resolve.js').ResolvedField} field
 * @param {string} type
 * @returns {ControlInstance}
 */
function createInputControl(doc, field, type) {
  const input = el(doc, 'input', {
    id: controlId(field),
    className: 'df-control',
    type,
    name: field.key,
    autocomplete: type === 'password' ? 'new-password' : undefined,
  });
  applyControlConstraints(input, field);
  if (type === 'datetime-local' && field.constraints.min) {
    input.setAttribute('min', toDateTimeLocalValue(field.constraints.min));
  }
  if (type === 'datetime-local' && field.constraints.max) {
    input.setAttribute('max', toDateTimeLocalValue(field.constraints.max));
  }

  const store = createValueStore(emptyValueForType(field.dataType));
  const read = () => {
    const parsed = parseControlValue(field.dataType, input.value, field.constraints);
    return parsed.value;
  };
  const write = (value) => {
    const coerced = coerceFieldValue(field.dataType, value, field.constraints);
    const typed = coerced.ok ? coerced.value : value;
    input.value = field.dataType === 'datetime'
      ? toDateTimeLocalValue(typed)
      : valueToControlString(field.dataType, typed);
    store.set(typed, { silent: true });
  };

  const emit = () => store.set(read());
  input.addEventListener('input', emit);
  input.addEventListener('change', emit);

  write(field.defaultValue);
  return finishControl(wrapAdornments(doc, field, input), input, store, write, read);
}

/**
 * @param {Document} doc
 * @param {import('./resolve.js').ResolvedField} field
 * @returns {ControlInstance}
 */
function createTextareaControl(doc, field) {
  const textarea = el(doc, 'textarea', {
    id: controlId(field),
    className: field.widget === 'json' ? 'df-control df-control-json' : 'df-control',
    name: field.key,
    rows: field.widget === 'json' ? 8 : 4,
    spellcheck: field.widget === 'json' ? false : undefined,
  });
  applyControlConstraints(textarea, field);

  const store = createValueStore(emptyValueForType(field.dataType));
  const read = () => parseControlValue(field.dataType, textarea.value, field.constraints).value;
  const write = (value) => {
    const coerced = coerceFieldValue(field.dataType, value, field.constraints);
    const typed = coerced.ok ? coerced.value : value;
    textarea.value = valueToControlString(
      field.widget === 'json' || field.dataType === 'json' || field.dataType === 'array'
        ? field.dataType === 'array' ? 'array' : 'json'
        : field.dataType,
      typed,
    );
    store.set(typed, { silent: true });
  };
  const emit = () => store.set(read());
  textarea.addEventListener('input', emit);
  textarea.addEventListener('change', emit);
  write(field.defaultValue);
  return finishControl(wrapAdornments(doc, field, textarea), textarea, store, write, read);
}

/**
 * @param {Document} doc
 * @param {import('./resolve.js').ResolvedField} field
 * @returns {ControlInstance}
 */
function createSliderControl(doc, field) {
  const min = field.constraints.min ?? 0;
  const max = field.constraints.max ?? 100;
  const step = field.constraints.step ?? (field.dataType === 'integer' ? 1 : 1);
  const input = el(doc, 'input', {
    id: controlId(field),
    className: 'df-control df-slider',
    type: 'range',
    name: field.key,
    min,
    max,
    step,
  });
  applyControlConstraints(input, field);
  const output = el(doc, 'output', {
    className: 'df-slider-value',
    htmlFor: controlId(field),
  });
  const row = el(doc, 'div', { className: 'df-slider-row' }, [input, output]);

  const store = createValueStore(emptyValueForType(field.dataType));
  const format = (value) => {
    if (value === null || value === undefined || value === '') {
      return '—';
    }
    return field.suffix ? `${value} ${field.suffix}` : String(value);
  };
  const read = () => parseControlValue(field.dataType, input.value, field.constraints).value;
  const write = (value) => {
    const coerced = coerceFieldValue(field.dataType, value ?? min, field.constraints);
    const typed = coerced.ok && coerced.value !== null ? coerced.value : min;
    input.value = String(typed);
    output.textContent = format(typed);
    store.set(typed, { silent: true });
  };
  const emit = () => {
    const typed = read();
    output.textContent = format(typed);
    store.set(typed);
  };
  input.addEventListener('input', emit);
  input.addEventListener('change', emit);
  write(field.defaultValue ?? min);
  return finishControl(wrapAdornments(doc, field, row, { skipSuffix: true }), input, store, write, read);
}

/**
 * @param {Document} doc
 * @param {import('./resolve.js').ResolvedField} field
 * @param {'toggle'|'checkbox'} kind
 * @returns {ControlInstance}
 */
function createBooleanControl(doc, field, kind) {
  const input = el(doc, 'input', {
    id: controlId(field),
    className: kind === 'toggle' ? 'df-toggle-input' : 'df-checkbox-input',
    type: 'checkbox',
    name: field.key,
    role: kind === 'toggle' ? 'switch' : undefined,
  });
  applyControlConstraints(input, field);
  guardReadOnly(input, field);

  const visual = kind === 'toggle'
    ? el(doc, 'span', { className: 'df-toggle-track', 'aria-hidden': 'true' }, [
        el(doc, 'span', { className: 'df-toggle-thumb' }),
      ])
    : null;
  const label = el(doc, 'label', {
    className: kind === 'toggle' ? 'df-toggle' : 'df-checkbox',
    htmlFor: controlId(field),
  }, visual ? [input, visual] : [input]);

  const store = createValueStore(false);
  const syncAria = () => {
    if (kind === 'toggle') {
      input.setAttribute('aria-checked', input.checked ? 'true' : 'false');
    }
  };
  const read = () => Boolean(input.checked);
  const write = (value) => {
    const coerced = coerceFieldValue('boolean', value ?? false);
    input.checked = Boolean(coerced.ok ? coerced.value : value);
    syncAria();
    store.set(input.checked, { silent: true });
  };
  input.addEventListener('change', () => {
    if (field.readOnly) {
      input.checked = Boolean(store.get());
      syncAria();
      return;
    }
    syncAria();
    store.set(read());
  });
  write(field.defaultValue ?? false);
  return finishControl(label, input, store, write, read);
}

/**
 * @param {Document} doc
 * @param {import('./resolve.js').ResolvedField} field
 * @returns {ControlInstance}
 */
function createSelectControl(doc, field) {
  const select = el(doc, 'select', {
    id: controlId(field),
    className: 'df-control',
    name: field.key,
  });
  applyControlConstraints(select, field);
  guardReadOnly(select, field);

  if (!field.required) {
    select.appendChild(el(doc, 'option', { value: '', textContent: field.placeholder || 'Select…' }));
  }
  for (const option of field.options) {
    select.appendChild(el(doc, 'option', { value: option.value, textContent: option.label }));
  }

  const store = createValueStore(emptyValueForType('enum'));
  const read = () => (select.value === '' ? null : select.value);
  const write = (value) => {
    const next = value == null ? '' : String(value);
    select.value = next;
    store.set(read(), { silent: true });
  };
  select.addEventListener('change', () => store.set(read()));
  write(field.defaultValue);
  return finishControl(select, select, store, write, read);
}

/**
 * @param {Document} doc
 * @param {import('./resolve.js').ResolvedField} field
 * @returns {ControlInstance}
 */
function createRadioControl(doc, field) {
  const group = el(doc, 'div', {
    className: 'df-radio-group',
    role: 'radiogroup',
    'aria-labelledby': `${controlId(field)}-label`,
  });
  /** @type {HTMLInputElement[]} */
  const radios = [];
  for (const option of field.options) {
    const id = `${controlId(field)}-${option.value}`;
    const input = el(doc, 'input', {
      id,
      type: 'radio',
      name: field.key,
      value: option.value,
      className: 'df-radio-input',
    });
    applyControlConstraints(input, field);
    guardReadOnly(input, field);
    const label = el(doc, 'label', { className: 'df-radio', htmlFor: id }, [
      input,
      el(doc, 'span', { textContent: option.label }),
    ]);
    group.appendChild(label);
    radios.push(input);
  }

  const store = createValueStore(emptyValueForType('enum'));
  const read = () => radios.find((radio) => radio.checked)?.value ?? null;
  const write = (value) => {
    const next = value == null ? '' : String(value);
    for (const radio of radios) {
      radio.checked = radio.value === next;
    }
    store.set(read(), { silent: true });
  };
  for (const radio of radios) {
    radio.addEventListener('change', () => store.set(read()));
  }
  write(field.defaultValue);
  const primary = radios[0] ?? group;
  return finishControl(group, primary, store, write, read);
}

/**
 * @param {Document} doc
 * @param {import('./resolve.js').ResolvedField} field
 * @returns {ControlInstance}
 */
function createTagsControl(doc, field) {
  const list = el(doc, 'ul', { className: 'df-tags-list', 'aria-label': `${field.label} values` });
  const input = el(doc, 'input', {
    id: controlId(field),
    className: 'df-control df-tags-input',
    type: 'text',
    name: `${field.key}_draft`,
    placeholder: field.placeholder || 'Add a value',
  });
  if (field.disabled) {
    input.disabled = true;
  }
  if (field.readOnly) {
    input.readOnly = true;
  }
  const addButton = el(doc, 'button', {
    type: 'button',
    className: 'df-tags-add',
    textContent: 'Add',
  });
  if (field.disabled || field.readOnly) {
    addButton.disabled = true;
  }
  const row = el(doc, 'div', { className: 'df-tags-row' }, [input, addButton]);
  const root = el(doc, 'div', { className: 'df-tags' }, [list, row]);

  const store = createValueStore([]);
  const maxItems = field.constraints.maxItems;

  const renderItems = (items) => {
    list.replaceChildren();
    items.forEach((item, index) => {
      const remove = el(doc, 'button', {
        type: 'button',
        className: 'df-tag-remove',
        'aria-label': `Remove ${String(item)}`,
        textContent: '×',
      });
      if (field.disabled || field.readOnly) {
        remove.disabled = true;
      }
      remove.addEventListener('click', () => {
        const next = store.get().filter((_, itemIndex) => itemIndex !== index);
        write(next);
        store.set(next);
      });
      list.appendChild(el(doc, 'li', { className: 'df-tag' }, [
        el(doc, 'span', { textContent: String(item) }),
        remove,
      ]));
    });
  };

  const write = (value) => {
    const coerced = coerceFieldValue('array', value ?? [], field.constraints);
    const items = coerced.ok && Array.isArray(coerced.value) ? coerced.value : [];
    renderItems(items);
    store.set(items, { silent: true });
  };

  const addDraft = () => {
    if (field.disabled || field.readOnly) {
      return;
    }
    const draft = input.value.trim();
    if (!draft) {
      return;
    }
    const current = [...store.get()];
    if (maxItems !== undefined && current.length >= maxItems) {
      return;
    }
    const itemType = field.constraints.itemType ? String(field.constraints.itemType) : 'string';
    const parsed = parseControlValue(itemType, draft);
    current.push(parsed.ok ? parsed.value : draft);
    input.value = '';
    write(current);
    store.set(current);
  };

  addButton.addEventListener('click', addDraft);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addDraft();
    }
  });

  write(field.defaultValue ?? []);
  return finishControl(root, input, store, write, () => store.get());
}

/**
 * @param {HTMLElement} element
 * @param {HTMLElement} input
 * @param {ReturnType<typeof createValueStore>} store
 * @param {(value: unknown) => void} write
 * @param {() => unknown} [read]
 * @returns {ControlInstance}
 */
function finishControl(element, input, store, write, read) {
  return {
    element,
    input,
    getValue() {
      return read ? read() : store.get();
    },
    setValue(value) {
      write(value);
    },
    subscribe(listener) {
      return store.subscribe(listener);
    },
    destroy() {
      element.remove();
    },
  };
}

/**
 * @param {Document} doc
 * @param {import('./resolve.js').ResolvedField} field
 * @param {HTMLElement} control
 * @param {{ skipSuffix?: boolean }} [options]
 * @returns {HTMLElement}
 */
function wrapAdornments(doc, field, control, options = {}) {
  if (!field.prefix && (!field.suffix || options.skipSuffix)) {
    return control;
  }
  const wrap = el(doc, 'div', { className: 'df-adorned' });
  if (field.prefix) {
    wrap.appendChild(el(doc, 'span', { className: 'df-prefix', textContent: field.prefix }));
  }
  wrap.appendChild(control);
  if (field.suffix && !options.skipSuffix) {
    wrap.appendChild(el(doc, 'span', { className: 'df-suffix', textContent: field.suffix }));
  }
  return wrap;
}

/**
 * @param {import('./resolve.js').ResolvedField} field
 * @returns {string}
 */
export function controlId(field) {
  return `df-${field.key || field.id}`;
}
