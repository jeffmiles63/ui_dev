/**
 * Type-aware parsing, serialization, and constraint checks for data field values.
 *
 * Widgets read and write DOM strings. This module converts those strings to the
 * JSON types stored by the mock API and back again.
 *
 * @module src/widgets/values
 */

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
export function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Empty typed value used when a field has no default and the control is blank.
 *
 * @param {string} dataType
 * @returns {unknown}
 */
export function emptyValueForType(dataType) {
  switch (dataType) {
    case 'boolean':
      return false;
    case 'array':
      return [];
    case 'json':
      return null;
    default:
      return null;
  }
}

/**
 * Convert a stored field value into the string a text-like control displays.
 *
 * @param {string} dataType
 * @param {unknown} value
 * @returns {string}
 */
export function valueToControlString(dataType, value) {
  if (value === undefined || value === null) {
    return '';
  }
  if (dataType === 'json' || (dataType === 'array' && typeof value !== 'string')) {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return String(value);
    }
  }
  if (dataType === 'datetime') {
    return toDateTimeLocalValue(value);
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return String(value);
}

/**
 * Parse a control string into the JSON type for `dataType`.
 *
 * @param {string} dataType
 * @param {unknown} raw
 * @param {Record<string, unknown>} [constraints]
 * @returns {{ ok: true, value: unknown } | { ok: false, error: string, value: unknown }}
 */
export function parseControlValue(dataType, raw, constraints = {}) {
  if (dataType === 'boolean') {
    return { ok: true, value: Boolean(raw) };
  }

  if (dataType === 'array' && Array.isArray(raw)) {
    return parseArrayValue(raw, constraints);
  }

  if (dataType === 'json' && raw !== null && typeof raw === 'object') {
    return { ok: true, value: raw };
  }

  const text = raw === undefined || raw === null ? '' : String(raw);
  const trimmed = dataType === 'json' || dataType === 'array' ? text : text.trim();

  if (trimmed === '') {
    return { ok: true, value: emptyValueForType(dataType) };
  }

  switch (dataType) {
    case 'string':
    case 'email':
    case 'url':
    case 'date':
    case 'enum':
      return {
        ok: true,
        value: dataType === 'string' ? text : trimmed,
      };
    case 'datetime': {
      const iso = fromDateTimeLocalValue(trimmed);
      if (!iso) {
        return { ok: false, error: 'Enter a valid date and time', value: trimmed };
      }
      return { ok: true, value: iso };
    }
    case 'number': {
      const number = Number(trimmed);
      if (!Number.isFinite(number)) {
        return { ok: false, error: 'Enter a finite number', value: trimmed };
      }
      return { ok: true, value: number };
    }
    case 'integer': {
      if (!/^-?\d+$/.test(trimmed)) {
        return { ok: false, error: 'Enter a whole number', value: trimmed };
      }
      return { ok: true, value: Number.parseInt(trimmed, 10) };
    }
    case 'json':
    case 'array': {
      try {
        const parsed = JSON.parse(trimmed);
        if (dataType === 'array') {
          return parseArrayValue(parsed, constraints);
        }
        return { ok: true, value: parsed };
      } catch {
        return { ok: false, error: 'Enter valid JSON', value: trimmed };
      }
    }
    default:
      return { ok: false, error: `Unsupported data type ${dataType}`, value: trimmed };
  }
}

/**
 * Normalize an incoming value (API JSON or control input) to the field type.
 *
 * @param {string} dataType
 * @param {unknown} value
 * @param {Record<string, unknown>} [constraints]
 * @returns {{ ok: true, value: unknown } | { ok: false, error: string, value: unknown }}
 */
export function coerceFieldValue(dataType, value, constraints = {}) {
  if (value === undefined) {
    return { ok: true, value: emptyValueForType(dataType) };
  }
  if (value === null) {
    return { ok: true, value: emptyValueForType(dataType) };
  }

  switch (dataType) {
    case 'boolean':
      if (typeof value === 'boolean') {
        return { ok: true, value };
      }
      if (value === 'true' || value === 'false') {
        return { ok: true, value: value === 'true' };
      }
      return { ok: false, error: 'Expected a boolean', value };
    case 'number':
      if (typeof value === 'number' && Number.isFinite(value)) {
        return { ok: true, value };
      }
      return parseControlValue('number', value, constraints);
    case 'integer':
      if (typeof value === 'number' && Number.isInteger(value)) {
        return { ok: true, value };
      }
      return parseControlValue('integer', value, constraints);
    case 'array':
      if (Array.isArray(value)) {
        return parseArrayValue(value, constraints);
      }
      return parseControlValue('array', value, constraints);
    case 'json':
      if (typeof value === 'string') {
        return parseControlValue('json', value, constraints);
      }
      return { ok: true, value };
    case 'datetime':
      if (typeof value === 'string' && value.includes('T') && !Number.isNaN(Date.parse(value))) {
        return { ok: true, value: normalizeDateTime(value) };
      }
      return parseControlValue('datetime', value, constraints);
    default:
      if (typeof value === 'string') {
        return parseControlValue(dataType, value, constraints);
      }
      return parseControlValue(dataType, String(value), constraints);
  }
}

/**
 * Serialize a typed value for JSON transport or display snapshots.
 *
 * @param {string} dataType
 * @param {unknown} value
 * @returns {unknown}
 */
export function serializeFieldValue(dataType, value) {
  const coerced = coerceFieldValue(dataType, value);
  return coerced.ok ? coerced.value : value;
}

/**
 * Validate a typed value against required flags and constraints.
 *
 * @param {{
 *   dataType: string,
 *   required?: boolean,
 *   constraints?: Record<string, unknown>
 * }} field
 * @param {unknown} value
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateFieldValue(field, value) {
  const dataType = field.dataType;
  const constraints = field.constraints ?? {};
  /** @type {string[]} */
  const errors = [];
  const coerced = coerceFieldValue(dataType, value, constraints);

  if (!coerced.ok) {
    return { valid: false, errors: [coerced.error] };
  }

  const typed = coerced.value;
  const missing =
    typed === null ||
    typed === undefined ||
    typed === '' ||
    (dataType === 'array' && Array.isArray(typed) && typed.length === 0);

  if (field.required && missing && dataType !== 'boolean') {
    errors.push('This field is required');
    return { valid: false, errors };
  }

  if (missing && dataType !== 'boolean' && dataType !== 'array') {
    return { valid: true, errors };
  }

  if (dataType === 'string' || dataType === 'email' || dataType === 'url') {
    const text = String(typed);
    if (constraints.minLength !== undefined && text.length < constraints.minLength) {
      errors.push(`Must be at least ${constraints.minLength} characters`);
    }
    if (constraints.maxLength !== undefined && text.length > constraints.maxLength) {
      errors.push(`Must be at most ${constraints.maxLength} characters`);
    }
    if (constraints.pattern !== undefined) {
      try {
        if (!new RegExp(String(constraints.pattern)).test(text)) {
          errors.push('Does not match the required pattern');
        }
      } catch {
        errors.push('Field pattern is invalid');
      }
    }
    if (dataType === 'email' && !EMAIL_PATTERN.test(text)) {
      errors.push('Enter a valid email address');
    }
    if (dataType === 'url') {
      try {
        const parsed = new URL(text);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          errors.push('Enter an http or https URL');
        }
      } catch {
        errors.push('Enter a valid URL');
      }
    }
  }

  if (dataType === 'number' || dataType === 'integer') {
    const number = Number(typed);
    if (constraints.min !== undefined && number < constraints.min) {
      errors.push(`Must be at least ${constraints.min}`);
    }
    if (constraints.max !== undefined && number > constraints.max) {
      errors.push(`Must be at most ${constraints.max}`);
    }
    if (constraints.step !== undefined && constraints.step > 0) {
      const origin = constraints.min ?? 0;
      const offset = (number - origin) / constraints.step;
      if (Math.abs(offset - Math.round(offset)) > 1e-8) {
        errors.push(`Must use a step of ${constraints.step}`);
      }
    }
  }

  if (dataType === 'date') {
    const text = String(typed);
    if (!isIsoDate(text)) {
      errors.push('Enter a valid date (YYYY-MM-DD)');
    } else {
      if (constraints.min !== undefined && text < constraints.min) {
        errors.push(`Must be on or after ${constraints.min}`);
      }
      if (constraints.max !== undefined && text > constraints.max) {
        errors.push(`Must be on or before ${constraints.max}`);
      }
    }
  }

  if (dataType === 'datetime') {
    const text = String(typed);
    if (Number.isNaN(Date.parse(text))) {
      errors.push('Enter a valid date and time');
    } else {
      if (constraints.min !== undefined && text < constraints.min) {
        errors.push(`Must be on or after ${constraints.min}`);
      }
      if (constraints.max !== undefined && text > constraints.max) {
        errors.push(`Must be on or before ${constraints.max}`);
      }
    }
  }

  if (dataType === 'enum') {
    const allowed = new Set((constraints.options ?? []).map((option) => option.value));
    if (!allowed.has(String(typed))) {
      errors.push('Select a valid option');
    }
  }

  if (dataType === 'array') {
    const items = Array.isArray(typed) ? typed : [];
    if (constraints.minItems !== undefined && items.length < constraints.minItems) {
      errors.push(`Add at least ${constraints.minItems} items`);
    }
    if (constraints.maxItems !== undefined && items.length > constraints.maxItems) {
      errors.push(`Use at most ${constraints.maxItems} items`);
    }
    if (constraints.itemType) {
      items.forEach((item, index) => {
        const itemCheck = validateFieldValue(
          { dataType: String(constraints.itemType), required: true, constraints: {} },
          item,
        );
        if (!itemCheck.valid) {
          errors.push(`Item ${index + 1}: ${itemCheck.errors[0]}`);
        }
      });
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Convert an ISO datetime to a `datetime-local` control value.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function toDateTimeLocalValue(value) {
  if (value === undefined || value === null || value === '') {
    return '';
  }
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) {
    return text;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return text.slice(0, 16);
  }
  const pad = (part) => String(part).padStart(2, '0');
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
}

/**
 * Convert a `datetime-local` control value to an ISO datetime string.
 *
 * @param {string} value
 * @returns {string|null}
 */
export function fromDateTimeLocalValue(value) {
  if (!value) {
    return null;
  }
  if (!Number.isNaN(Date.parse(value)) && /Z$|[+-]\d{2}:\d{2}$/.test(value)) {
    return normalizeDateTime(value);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString();
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function isIsoDate(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/**
 * @param {unknown} parsed
 * @param {Record<string, unknown>} constraints
 * @returns {{ ok: true, value: unknown[] } | { ok: false, error: string, value: unknown }}
 */
function parseArrayValue(parsed, constraints) {
  if (!Array.isArray(parsed)) {
    return { ok: false, error: 'Expected a JSON array', value: parsed };
  }
  if (!constraints.itemType) {
    return { ok: true, value: parsed };
  }
  const items = [];
  for (const item of parsed) {
    const coerced = coerceFieldValue(String(constraints.itemType), item);
    if (!coerced.ok) {
      return { ok: false, error: coerced.error, value: parsed };
    }
    items.push(coerced.value);
  }
  return { ok: true, value: items };
}

/**
 * @param {string} value
 * @returns {string}
 */
function normalizeDateTime(value) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toISOString();
}
