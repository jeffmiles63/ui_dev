/**
 * Data field type catalog, constraint rules, and UI metadata validation.
 *
 * Handlers use this module to accept field definitions that UI prototypes can
 * render without guessing widgets or value shapes.
 *
 * @module api/src/data-fields
 */

import { HttpError, optionalString, requireString } from './http.js';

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

/** Default widget when the client omits `ui_metadata.widget`. */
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

const KEY_PATTERN = /^[a-z][a-zA-Z0-9_]{0,63}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CONSTRAINT_KEYS = Object.freeze({
  string: Object.freeze(['minLength', 'maxLength', 'pattern']),
  email: Object.freeze(['minLength', 'maxLength', 'pattern']),
  url: Object.freeze(['minLength', 'maxLength', 'pattern']),
  number: Object.freeze(['min', 'max', 'step']),
  integer: Object.freeze(['min', 'max', 'step']),
  boolean: Object.freeze([]),
  date: Object.freeze(['min', 'max']),
  datetime: Object.freeze(['min', 'max']),
  enum: Object.freeze(['options']),
  json: Object.freeze([]),
  array: Object.freeze(['minItems', 'maxItems', 'itemType']),
});
const UI_KEYS = Object.freeze([
  'widget',
  'placeholder',
  'helpText',
  'displayFormat',
  'unit',
  'visible',
  'readOnly',
  'width',
  'optionLabels',
]);

/**
 * @param {string} message
 * @param {unknown} [details]
 * @returns {never}
 */
function validationError(message, details) {
  throw new HttpError(400, 'VALIDATION_ERROR', message, details);
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @param {string} field
 * @returns {boolean}
 */
function requireBoolean(value, field) {
  if (typeof value !== 'boolean') {
    validationError(`${field} must be a boolean`);
  }
  return value;
}

/**
 * @param {unknown} value
 * @param {string} field
 * @param {{ min?: number }} [options]
 * @returns {number}
 */
function requireInteger(value, field, options = {}) {
  if (!Number.isInteger(value)) {
    validationError(`${field} must be an integer`);
  }
  if (options.min !== undefined && value < options.min) {
    validationError(`${field} must be at least ${options.min}`);
  }
  return value;
}

/**
 * @param {unknown} value
 * @param {string} field
 * @returns {number}
 */
function requireFiniteNumber(value, field) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    validationError(`${field} must be a finite number`);
  }
  return value;
}

/**
 * @param {unknown} value
 * @returns {string}
 */
export function requireFieldKey(value) {
  const key = requireString(value, 'key', { max: 64 });
  if (!KEY_PATTERN.test(key)) {
    validationError(
      'key must start with a lowercase letter and contain only letters, numbers, or underscores',
    );
  }
  return key;
}

/**
 * @param {unknown} value
 * @returns {string}
 */
export function requireDataType(value) {
  const dataType = requireString(value, 'dataType', { max: 32 });
  if (!DATA_TYPES.includes(dataType)) {
    validationError(`dataType must be one of: ${DATA_TYPES.join(', ')}`);
  }
  return dataType;
}

/**
 * @param {unknown} value
 * @param {string} field
 * @returns {string}
 */
function requireDateString(value, field) {
  const text = requireString(value, field, { max: 10 });
  const parsed = new Date(`${text}T00:00:00.000Z`);
  if (
    !DATE_PATTERN.test(text) ||
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== text
  ) {
    validationError(`${field} must be an ISO date (YYYY-MM-DD)`);
  }
  return text;
}

/**
 * @param {unknown} value
 * @param {string} field
 * @returns {string}
 */
function requireDateTimeString(value, field) {
  const text = requireString(value, field, { max: 40 });
  if (Number.isNaN(Date.parse(text))) {
    validationError(`${field} must be an ISO datetime`);
  }
  return text;
}

/**
 * Normalize and validate type-specific constraints.
 *
 * @param {string} dataType
 * @param {unknown} value
 * @returns {Record<string, unknown>}
 */
export function normalizeConstraints(dataType, value) {
  if (value === undefined || value === null) {
    if (dataType === 'enum') {
      validationError('constraints.options is required for enum fields');
    }
    return {};
  }
  if (!isPlainObject(value)) {
    validationError('constraints must be an object');
  }

  const allowed = CONSTRAINT_KEYS[dataType];
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      validationError(`constraints.${key} is not valid for dataType ${dataType}`);
    }
  }

  /** @type {Record<string, unknown>} */
  const constraints = {};

  if (dataType === 'string' || dataType === 'email' || dataType === 'url') {
    if (value.minLength !== undefined) {
      constraints.minLength = requireInteger(value.minLength, 'constraints.minLength', { min: 0 });
    }
    if (value.maxLength !== undefined) {
      constraints.maxLength = requireInteger(value.maxLength, 'constraints.maxLength', { min: 0 });
    }
    if (
      constraints.minLength !== undefined &&
      constraints.maxLength !== undefined &&
      constraints.minLength > constraints.maxLength
    ) {
      validationError('constraints.minLength must be less than or equal to constraints.maxLength');
    }
    if (value.pattern !== undefined) {
      const pattern = requireString(value.pattern, 'constraints.pattern', { max: 200 });
      try {
        RegExp(pattern);
      } catch {
        validationError('constraints.pattern must be a valid regular expression');
      }
      constraints.pattern = pattern;
    }
  }

  if (dataType === 'number' || dataType === 'integer') {
    const readBound = dataType === 'integer' ? requireInteger : requireFiniteNumber;
    if (value.min !== undefined) {
      constraints.min = readBound(value.min, 'constraints.min');
    }
    if (value.max !== undefined) {
      constraints.max = readBound(value.max, 'constraints.max');
    }
    if (
      constraints.min !== undefined &&
      constraints.max !== undefined &&
      constraints.min > constraints.max
    ) {
      validationError('constraints.min must be less than or equal to constraints.max');
    }
    if (value.step !== undefined) {
      const step = readBound(value.step, 'constraints.step');
      if (step <= 0) {
        validationError('constraints.step must be greater than 0');
      }
      constraints.step = step;
    }
  }

  if (dataType === 'date' || dataType === 'datetime') {
    const readBound = dataType === 'date' ? requireDateString : requireDateTimeString;
    if (value.min !== undefined) {
      constraints.min = readBound(value.min, 'constraints.min');
    }
    if (value.max !== undefined) {
      constraints.max = readBound(value.max, 'constraints.max');
    }
    if (
      constraints.min !== undefined &&
      constraints.max !== undefined &&
      constraints.min > constraints.max
    ) {
      validationError('constraints.min must be less than or equal to constraints.max');
    }
  }

  if (dataType === 'enum') {
    constraints.options = normalizeEnumOptions(value.options);
  }

  if (dataType === 'array') {
    if (value.minItems !== undefined) {
      constraints.minItems = requireInteger(value.minItems, 'constraints.minItems', { min: 0 });
    }
    if (value.maxItems !== undefined) {
      constraints.maxItems = requireInteger(value.maxItems, 'constraints.maxItems', { min: 0 });
    }
    if (
      constraints.minItems !== undefined &&
      constraints.maxItems !== undefined &&
      constraints.minItems > constraints.maxItems
    ) {
      validationError('constraints.minItems must be less than or equal to constraints.maxItems');
    }
    if (value.itemType !== undefined) {
      const itemType = requireString(value.itemType, 'constraints.itemType', { max: 32 });
      if (!DATA_TYPES.includes(itemType) || itemType === 'array' || itemType === 'json') {
        validationError('constraints.itemType must be a scalar or enum data type');
      }
      constraints.itemType = itemType;
    }
  }

  return constraints;
}

/**
 * @param {unknown} value
 * @returns {Array<{ value: string, label: string }>}
 */
function normalizeEnumOptions(value) {
  if (!Array.isArray(value) || value.length === 0) {
    validationError('constraints.options must be a non-empty array');
  }

  const seen = new Set();
  return value.map((option, index) => {
    if (!isPlainObject(option)) {
      validationError(`constraints.options[${index}] must be an object`);
    }
    const optionValue = requireString(option.value, `constraints.options[${index}].value`, {
      max: 120,
    });
    if (seen.has(optionValue)) {
      validationError('constraints.options values must be unique');
    }
    seen.add(optionValue);
    const label =
      option.label === undefined
        ? optionValue
        : requireString(option.label, `constraints.options[${index}].label`, { max: 120 });
    return { value: optionValue, label };
  });
}

/**
 * Normalize UI rendering metadata and fill defaults.
 *
 * @param {string} dataType
 * @param {unknown} value
 * @param {Record<string, unknown>} [constraints]
 * @returns {Record<string, unknown>}
 */
export function normalizeUi(dataType, value, constraints = {}) {
  if (value === undefined || value === null) {
    value = {};
  }
  if (!isPlainObject(value)) {
    validationError('ui_metadata must be an object');
  }

  for (const key of Object.keys(value)) {
    if (!UI_KEYS.includes(key)) {
      validationError(`ui_metadata.${key} is not a supported rendering hint`);
    }
  }

  const allowedWidgets = WIDGETS_BY_TYPE[dataType];
  const widget =
    value.widget === undefined
      ? DEFAULT_WIDGET[dataType]
      : requireString(value.widget, 'ui_metadata.widget', { max: 32 });
  if (!allowedWidgets.includes(widget)) {
    validationError(
      `ui_metadata.widget must be one of: ${allowedWidgets.join(', ')} for dataType ${dataType}`,
    );
  }

  /** @type {Record<string, unknown>} */
  const uiMetadata = {
    widget,
    visible:
      value.visible === undefined
        ? true
        : requireBoolean(value.visible, 'ui_metadata.visible'),
    readOnly:
      value.readOnly === undefined
        ? false
        : requireBoolean(value.readOnly, 'ui_metadata.readOnly'),
    width:
      value.width === undefined
        ? 'full'
        : requireString(value.width, 'ui_metadata.width', { max: 16 }),
  };

  if (!WIDTHS.includes(uiMetadata.width)) {
    validationError(`ui_metadata.width must be one of: ${WIDTHS.join(', ')}`);
  }

  const placeholder = optionalString(value.placeholder, 'ui_metadata.placeholder', { max: 200 });
  if (placeholder !== undefined) {
    uiMetadata.placeholder = placeholder;
  }
  const helpText = optionalString(value.helpText, 'ui_metadata.helpText', { max: 500 });
  if (helpText !== undefined) {
    uiMetadata.helpText = helpText;
  }
  const displayFormat = optionalString(value.displayFormat, 'ui_metadata.displayFormat', {
    max: 80,
  });
  if (displayFormat !== undefined) {
    uiMetadata.displayFormat = displayFormat;
  }
  const unit = optionalString(value.unit, 'ui_metadata.unit', { max: 40 });
  if (unit !== undefined) {
    uiMetadata.unit = unit;
  }

  if (value.optionLabels !== undefined) {
    if (dataType !== 'enum') {
      validationError('ui_metadata.optionLabels is only valid for enum fields');
    }
    uiMetadata.optionLabels = normalizeOptionLabels(value.optionLabels, constraints.options);
  }

  return uiMetadata;
}

/**
 * @param {unknown} value
 * @param {unknown} options
 * @returns {Record<string, string>}
 */
function normalizeOptionLabels(value, options) {
  if (!isPlainObject(value)) {
    validationError('ui_metadata.optionLabels must be an object');
  }

  const allowed = new Set(
    Array.isArray(options) ? options.map((option) => option.value) : [],
  );
  /** @type {Record<string, string>} */
  const labels = {};
  for (const [optionValue, label] of Object.entries(value)) {
    if (!allowed.has(optionValue)) {
      validationError(
        `ui_metadata.optionLabels.${optionValue} does not match a constraints.options value`,
      );
    }
    labels[optionValue] = requireString(label, `ui_metadata.optionLabels.${optionValue}`, {
      max: 120,
    });
  }
  return labels;
}

/**
 * Validate a default value against the field data type and constraints.
 *
 * @param {string} dataType
 * @param {unknown} value
 * @param {Record<string, unknown>} constraints
 * @returns {unknown}
 */
export function normalizeDefaultValue(dataType, value, constraints) {
  if (value === undefined || value === null) {
    return null;
  }

  switch (dataType) {
    case 'string':
    case 'email':
    case 'url': {
      if (typeof value !== 'string') {
        validationError(`defaultValue must be a string for dataType ${dataType}`);
      }
      if (constraints.minLength !== undefined && value.length < constraints.minLength) {
        validationError('defaultValue is shorter than constraints.minLength');
      }
      if (constraints.maxLength !== undefined && value.length > constraints.maxLength) {
        validationError('defaultValue is longer than constraints.maxLength');
      }
      if (constraints.pattern !== undefined && !new RegExp(constraints.pattern).test(value)) {
        validationError('defaultValue does not match constraints.pattern');
      }
      if (dataType === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        validationError('defaultValue must be a valid email address');
      }
      if (dataType === 'url') {
        try {
          const parsed = new URL(value);
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            validationError('defaultValue must be an http or https URL');
          }
        } catch (error) {
          if (error instanceof HttpError) {
            throw error;
          }
          validationError('defaultValue must be a valid URL');
        }
      }
      return value;
    }
    case 'number': {
      const number = requireFiniteNumber(value, 'defaultValue');
      assertNumericBounds(number, constraints);
      return number;
    }
    case 'integer': {
      const integer = requireInteger(value, 'defaultValue');
      assertNumericBounds(integer, constraints);
      return integer;
    }
    case 'boolean':
      return requireBoolean(value, 'defaultValue');
    case 'date': {
      const date = requireDateString(value, 'defaultValue');
      assertOrderedBounds(date, constraints);
      return date;
    }
    case 'datetime': {
      const dateTime = requireDateTimeString(value, 'defaultValue');
      assertOrderedBounds(dateTime, constraints);
      return dateTime;
    }
    case 'enum': {
      const optionValue = requireString(value, 'defaultValue', { max: 120 });
      const allowed = new Set((constraints.options ?? []).map((option) => option.value));
      if (!allowed.has(optionValue)) {
        validationError('defaultValue must match a constraints.options value');
      }
      return optionValue;
    }
    case 'json':
      return value;
    case 'array': {
      if (!Array.isArray(value)) {
        validationError('defaultValue must be an array for dataType array');
      }
      if (constraints.minItems !== undefined && value.length < constraints.minItems) {
        validationError('defaultValue has fewer items than constraints.minItems');
      }
      if (constraints.maxItems !== undefined && value.length > constraints.maxItems) {
        validationError('defaultValue has more items than constraints.maxItems');
      }
      return value;
    }
    default:
      validationError(`Unsupported dataType ${dataType}`);
  }
}

/**
 * @param {number} value
 * @param {Record<string, unknown>} constraints
 */
function assertNumericBounds(value, constraints) {
  if (constraints.min !== undefined && value < constraints.min) {
    validationError('defaultValue is less than constraints.min');
  }
  if (constraints.max !== undefined && value > constraints.max) {
    validationError('defaultValue is greater than constraints.max');
  }
}

/**
 * @param {string} value
 * @param {Record<string, unknown>} constraints
 */
function assertOrderedBounds(value, constraints) {
  if (constraints.min !== undefined && value < constraints.min) {
    validationError('defaultValue is earlier than constraints.min');
  }
  if (constraints.max !== undefined && value > constraints.max) {
    validationError('defaultValue is later than constraints.max');
  }
}

/**
 * Parse create or patch input into a normalized field definition.
 *
 * @param {Record<string, unknown>} body
 * @param {{
 *   partial?: boolean,
 *   current?: {
 *     key: string,
 *     label: string,
 *     description: string|null,
 *     dataType: string,
 *     group: string|null,
 *     sortOrder: number,
 *     required: boolean,
 *     constraints: Record<string, unknown>,
 *     defaultValue: unknown,
 *     ui_metadata: Record<string, unknown>
 *   }
 * }} [options]
 */
export function parseDataFieldInput(body, options = {}) {
  const partial = options.partial === true;
  const current = options.current;

  if (partial && !current) {
    throw new Error('parseDataFieldInput requires current values for partial updates');
  }

  const key =
    body.key === undefined
      ? partial
        ? current.key
        : requireFieldKey(body.key)
      : requireFieldKey(body.key);
  const label =
    body.label === undefined
      ? partial
        ? current.label
        : requireString(body.label, 'label', { max: 120 })
      : requireString(body.label, 'label', { max: 120 });
  const dataType =
    body.dataType === undefined
      ? partial
        ? current.dataType
        : requireDataType(body.dataType)
      : requireDataType(body.dataType);

  const description =
    body.description === undefined
      ? partial
        ? current.description
        : optionalString(body.description, 'description', { max: 500 }) ?? null
      : body.description === null || body.description === ''
        ? null
        : requireString(body.description, 'description', { max: 500 });

  const group =
    body.group === undefined
      ? partial
        ? current.group
        : optionalString(body.group, 'group', { max: 64 }) ?? null
      : body.group === null || body.group === ''
        ? null
        : requireString(body.group, 'group', { max: 64 });

  const sortOrder =
    body.sortOrder === undefined
      ? partial
        ? current.sortOrder
        : 0
      : requireInteger(body.sortOrder, 'sortOrder');

  const required =
    body.required === undefined
      ? partial
        ? current.required
        : false
      : requireBoolean(body.required, 'required');

  const constraints = normalizeConstraints(
    dataType,
    body.constraints === undefined ? (partial ? current.constraints : {}) : body.constraints,
  );

  const defaultValue = normalizeDefaultValue(
    dataType,
    body.defaultValue === undefined ? (partial ? current.defaultValue : null) : body.defaultValue,
    constraints,
  );

  let uiInput = body.ui_metadata;
  if (uiInput === undefined && partial) {
    uiInput = current.ui_metadata;
    if (
      body.dataType !== undefined &&
      body.dataType !== current.dataType &&
      !WIDGETS_BY_TYPE[dataType].includes(current.ui_metadata.widget)
    ) {
      uiInput = { ...current.ui_metadata, widget: DEFAULT_WIDGET[dataType] };
    }
  }

  const ui_metadata = normalizeUi(dataType, uiInput ?? {}, constraints);

  return {
    key,
    label,
    description,
    dataType,
    group,
    sortOrder,
    required,
    constraints,
    defaultValue,
    ui_metadata,
  };
}

/**
 * Parse list filters from query parameters.
 *
 * @param {URLSearchParams} searchParams
 * @returns {{ group?: string, dataType?: string, key?: string, q?: string }}
 */
export function parseDataFieldFilters(searchParams) {
  /** @type {{ group?: string, dataType?: string, key?: string, q?: string }} */
  const filters = {};

  const group = searchParams.get('group');
  if (group) {
    filters.group = requireString(group, 'group', { max: 64 });
  }

  const dataType = searchParams.get('dataType');
  if (dataType) {
    filters.dataType = requireDataType(dataType);
  }

  const key = searchParams.get('key');
  if (key) {
    filters.key = requireFieldKey(key);
  }

  const q = searchParams.get('q');
  if (q) {
    filters.q = requireString(q, 'q', { max: 120 });
  }

  return filters;
}
