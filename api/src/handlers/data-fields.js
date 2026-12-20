/**
 * Data field definition CRUD handlers.
 *
 * These routes store the field catalog that UI prototypes use to choose
 * widgets, labels, and value constraints.
 *
 * @module api/src/handlers/data-fields
 */

import { parseDataFieldFilters, parseDataFieldInput } from '../data-fields.js';
import { HttpError, requireString } from '../http.js';

/**
 * @param {object} context
 * @param {URLSearchParams} searchParams
 */
export function listDataFields({ repos }, searchParams) {
  const filters = parseDataFieldFilters(searchParams);
  return { status: 200, body: { data: repos.dataFields.list(filters) } };
}

/**
 * @param {object} context
 * @param {Record<string, string>} params
 */
export function getDataField({ repos }, params) {
  const field = repos.dataFields.getById(params.id);
  if (!field) {
    throw new HttpError(404, 'NOT_FOUND', 'Data field not found');
  }
  return { status: 200, body: { data: field } };
}

/**
 * @param {object} context
 * @param {Record<string, string>} params
 */
export function getDataFieldsByGroup({ repos }, params) {
  const group = requireString(params.group, 'group', { max: 64 });
  return { status: 200, body: { data: repos.dataFields.getByGroup(group) } };
}

/**
 * @param {object} context
 * @param {Record<string, unknown>} body
 */
export function createDataField({ repos }, body) {
  const input = parseDataFieldInput(body);
  if (repos.dataFields.getByKey(input.key)) {
    throw new HttpError(409, 'CONFLICT', 'A data field with that key already exists');
  }

  const field = repos.dataFields.create(input);
  return { status: 201, body: { data: field } };
}

/**
 * @param {object} context
 * @param {Record<string, string>} params
 * @param {Record<string, unknown>} body
 */
export function updateDataField({ repos }, params, body) {
  const current = repos.dataFields.getById(params.id);
  if (!current) {
    throw new HttpError(404, 'NOT_FOUND', 'Data field not found');
  }

  const input = parseDataFieldInput(body, { partial: true, current });
  if (input.key !== current.key && repos.dataFields.getByKey(input.key)) {
    throw new HttpError(409, 'CONFLICT', 'A data field with that key already exists');
  }

  const field = repos.dataFields.update(params.id, input);
  return { status: 200, body: { data: field } };
}

/**
 * @param {object} context
 * @param {Record<string, string>} params
 */
export function deleteDataField({ repos }, params) {
  const deleted = repos.dataFields.delete(params.id);
  if (!deleted) {
    throw new HttpError(404, 'NOT_FOUND', 'Data field not found');
  }
  return { status: 204, body: undefined };
}
