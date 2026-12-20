/**
 * Interactive prototype that loads data field definitions from the mock API
 * and renders them with the widget registry.
 *
 * @module src/pages/widgets
 */

import { renderFields } from '../widgets/index.js';
import { GALLERY_FIELDS } from '../widgets/gallery.js';

const DEFAULT_API_BASE = 'http://localhost:3000';

const apiForm = document.querySelector('#api-form');
const apiBaseInput = document.querySelector('#api-base');
const groupFilters = document.querySelector('#group-filters');
const statusNode = document.querySelector('#status');
const catalogRoot = document.querySelector('#catalog-root');
const galleryRoot = document.querySelector('#gallery-root');
const valuesJson = document.querySelector('#values-json');
const validationSummary = document.querySelector('#validation-summary');
const validateButton = document.querySelector('#validate-btn');

/** @type {ReturnType<typeof renderFields>|null} */
let catalogForm = null;
/** @type {ReturnType<typeof renderFields>|null} */
let galleryForm = null;
let activeGroup = '';
/** @type {Record<string, unknown>} */
let catalogValues = {};

const params = new URLSearchParams(window.location.search);
apiBaseInput.value = params.get('api') || DEFAULT_API_BASE;

galleryForm = renderFields(galleryRoot, GALLERY_FIELDS, { group: false });
bindForm(galleryForm);
refreshValues();

apiForm.addEventListener('submit', (event) => {
  event.preventDefault();
  loadCatalog();
});

validateButton.addEventListener('click', () => {
  const catalogResult = catalogForm?.validate() ?? { valid: true, errors: {} };
  const galleryResult = galleryForm?.validate() ?? { valid: true, errors: {} };
  const valid = catalogResult.valid && galleryResult.valid;
  validationSummary.textContent = valid
    ? 'All visible fields passed client-side checks.'
    : 'Some fields need attention. See the messages under each control.';
  refreshValues();
});

loadCatalog();

/**
 * Fetch field definitions and render the catalog.
 *
 * @returns {Promise<void>}
 */
async function loadCatalog() {
  const apiBase = apiBaseInput.value.replace(/\/+$/, '') || DEFAULT_API_BASE;
  statusNode.textContent = 'Loading fields…';
  try {
    const listUrl = activeGroup
      ? `${apiBase}/data-fields/groups/${encodeURIComponent(activeGroup)}`
      : `${apiBase}/data-fields`;
    const [listResponse, allResponse] = await Promise.all([
      fetch(listUrl),
      fetch(`${apiBase}/data-fields`),
    ]);
    const listBody = await readApiBody(listResponse);
    const allBody = await readApiBody(allResponse);
    const fields = Array.isArray(listBody.data) ? listBody.data : [];
    const allFields = Array.isArray(allBody.data) ? allBody.data : [];
    renderGroupFilters(allFields);
    if (catalogForm) {
      catalogValues = { ...catalogValues, ...catalogForm.getValues() };
    }
    catalogForm?.destroy();
    catalogForm = renderFields(catalogRoot, fields, {
      group: !activeGroup,
      values: catalogValues,
    });
    bindForm(catalogForm);
    statusNode.textContent = `Loaded ${fields.length} field${fields.length === 1 ? '' : 's'} from ${listUrl}.`;
    refreshValues();
  } catch (error) {
    catalogForm?.destroy();
    catalogForm = null;
    catalogRoot.replaceChildren();
    statusNode.textContent = error instanceof Error
      ? error.message
      : 'Could not load data fields from the mock API.';
    refreshValues();
  }
}

/**
 * @param {Response} response
 * @returns {Promise<{ data?: unknown, error?: { message?: string } }>}
 */
async function readApiBody(response) {
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body?.error?.message || `Request failed with status ${response.status}`);
  }
  return body;
}

/**
 * @param {Array<{ group?: string|null }>} fields
 */
function renderGroupFilters(fields) {
  const groups = [...new Set(fields.map((field) => field.group).filter(Boolean))].sort();
  groupFilters.replaceChildren();
  groupFilters.appendChild(groupButton('', 'All groups'));
  for (const group of groups) {
    groupFilters.appendChild(groupButton(String(group), String(group)));
  }
}

/**
 * @param {string} group
 * @param {string} label
 * @returns {HTMLButtonElement}
 */
function groupButton(group, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.group = group;
  button.textContent = label;
  if (group === activeGroup) {
    button.classList.add('is-active');
  }
  button.addEventListener('click', () => {
    activeGroup = group;
    loadCatalog();
  });
  return button;
}

/**
 * @param {ReturnType<typeof renderFields>} form
 */
function bindForm(form) {
  for (const field of form.fields) {
    field.subscribe(() => refreshValues());
  }
}

function refreshValues() {
  if (catalogForm) {
    catalogValues = { ...catalogValues, ...catalogForm.getValues() };
  }
  valuesJson.textContent = JSON.stringify(
    {
      catalog: catalogForm ? { ...catalogValues, ...catalogForm.getValues() } : catalogValues,
      gallery: galleryForm?.getValues() ?? {},
    },
    null,
    2,
  );
}
