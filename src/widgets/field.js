/**
 * Field renderer that turns a `data_fields` record into a labeled widget with
 * readable, writable, and observable values.
 *
 * @module src/widgets/field
 */

import { controlId } from './controls.js';
import { el, resolveDocument } from './dom.js';
import { createRegisteredControl as createControl } from './registry.js';
import { resolveField } from './resolve.js';
import { coerceFieldValue, validateFieldValue } from './values.js';

/**
 * @typedef {object} FieldInstance
 * @property {HTMLElement} element
 * @property {import('./resolve.js').ResolvedField} config
 * @property {() => unknown} getValue
 * @property {(value: unknown) => void} setValue
 * @property {(listener: (value: unknown, field: FieldInstance) => void) => () => void} subscribe
 * @property {() => { valid: boolean, errors: string[] }} validate
 * @property {() => void} destroy
 */

/**
 * Render one data field into `container` or as a detached element.
 *
 * @param {Record<string, unknown>} fieldRecord API data field record.
 * @param {{
 *   document?: Document,
 *   container?: HTMLElement,
 *   value?: unknown,
 *   idPrefix?: string
 * }} [options]
 * @returns {FieldInstance}
 */
export function renderField(fieldRecord, options = {}) {
  const doc = resolveDocument(options.document);
  const config = resolveField(fieldRecord);
  const wrapper = el(doc, 'div', {
    className: `df-field df-width-${config.width}${config.hidden ? ' df-hidden' : ''}`,
    dataset: {
      fieldKey: config.key,
      widget: config.widget,
      dataType: config.dataType,
    },
  });
  if (config.hidden) {
    wrapper.hidden = true;
  }

  const labelId = `${controlId(config)}-label`;
  const helpId = `${controlId(config)}-help`;
  const errorId = `${controlId(config)}-error`;
  const descriptionId = `${controlId(config)}-description`;

  const label = el(doc, 'label', {
    id: labelId,
    className: 'df-label',
    htmlFor: controlId(config),
  }, [
    config.label,
    config.required ? el(doc, 'span', { className: 'df-required', textContent: ' *', 'aria-hidden': 'true' }) : null,
  ]);

  if (config.widget === 'radio') {
    label.removeAttribute('for');
  }

  wrapper.appendChild(label);

  if (config.description) {
    wrapper.appendChild(el(doc, 'p', {
      id: descriptionId,
      className: 'df-description',
      textContent: config.description,
    }));
  }

  const control = createControl(config, { document: doc });
  const describedBy = [
    config.description ? descriptionId : '',
    config.helpText || config.displayFormat ? helpId : '',
    errorId,
  ].filter(Boolean).join(' ');
  if (control.input && describedBy) {
    control.input.setAttribute('aria-describedby', describedBy);
  }
  if (config.widget === 'radio') {
    control.element.setAttribute('aria-labelledby', labelId);
  }
  wrapper.appendChild(control.element);

  if (config.helpText || config.displayFormat) {
    const helpParts = [config.helpText, config.displayFormat ? `Format: ${config.displayFormat}` : '']
      .filter(Boolean)
      .join(' ');
    wrapper.appendChild(el(doc, 'p', {
      id: helpId,
      className: 'df-help',
      textContent: helpParts,
    }));
  }

  const errorNode = el(doc, 'p', {
    id: errorId,
    className: 'df-error',
    role: 'alert',
    hidden: true,
  });
  wrapper.appendChild(errorNode);

  if (options.value !== undefined) {
    control.setValue(options.value);
  } else if (config.defaultValue !== null && config.defaultValue !== undefined) {
    control.setValue(config.defaultValue);
  }

  /** @type {Set<(value: unknown, field: FieldInstance) => void>} */
  const listeners = new Set();
  let lastValidValue = control.getValue();

  const instance = {
    element: wrapper,
    config,
    getValue() {
      const raw = control.getValue();
      const coerced = coerceFieldValue(config.dataType, raw, config.constraints);
      if (coerced.ok) {
        lastValidValue = coerced.value;
        return coerced.value;
      }
      return lastValidValue;
    },
    setValue(value) {
      control.setValue(value);
      instance.validate({ silent: true });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    validate(validateOptions = {}) {
      const result = validateFieldValue(config, control.getValue());
      if (!validateOptions.silent) {
        showErrors(errorNode, control.input, result);
      } else if (result.valid) {
        showErrors(errorNode, control.input, result);
      }
      return result;
    },
    destroy() {
      unsubscribeControl();
      wrapper.remove();
    },
  };

  const unsubscribeControl = control.subscribe((value) => {
    instance.validate();
    for (const listener of listeners) {
      listener(instance.getValue() ?? value, instance);
    }
  });

  if (options.container) {
    options.container.appendChild(wrapper);
  }

  return instance;
}

/**
 * Render a list of data fields, optionally grouped.
 *
 * @param {HTMLElement} container
 * @param {Array<Record<string, unknown>>} fields
 * @param {{
 *   document?: Document,
 *   values?: Record<string, unknown>,
 *   group?: boolean
 * }} [options]
 * @returns {{
 *   fields: FieldInstance[],
 *   getValues: () => Record<string, unknown>,
 *   setValues: (values: Record<string, unknown>) => void,
 *   validate: () => { valid: boolean, errors: Record<string, string[]> },
 *   destroy: () => void
 * }}
 */
export function renderFields(container, fields, options = {}) {
  const doc = resolveDocument(options.document ?? container.ownerDocument);
  const sorted = [...fields].sort((left, right) => {
    const groupCompare = String(left.group ?? '').localeCompare(String(right.group ?? ''));
    if (groupCompare !== 0) {
      return groupCompare;
    }
    const order = (left.sortOrder ?? 0) - (right.sortOrder ?? 0);
    if (order !== 0) {
      return order;
    }
    return String(left.key ?? '').localeCompare(String(right.key ?? ''));
  });

  /** @type {FieldInstance[]} */
  const instances = [];
  container.replaceChildren();

  if (options.group) {
    /** @type {Map<string, Record<string, unknown>[]>} */
    const groups = new Map();
    for (const field of sorted) {
      const name = field.group ? String(field.group) : 'ungrouped';
      if (!groups.has(name)) {
        groups.set(name, []);
      }
      groups.get(name).push(field);
    }
    for (const [name, groupFields] of groups) {
      const section = el(doc, 'section', { className: 'df-group' }, [
        el(doc, 'h2', { className: 'df-group-title', textContent: name }),
      ]);
      const grid = el(doc, 'div', { className: 'df-grid' });
      for (const field of groupFields) {
        instances.push(renderField(field, {
          document: doc,
          container: grid,
          value: options.values?.[field.key],
        }));
      }
      section.appendChild(grid);
      container.appendChild(section);
    }
  } else {
    const grid = el(doc, 'div', { className: 'df-grid' });
    for (const field of sorted) {
      instances.push(renderField(field, {
        document: doc,
        container: grid,
        value: options.values?.[field.key],
      }));
    }
    container.appendChild(grid);
  }

  return {
    fields: instances,
    getValues() {
      /** @type {Record<string, unknown>} */
      const values = {};
      for (const instance of instances) {
        values[instance.config.key] = instance.getValue();
      }
      return values;
    },
    setValues(values) {
      for (const instance of instances) {
        if (Object.prototype.hasOwnProperty.call(values, instance.config.key)) {
          instance.setValue(values[instance.config.key]);
        }
      }
    },
    validate() {
      /** @type {Record<string, string[]>} */
      const errors = {};
      let valid = true;
      for (const instance of instances) {
        const result = instance.validate();
        if (!result.valid) {
          valid = false;
          errors[instance.config.key] = result.errors;
        }
      }
      return { valid, errors };
    },
    destroy() {
      for (const instance of instances) {
        instance.destroy();
      }
      container.replaceChildren();
    },
  };
}

/**
 * @param {HTMLElement} errorNode
 * @param {HTMLElement} input
 * @param {{ valid: boolean, errors: string[] }} result
 */
function showErrors(errorNode, input, result) {
  if (result.valid) {
    errorNode.hidden = true;
    errorNode.textContent = '';
    input?.removeAttribute('aria-invalid');
    return;
  }
  errorNode.hidden = false;
  errorNode.textContent = result.errors.join(' ');
  input?.setAttribute('aria-invalid', 'true');
}
