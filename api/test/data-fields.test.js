/**
 * HTTP checks for data field definitions, type validation, and UI metadata.
 */

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { seedDataFields } from '../src/db/seed.js';
import { apiFetch, startTestServer } from './helpers.js';

describe('data fields API', () => {
  /** @type {Awaited<ReturnType<typeof startTestServer>>} */
  let harness;

  before(async () => {
    harness = await startTestServer();
  });

  after(async () => {
    await harness.close();
  });

  it('lists seeded fields in group and sort order', async () => {
    const listed = await apiFetch(harness.baseUrl, '/data-fields');
    assert.equal(listed.response.status, 200);
    assert.equal(listed.body.data.length, seedDataFields.length);
    assert.equal(listed.body.data[0].key, 'newsletter');
    assert.equal(listed.body.data[0].ui_metadata.widget, 'toggle');
    assert.equal(listed.body.data[3].key, 'displayName');
    assert.equal(listed.body.data[3].dataType, 'string');
  });

  it('filters fields by group, data type, key, and search text', async () => {
    const profile = await apiFetch(harness.baseUrl, '/data-fields?group=profile');
    assert.equal(profile.response.status, 200);
    assert.equal(profile.body.data.every((field) => field.group === 'profile'), true);
    assert.equal(profile.body.data.length, 6);

    const grouped = await apiFetch(harness.baseUrl, '/data-fields/groups/profile');
    assert.equal(grouped.response.status, 200);
    assert.deepEqual(
      grouped.body.data.map((field) => field.key),
      profile.body.data.map((field) => field.key),
    );
    assert.equal(grouped.body.data[0].key, 'displayName');

    const strings = await apiFetch(harness.baseUrl, '/data-fields?dataType=string');
    assert.deepEqual(
      strings.body.data.map((field) => field.key),
      ['displayName', 'notes'],
    );

    const byKey = await apiFetch(harness.baseUrl, '/data-fields?key=role');
    assert.equal(byKey.body.data.length, 1);
    assert.equal(byKey.body.data[0].constraints.options[0].value, 'viewer');

    const search = await apiFetch(harness.baseUrl, '/data-fields?q=newsletter');
    assert.equal(search.body.data.length, 1);
    assert.equal(search.body.data[0].key, 'newsletter');
  });

  it('rejects an unknown dataType filter', async () => {
    const invalid = await apiFetch(harness.baseUrl, '/data-fields?dataType=money');
    assert.equal(invalid.response.status, 400);
    assert.equal(invalid.body.error.code, 'VALIDATION_ERROR');
  });

  it('creates, reads, updates, and deletes a field', async () => {
    const created = await apiFetch(harness.baseUrl, '/data-fields', {
      method: 'POST',
      body: JSON.stringify({
        key: 'score',
        label: 'Score',
        description: 'Prototype score',
        dataType: 'number',
        group: 'metrics',
        sortOrder: 1,
        required: true,
        constraints: { min: 0, max: 100, step: 0.5 },
        defaultValue: 10,
        ui_metadata: {
          widget: 'slider',
          unit: 'pts',
          helpText: 'Drag to set a score.',
          width: 'half',
        },
      }),
    });
    assert.equal(created.response.status, 201);
    assert.equal(created.body.data.key, 'score');
    assert.equal(created.body.data.ui_metadata.widget, 'slider');
    assert.equal(created.body.data.ui_metadata.visible, true);
    assert.equal(created.body.data.defaultValue, 10);
    const fieldId = created.body.data.id;

    const fetched = await apiFetch(harness.baseUrl, `/data-fields/${fieldId}`);
    assert.equal(fetched.response.status, 200);
    assert.equal(fetched.body.data.label, 'Score');
    assert.equal(fetched.body.data.constraints.max, 100);

    const updated = await apiFetch(harness.baseUrl, `/data-fields/${fieldId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        label: 'Quality score',
        ui_metadata: { widget: 'number', unit: 'pts', width: 'full' },
      }),
    });
    assert.equal(updated.response.status, 200);
    assert.equal(updated.body.data.label, 'Quality score');
    assert.equal(updated.body.data.ui_metadata.widget, 'number');
    assert.equal(updated.body.data.dataType, 'number');

    const deleted = await apiFetch(harness.baseUrl, `/data-fields/${fieldId}`, {
      method: 'DELETE',
    });
    assert.equal(deleted.response.status, 204);

    const missing = await apiFetch(harness.baseUrl, `/data-fields/${fieldId}`);
    assert.equal(missing.response.status, 404);
    assert.equal(missing.body.error.code, 'NOT_FOUND');
  });

  it('fills a default widget when ui_metadata is omitted', async () => {
    const created = await apiFetch(harness.baseUrl, '/data-fields', {
      method: 'POST',
      body: JSON.stringify({
        key: 'startsOn',
        label: 'Starts on',
        dataType: 'datetime',
      }),
    });
    assert.equal(created.response.status, 201);
    assert.equal(created.body.data.ui_metadata.widget, 'datetimepicker');
    assert.equal(created.body.data.ui_metadata.width, 'full');
    assert.equal(created.body.data.required, false);

    await apiFetch(harness.baseUrl, `/data-fields/${created.body.data.id}`, {
      method: 'DELETE',
    });
  });

  it('returns a conflict when the field key already exists', async () => {
    const conflict = await apiFetch(harness.baseUrl, '/data-fields', {
      method: 'POST',
      body: JSON.stringify({
        key: 'email',
        label: 'Duplicate email',
        dataType: 'email',
      }),
    });
    assert.equal(conflict.response.status, 409);
    assert.equal(conflict.body.error.code, 'CONFLICT');
  });

  it('rejects invalid data types, constraints, and UI metadata', async () => {
    const badType = await apiFetch(harness.baseUrl, '/data-fields', {
      method: 'POST',
      body: JSON.stringify({
        key: 'amount',
        label: 'Amount',
        dataType: 'money',
      }),
    });
    assert.equal(badType.response.status, 400);
    assert.equal(badType.body.error.code, 'VALIDATION_ERROR');

    const badWidget = await apiFetch(harness.baseUrl, '/data-fields', {
      method: 'POST',
      body: JSON.stringify({
        key: 'enabled',
        label: 'Enabled',
        dataType: 'boolean',
        ui_metadata: { widget: 'textarea' },
      }),
    });
    assert.equal(badWidget.response.status, 400);
    assert.match(badWidget.body.error.message, /ui_metadata\.widget/);

    const missingOptions = await apiFetch(harness.baseUrl, '/data-fields', {
      method: 'POST',
      body: JSON.stringify({
        key: 'status',
        label: 'Status',
        dataType: 'enum',
      }),
    });
    assert.equal(missingOptions.response.status, 400);
    assert.match(missingOptions.body.error.message, /options/);

    const badConstraint = await apiFetch(harness.baseUrl, '/data-fields', {
      method: 'POST',
      body: JSON.stringify({
        key: 'count',
        label: 'Count',
        dataType: 'integer',
        constraints: { minLength: 2 },
      }),
    });
    assert.equal(badConstraint.response.status, 400);
    assert.match(badConstraint.body.error.message, /minLength/);

    const badDefault = await apiFetch(harness.baseUrl, '/data-fields', {
      method: 'POST',
      body: JSON.stringify({
        key: 'homepage',
        label: 'Homepage',
        dataType: 'url',
        defaultValue: 'not-a-url',
      }),
    });
    assert.equal(badDefault.response.status, 400);

    const unknownUi = await apiFetch(harness.baseUrl, '/data-fields', {
      method: 'POST',
      body: JSON.stringify({
        key: 'nickname',
        label: 'Nickname',
        dataType: 'string',
        ui_metadata: { widget: 'text', color: 'blue' },
      }),
    });
    assert.equal(unknownUi.response.status, 400);
    assert.match(unknownUi.body.error.message, /ui_metadata\.color/);
  });

  it('returns not found for missing field updates and deletes', async () => {
    const missingUpdate = await apiFetch(harness.baseUrl, '/data-fields/fld_missing', {
      method: 'PATCH',
      body: JSON.stringify({ label: 'Nope' }),
    });
    assert.equal(missingUpdate.response.status, 404);
    assert.equal(missingUpdate.body.error.code, 'NOT_FOUND');

    const missingDelete = await apiFetch(harness.baseUrl, '/data-fields/fld_missing', {
      method: 'DELETE',
    });
    assert.equal(missingDelete.response.status, 404);
  });
});
