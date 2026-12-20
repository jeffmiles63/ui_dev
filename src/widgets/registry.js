/**
 * Widget registry that maps `ui_metadata.widget` names to control factories.
 *
 * @module src/widgets/registry
 */

import { listCatalogWidgets } from './catalog.js';
import { createControl } from './controls.js';

/** @type {Map<string, typeof createControl>} */
const registry = new Map();

for (const name of listCatalogWidgets()) {
  registry.set(name, createControl);
}

/**
 * Register or replace a widget factory.
 *
 * @param {string} name Widget name from `WIDGETS_BY_TYPE`.
 * @param {typeof createControl} factory
 */
export function registerWidget(name, factory) {
  if (typeof name !== 'string' || !name) {
    throw new TypeError('registerWidget expects a widget name');
  }
  if (typeof factory !== 'function') {
    throw new TypeError('registerWidget expects a factory function');
  }
  registry.set(name, factory);
}

/**
 * @param {string} name
 * @returns {typeof createControl|undefined}
 */
export function getWidget(name) {
  return registry.get(name);
}

/**
 * @returns {string[]} Registered widget names.
 */
export function listRegisteredWidgets() {
  return [...registry.keys()].sort();
}

/**
 * Whether every catalog widget has a registered factory.
 *
 * @returns {boolean}
 */
export function hasAllCatalogWidgets() {
  return listCatalogWidgets().every((name) => registry.has(name));
}

/**
 * Create the control for a resolved field.
 *
 * @param {import('./resolve.js').ResolvedField} field
 * @param {{ document?: Document }} [options]
 * @returns {import('./controls.js').ControlInstance}
 */
export function createRegisteredControl(field, options = {}) {
  const factory = registry.get(field.widget);
  if (!factory) {
    throw new Error(`No widget registered for ${field.widget}`);
  }
  return factory(field, options);
}
