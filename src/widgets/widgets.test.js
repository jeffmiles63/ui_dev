/**
 * Node checks for data-field widgets, registry parity, and value round-trips.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DATA_TYPES as API_DATA_TYPES,
  DEFAULT_WIDGET as API_DEFAULT_WIDGET,
  WIDGETS_BY_TYPE as API_WIDGETS_BY_TYPE,
  WIDTHS as API_WIDTHS,
} from '../../api/src/data-fields.js';
import {
  DATA_TYPES,
  DEFAULT_WIDGET,
  WIDGETS_BY_TYPE,
  WIDTHS,
  listCatalogWidgets,
} from './catalog.js';
import { renderField, renderFields } from './field.js';
import { GALLERY_FIELDS } from './gallery.js';
import {
  hasAllCatalogWidgets,
  listRegisteredWidgets,
} from './registry.js';
import { resolveField } from './resolve.js';
import { createTestDocument, MiniEvent } from './test-dom.js';
import {
  coerceFieldValue,
  parseControlValue,
  serializeFieldValue,
  validateFieldValue,
} from './values.js';

describe('widget catalog parity', () => {
  it('matches WIDGETS_BY_TYPE from the mock API', () => {
    assert.deepEqual(WIDGETS_BY_TYPE, API_WIDGETS_BY_TYPE);
    assert.deepEqual(DEFAULT_WIDGET, API_DEFAULT_WIDGET);
    assert.deepEqual(DATA_TYPES, API_DATA_TYPES);
    assert.deepEqual(WIDTHS, API_WIDTHS);
  });

  it('registers a factory for every catalog widget', () => {
    assert.equal(hasAllCatalogWidgets(), true);
    assert.deepEqual(listRegisteredWidgets(), listCatalogWidgets());
    assert.deepEqual(listCatalogWidgets(), [
      'checkbox',
      'datepicker',
      'datetimepicker',
      'email',
      'json',
      'number',
      'password',
      'radio',
      'select',
      'slider',
      'tags',
      'text',
      'textarea',
      'toggle',
      'url',
    ]);
  });

  it('includes a gallery sample for every catalog widget', () => {
    const widgets = GALLERY_FIELDS.map((field) => field.ui_metadata.widget).sort();
    assert.deepEqual(widgets, listCatalogWidgets());
  });
});

describe('field resolution and metadata', () => {
  it('falls back to the default widget for a data type', () => {
    const resolved = resolveField({
      key: 'notes',
      label: 'Notes',
      dataType: 'string',
    });
    assert.equal(resolved.widget, 'text');
    assert.equal(resolved.width, 'full');
    assert.equal(resolved.visible, true);
  });

  it('applies labels, help text, unit, width, and option labels', () => {
    const resolved = resolveField({
      key: 'role',
      label: 'Role',
      description: 'Access level',
      dataType: 'enum',
      required: true,
      constraints: {
        options: [
          { value: 'viewer', label: 'Viewer' },
          { value: 'admin', label: 'Admin' },
        ],
      },
      defaultValue: 'viewer',
      ui_metadata: {
        widget: 'select',
        helpText: 'Pick a role',
        width: 'half',
        unit: '',
        optionLabels: { viewer: 'Read only', admin: 'Administrator' },
      },
    });
    assert.equal(resolved.widget, 'select');
    assert.equal(resolved.helpText, 'Pick a role');
    assert.equal(resolved.width, 'half');
    assert.equal(resolved.required, true);
    assert.deepEqual(resolved.options, [
      { value: 'viewer', label: 'Read only' },
      { value: 'admin', label: 'Administrator' },
    ]);
  });

  it('treats visible false, hidden, readOnly, and disabled as UI flags', () => {
    const hidden = resolveField({
      key: 'secret',
      label: 'Secret',
      dataType: 'string',
      ui_metadata: { visible: false, readOnly: true, disabled: true, prefix: '$', suffix: 'USD' },
    });
    assert.equal(hidden.hidden, true);
    assert.equal(hidden.visible, false);
    assert.equal(hidden.readOnly, true);
    assert.equal(hidden.disabled, true);
    assert.equal(hidden.prefix, '$');
    assert.equal(hidden.suffix, 'USD');
  });
});

describe('value parsing and validation', () => {
  it('round-trips typed values through parse and serialize', () => {
    assert.equal(serializeFieldValue('string', 'Ada'), 'Ada');
    assert.equal(serializeFieldValue('number', '1.5'), 1.5);
    assert.equal(serializeFieldValue('integer', '12'), 12);
    assert.equal(serializeFieldValue('boolean', true), true);
    assert.equal(serializeFieldValue('date', '2026-01-15'), '2026-01-15');
    assert.deepEqual(serializeFieldValue('array', ['ui', 'widgets']), ['ui', 'widgets']);
    assert.deepEqual(serializeFieldValue('json', { theme: 'light' }), { theme: 'light' });
    assert.equal(parseControlValue('integer', '12').value, 12);
    assert.equal(parseControlValue('integer', '12.5').ok, false);
    assert.equal(coerceFieldValue('boolean', 'true').value, true);
  });

  it('enforces required flags and constraints', () => {
    assert.equal(validateFieldValue({ dataType: 'string', required: true }, '').valid, false);
    assert.equal(
      validateFieldValue(
        { dataType: 'string', constraints: { minLength: 2, maxLength: 4, pattern: '^[a-z]+$' } },
        'A',
      ).valid,
      false,
    );
    assert.equal(validateFieldValue({ dataType: 'email', required: true }, 'ada@example.com').valid, true);
    assert.equal(validateFieldValue({ dataType: 'email' }, 'not-an-email').valid, false);
    assert.equal(validateFieldValue({ dataType: 'url' }, 'https://example.com').valid, true);
    assert.equal(validateFieldValue({ dataType: 'url' }, 'ftp://example.com').valid, false);
    assert.equal(
      validateFieldValue({ dataType: 'integer', constraints: { min: 0, max: 10, step: 2 } }, 3).valid,
      false,
    );
    assert.equal(
      validateFieldValue({ dataType: 'integer', constraints: { min: 0, max: 10, step: 2 } }, 4).valid,
      true,
    );
    assert.equal(
      validateFieldValue(
        { dataType: 'enum', constraints: { options: [{ value: 'viewer', label: 'Viewer' }] } },
        'admin',
      ).valid,
      false,
    );
    assert.equal(
      validateFieldValue(
        { dataType: 'array', constraints: { maxItems: 1, itemType: 'string' } },
        ['a', 'b'],
      ).valid,
      false,
    );
  });
});

describe('widget rendering and round-trips', () => {
  it('renders every gallery widget and round-trips its default value', () => {
    const doc = createTestDocument();
    for (const record of GALLERY_FIELDS) {
      const field = renderField(record, { document: doc });
      assert.equal(field.config.widget, record.ui_metadata.widget);
      assert.equal(field.element.dataset.widget, record.ui_metadata.widget);
      const initial = field.getValue();
      field.setValue(initial);
      const roundTrip = field.getValue();
      if (record.dataType === 'datetime') {
        assert.equal(new Date(roundTrip).toISOString(), new Date(record.defaultValue).toISOString());
      } else {
        assert.deepEqual(roundTrip, initial);
      }
      field.destroy();
    }
  });

  it('round-trips values for every catalog widget', () => {
    const doc = createTestDocument();
    const samples = {
      text: 'Hello',
      textarea: 'Longer text',
      password: 'secret-pass',
      number: 3.5,
      slider: 40,
      toggle: true,
      checkbox: true,
      datepicker: '2026-04-01',
      datetimepicker: '2026-04-01T15:30:00.000Z',
      email: 'grace@example.com',
      url: 'https://example.org',
      select: 'admin',
      radio: 'high',
      json: { ok: true, count: 2 },
      tags: ['alpha', 'beta'],
    };

    for (const record of GALLERY_FIELDS) {
      const widget = record.ui_metadata.widget;
      const field = renderField(record, { document: doc });
      field.setValue(samples[widget]);
      const value = field.getValue();
      if (record.dataType === 'datetime') {
        assert.equal(new Date(value).toISOString(), new Date(samples[widget]).toISOString());
      } else {
        assert.deepEqual(value, samples[widget]);
      }
      field.destroy();
    }
  });

  it('applies constraints and metadata to rendered controls', () => {
    const doc = createTestDocument();
    const text = renderField(GALLERY_FIELDS.find((field) => field.key === 'galleryText'), {
      document: doc,
    });
    const textInput = doc.getElementById('df-galleryText');
    assert.equal(textInput.getAttribute('minlength'), '1');
    assert.equal(textInput.getAttribute('maxlength'), '40');
    assert.equal(textInput.getAttribute('pattern'), '^[A-Za-z0-9 _-]+$');
    assert.equal(textInput.getAttribute('placeholder'), 'Letters and numbers');
    assert.equal(textInput.required, true);
    assert.match(text.element.textContent, /Single-line text widget/);

    const number = renderField(GALLERY_FIELDS.find((field) => field.key === 'galleryNumber'), {
      document: doc,
    });
    const numberInput = doc.getElementById('df-galleryNumber');
    assert.equal(numberInput.getAttribute('min'), '0');
    assert.equal(numberInput.getAttribute('max'), '10');
    assert.equal(numberInput.getAttribute('step'), '0.5');
    assert.match(number.element.textContent, /kg/);

    const select = renderField(GALLERY_FIELDS.find((field) => field.key === 'gallerySelect'), {
      document: doc,
    });
    assert.match(select.element.textContent, /Can edit/);
    assert.equal(select.getValue(), 'editor');

    text.destroy();
    number.destroy();
    select.destroy();
  });

  it('hides fields, marks read-only controls, and observes value changes', () => {
    const doc = createTestDocument();
    const hidden = renderField({
      key: 'hiddenField',
      label: 'Hidden',
      dataType: 'string',
      ui_metadata: { widget: 'text', visible: false },
    }, { document: doc });
    assert.equal(hidden.element.hidden, true);

    const readOnly = renderField({
      key: 'locked',
      label: 'Locked',
      dataType: 'string',
      defaultValue: 'fixed',
      ui_metadata: { widget: 'text', readOnly: true },
    }, { document: doc });
    assert.equal(doc.getElementById('df-locked').readOnly, true);
    assert.equal(readOnly.getValue(), 'fixed');

    const observed = [];
    const live = renderField({
      key: 'live',
      label: 'Live',
      dataType: 'string',
      ui_metadata: { widget: 'text' },
    }, { document: doc });
    const unsubscribe = live.subscribe((value) => observed.push(value));
    const input = doc.getElementById('df-live');
    input.value = 'changed';
    input.dispatchEvent(new MiniEvent('input'));
    assert.deepEqual(observed, ['changed']);
    unsubscribe();
    input.value = 'ignored';
    input.dispatchEvent(new MiniEvent('input'));
    assert.deepEqual(observed, ['changed']);

    hidden.destroy();
    readOnly.destroy();
    live.destroy();
  });

  it('renders a group of fields and reports combined values', () => {
    const doc = createTestDocument();
    const container = doc.createElement('div');
    const form = renderFields(container, GALLERY_FIELDS.slice(0, 3), {
      document: doc,
      group: true,
    });
    const values = form.getValues();
    assert.equal(values.galleryText, 'Ada');
    assert.equal(values.galleryTextarea, 'Longer notes');
    form.setValues({ galleryText: 'Grace' });
    assert.equal(form.getValues().galleryText, 'Grace');
    const validation = form.validate();
    assert.equal(validation.valid, true);
    form.destroy();
  });

  it('keeps the last valid JSON value when the control text is invalid', () => {
    const doc = createTestDocument();
    const field = renderField(GALLERY_FIELDS.find((record) => record.key === 'galleryJson'), {
      document: doc,
    });
    const textarea = doc.getElementById('df-galleryJson');
    textarea.value = '{bad';
    textarea.dispatchEvent(new MiniEvent('input'));
    assert.equal(field.validate().valid, false);
    assert.deepEqual(field.getValue(), { theme: 'light', density: 'comfortable' });
    field.destroy();
  });
});
