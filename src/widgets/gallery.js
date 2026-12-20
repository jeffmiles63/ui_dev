/**
 * Sample field records that exercise every widget in `WIDGETS_BY_TYPE`.
 *
 * The prototype page uses these when previewing widgets that the seed catalog
 * does not include, such as password, slider, radio, and JSON.
 *
 * @module src/widgets/gallery
 */

/**
 * @param {Partial<Record<string, unknown>> & {
 *   key: string,
 *   label: string,
 *   dataType: string,
 *   widget: string
 * }} spec
 * @returns {Record<string, unknown>}
 */
function galleryField(spec) {
  const { widget, ...rest } = spec;
  return {
    id: `gallery_${spec.key}`,
    description: spec.description ?? null,
    group: 'gallery',
    sortOrder: spec.sortOrder ?? 0,
    required: Boolean(spec.required),
    constraints: spec.constraints ?? {},
    defaultValue: spec.defaultValue === undefined ? null : spec.defaultValue,
    ...rest,
    ui_metadata: {
      widget,
      visible: true,
      readOnly: false,
      width: spec.width ?? 'half',
      ...(spec.ui_metadata ?? {}),
    },
  };
}

/** One sample field for each catalog widget. */
export const GALLERY_FIELDS = Object.freeze([
  galleryField({
    key: 'galleryText',
    label: 'Text',
    dataType: 'string',
    widget: 'text',
    sortOrder: 10,
    required: true,
    constraints: { minLength: 1, maxLength: 40, pattern: '^[A-Za-z0-9 _-]+$' },
    defaultValue: 'Ada',
    ui_metadata: { placeholder: 'Letters and numbers', helpText: 'Single-line text widget.' },
  }),
  galleryField({
    key: 'galleryTextarea',
    label: 'Textarea',
    dataType: 'string',
    widget: 'textarea',
    sortOrder: 20,
    constraints: { maxLength: 200 },
    defaultValue: 'Longer notes',
    width: 'full',
    ui_metadata: { placeholder: 'Write a few sentences' },
  }),
  galleryField({
    key: 'galleryPassword',
    label: 'Password',
    dataType: 'string',
    widget: 'password',
    sortOrder: 30,
    constraints: { minLength: 8, maxLength: 64 },
    ui_metadata: { placeholder: 'At least 8 characters', helpText: 'Masked string input.' },
  }),
  galleryField({
    key: 'galleryNumber',
    label: 'Number',
    dataType: 'number',
    widget: 'number',
    sortOrder: 40,
    constraints: { min: 0, max: 10, step: 0.5 },
    defaultValue: 1.5,
    ui_metadata: { unit: 'kg', helpText: 'Decimal number with a unit suffix.' },
  }),
  galleryField({
    key: 'gallerySlider',
    label: 'Slider',
    dataType: 'integer',
    widget: 'slider',
    sortOrder: 50,
    constraints: { min: 0, max: 100, step: 5 },
    defaultValue: 25,
    ui_metadata: { unit: '%', helpText: 'Integer slider.' },
  }),
  galleryField({
    key: 'galleryToggle',
    label: 'Toggle',
    dataType: 'boolean',
    widget: 'toggle',
    sortOrder: 60,
    defaultValue: true,
    ui_metadata: { helpText: 'Boolean switch.' },
  }),
  galleryField({
    key: 'galleryCheckbox',
    label: 'Checkbox',
    dataType: 'boolean',
    widget: 'checkbox',
    sortOrder: 70,
    defaultValue: false,
  }),
  galleryField({
    key: 'galleryDate',
    label: 'Date picker',
    dataType: 'date',
    widget: 'datepicker',
    sortOrder: 80,
    constraints: { min: '1900-01-01', max: '2100-12-31' },
    defaultValue: '2026-01-15',
    ui_metadata: { displayFormat: 'YYYY-MM-DD' },
  }),
  galleryField({
    key: 'galleryDateTime',
    label: 'Datetime picker',
    dataType: 'datetime',
    widget: 'datetimepicker',
    sortOrder: 90,
    defaultValue: '2026-01-15T12:00:00.000Z',
    ui_metadata: { displayFormat: 'ISO-8601' },
  }),
  galleryField({
    key: 'galleryEmail',
    label: 'Email',
    dataType: 'email',
    widget: 'email',
    sortOrder: 100,
    required: true,
    constraints: { maxLength: 254 },
    defaultValue: 'ada@example.com',
    ui_metadata: { placeholder: 'ada@example.com' },
  }),
  galleryField({
    key: 'galleryUrl',
    label: 'URL',
    dataType: 'url',
    widget: 'url',
    sortOrder: 110,
    defaultValue: 'https://example.com',
    ui_metadata: { placeholder: 'https://example.com' },
  }),
  galleryField({
    key: 'gallerySelect',
    label: 'Select',
    dataType: 'enum',
    widget: 'select',
    sortOrder: 120,
    required: true,
    constraints: {
      options: [
        { value: 'viewer', label: 'Viewer' },
        { value: 'editor', label: 'Editor' },
        { value: 'admin', label: 'Admin' },
      ],
    },
    defaultValue: 'editor',
    ui_metadata: {
      optionLabels: { viewer: 'Read only', editor: 'Can edit', admin: 'Administrator' },
    },
  }),
  galleryField({
    key: 'galleryRadio',
    label: 'Radio',
    dataType: 'enum',
    widget: 'radio',
    sortOrder: 130,
    required: true,
    constraints: {
      options: [
        { value: 'low', label: 'Low' },
        { value: 'medium', label: 'Medium' },
        { value: 'high', label: 'High' },
      ],
    },
    defaultValue: 'medium',
    width: 'full',
  }),
  galleryField({
    key: 'galleryJson',
    label: 'JSON',
    dataType: 'json',
    widget: 'json',
    sortOrder: 140,
    defaultValue: { theme: 'light', density: 'comfortable' },
    width: 'full',
    ui_metadata: { helpText: 'Structured JSON object.' },
  }),
  galleryField({
    key: 'galleryTags',
    label: 'Tags',
    dataType: 'array',
    widget: 'tags',
    sortOrder: 150,
    constraints: { minItems: 0, maxItems: 6, itemType: 'string' },
    defaultValue: ['ui', 'widgets'],
    width: 'full',
    ui_metadata: { placeholder: 'Add a tag' },
  }),
]);
