/**
 * Map a `data_fields` record onto the widget, constraints, and UI hints a
 * field renderer needs.
 *
 * @module src/widgets/resolve
 */

import {
  DEFAULT_WIDGET,
  WIDTHS,
  isDataType,
  isWidgetAllowed,
} from './catalog.js';
import { isPlainObject } from './values.js';

/**
 * @typedef {object} ResolvedOption
 * @property {string} value
 * @property {string} label
 */

/**
 * @typedef {object} ResolvedField
 * @property {string} id
 * @property {string} key
 * @property {string} label
 * @property {string|null} description
 * @property {string} dataType
 * @property {string|null} group
 * @property {number} sortOrder
 * @property {boolean} required
 * @property {Record<string, unknown>} constraints
 * @property {unknown} defaultValue
 * @property {string} widget
 * @property {string} placeholder
 * @property {string} helpText
 * @property {string} displayFormat
 * @property {string} unit
 * @property {string} prefix
 * @property {string} suffix
 * @property {boolean} visible
 * @property {boolean} hidden
 * @property {boolean} readOnly
 * @property {boolean} disabled
 * @property {string} width
 * @property {Record<string, string>} optionLabels
 * @property {ResolvedOption[]} options
 */

/**
 * Resolve a data field record into renderer configuration.
 *
 * Unknown or missing widgets fall back to the default widget for the data type.
 * `ui_metadata.visible === false` or `ui_metadata.hidden === true` hides the
 * field. `readOnly` and `disabled` are independent flags.
 *
 * @param {Record<string, unknown>} field Data field record from the API.
 * @returns {ResolvedField}
 */
export function resolveField(field) {
  if (!isPlainObject(field)) {
    throw new TypeError('resolveField expects a data field object');
  }

  const dataType = typeof field.dataType === 'string' ? field.dataType : '';
  if (!isDataType(dataType)) {
    throw new TypeError(`Unsupported dataType ${String(field.dataType)}`);
  }

  const ui = isPlainObject(field.ui_metadata)
    ? field.ui_metadata
    : isPlainObject(field.uiMetadata)
      ? field.uiMetadata
      : {};
  const constraints = isPlainObject(field.constraints) ? { ...field.constraints } : {};
  const requestedWidget = typeof ui.widget === 'string' ? ui.widget : '';
  const widget = isWidgetAllowed(dataType, requestedWidget)
    ? requestedWidget
    : DEFAULT_WIDGET[dataType];

  const optionLabels = isPlainObject(ui.optionLabels)
    ? Object.fromEntries(
        Object.entries(ui.optionLabels).map(([value, label]) => [value, String(label)]),
      )
    : {};

  const options = Array.isArray(constraints.options)
    ? constraints.options.map((option) => {
        const value = isPlainObject(option) ? String(option.value ?? '') : String(option);
        const fallbackLabel = isPlainObject(option) && option.label != null
          ? String(option.label)
          : value;
        return {
          value,
          label: optionLabels[value] ?? fallbackLabel,
        };
      })
    : [];

  const visible = ui.visible === undefined ? true : Boolean(ui.visible);
  const hidden = ui.hidden === true || visible === false;
  const width = typeof ui.width === 'string' && WIDTHS.includes(ui.width) ? ui.width : 'full';
  const unit = optionalText(ui.unit);
  const suffix = optionalText(ui.suffix) || unit;

  return {
    id: typeof field.id === 'string' && field.id ? field.id : `field_${String(field.key ?? 'unknown')}`,
    key: String(field.key ?? ''),
    label: String(field.label ?? field.key ?? 'Field'),
    description: field.description == null || field.description === ''
      ? null
      : String(field.description),
    dataType,
    group: field.group == null || field.group === '' ? null : String(field.group),
    sortOrder: Number.isInteger(field.sortOrder) ? field.sortOrder : 0,
    required: Boolean(field.required),
    constraints,
    defaultValue: field.defaultValue === undefined ? null : field.defaultValue,
    widget,
    placeholder: optionalText(ui.placeholder),
    helpText: optionalText(ui.helpText),
    displayFormat: optionalText(ui.displayFormat),
    unit,
    prefix: optionalText(ui.prefix),
    suffix,
    visible: !hidden,
    hidden,
    readOnly: Boolean(ui.readOnly),
    disabled: Boolean(ui.disabled),
    width,
    optionLabels,
    options,
  };
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function optionalText(value) {
  return typeof value === 'string' ? value : '';
}
