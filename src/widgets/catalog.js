/**
 * Data field types, widgets, and layout hints used by UI prototypes.
 *
 * These constants mirror `WIDGETS_BY_TYPE` and related catalogs in
 * `api/src/data-fields.js`. Widget tests assert parity with that module so the
 * browser client stays aligned with the mock API contract.
 *
 * @module src/widgets/catalog
 */

/** Supported field data types. */
export const DATA_TYPES = Object.freeze([
  'string',
  'number',
  'integer',
  'boolean',
  'date',
  'datetime',
  'email',
  'url',
  'enum',
  'json',
  'array',
]);

/** Widgets each data type may use. */
export const WIDGETS_BY_TYPE = Object.freeze({
  string: Object.freeze(['text', 'textarea', 'password']),
  number: Object.freeze(['number', 'slider']),
  integer: Object.freeze(['number', 'slider']),
  boolean: Object.freeze(['toggle', 'checkbox']),
  date: Object.freeze(['datepicker']),
  datetime: Object.freeze(['datetimepicker']),
  email: Object.freeze(['email', 'text']),
  url: Object.freeze(['url', 'text']),
  enum: Object.freeze(['select', 'radio']),
  json: Object.freeze(['json', 'textarea']),
  array: Object.freeze(['tags', 'json']),
});

/** Default widget when a field omits `ui_metadata.widget`. */
export const DEFAULT_WIDGET = Object.freeze({
  string: 'text',
  number: 'number',
  integer: 'number',
  boolean: 'toggle',
  date: 'datepicker',
  datetime: 'datetimepicker',
  email: 'email',
  url: 'url',
  enum: 'select',
  json: 'json',
  array: 'tags',
});

/** Layout widths accepted in UI metadata. */
export const WIDTHS = Object.freeze(['full', 'half', 'third', 'auto']);

/**
 * Every unique widget name listed in {@link WIDGETS_BY_TYPE}.
 *
 * @returns {string[]} Sorted widget names.
 */
export function listCatalogWidgets() {
  const names = new Set();
  for (const widgets of Object.values(WIDGETS_BY_TYPE)) {
    for (const widget of widgets) {
      names.add(widget);
    }
  }
  return [...names].sort();
}

/**
 * Whether `dataType` is a supported field type.
 *
 * @param {unknown} dataType
 * @returns {boolean}
 */
export function isDataType(dataType) {
  return typeof dataType === 'string' && DATA_TYPES.includes(dataType);
}

/**
 * Whether `widget` is allowed for `dataType`.
 *
 * @param {string} dataType
 * @param {string} widget
 * @returns {boolean}
 */
export function isWidgetAllowed(dataType, widget) {
  return Boolean(WIDGETS_BY_TYPE[dataType]?.includes(widget));
}
