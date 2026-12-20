/**
 * Deterministic seed users and data fields for local UI prototypes.
 *
 * @module api/src/db/seed
 */

export const SEED_TIMESTAMP = '2026-01-15T12:00:00.000Z';

export const seedUsers = [
  {
    id: 'usr_ada',
    email: 'ada@example.com',
    displayName: 'Ada Lovelace',
  },
  {
    id: 'usr_alan',
    email: 'alan@example.com',
    displayName: 'Alan Turing',
  },
  {
    id: 'usr_grace',
    email: 'grace@example.com',
    displayName: 'Grace Hopper',
  },
];

export const seedDataFields = [
  {
    id: 'fld_display_name',
    key: 'displayName',
    label: 'Display name',
    description: 'Name shown in the UI prototype.',
    dataType: 'string',
    group: 'profile',
    sortOrder: 10,
    required: true,
    constraints: { minLength: 1, maxLength: 120 },
    defaultValue: null,
    ui_metadata: {
      widget: 'text',
      placeholder: 'Ada Lovelace',
      helpText: 'Shown on the profile header.',
      visible: true,
      readOnly: false,
      width: 'full',
    },
  },
  {
    id: 'fld_email',
    key: 'email',
    label: 'Email address',
    description: 'Primary contact email.',
    dataType: 'email',
    group: 'profile',
    sortOrder: 20,
    required: true,
    constraints: { maxLength: 254 },
    defaultValue: null,
    ui_metadata: {
      widget: 'email',
      placeholder: 'ada@example.com',
      visible: true,
      readOnly: false,
      width: 'half',
    },
  },
  {
    id: 'fld_age',
    key: 'age',
    label: 'Age',
    description: 'Whole years, used by number inputs.',
    dataType: 'integer',
    group: 'profile',
    sortOrder: 30,
    required: false,
    constraints: { min: 0, max: 130, step: 1 },
    defaultValue: null,
    ui_metadata: {
      widget: 'number',
      unit: 'years',
      visible: true,
      readOnly: false,
      width: 'half',
    },
  },
  {
    id: 'fld_newsletter',
    key: 'newsletter',
    label: 'Email newsletter',
    description: 'Whether the user wants product updates.',
    dataType: 'boolean',
    group: 'preferences',
    sortOrder: 10,
    required: false,
    constraints: {},
    defaultValue: false,
    ui_metadata: {
      widget: 'toggle',
      helpText: 'Turn on to receive occasional updates.',
      visible: true,
      readOnly: false,
      width: 'full',
    },
  },
  {
    id: 'fld_role',
    key: 'role',
    label: 'Role',
    description: 'Prototype role used by select and radio widgets.',
    dataType: 'enum',
    group: 'preferences',
    sortOrder: 20,
    required: true,
    constraints: {
      options: [
        { value: 'viewer', label: 'Viewer' },
        { value: 'editor', label: 'Editor' },
        { value: 'admin', label: 'Admin' },
      ],
    },
    defaultValue: 'viewer',
    ui_metadata: {
      widget: 'select',
      visible: true,
      readOnly: false,
      width: 'half',
      optionLabels: {
        viewer: 'Viewer',
        editor: 'Editor',
        admin: 'Admin',
      },
    },
  },
  {
    id: 'fld_website',
    key: 'website',
    label: 'Website',
    description: 'Optional personal or project URL.',
    dataType: 'url',
    group: 'profile',
    sortOrder: 40,
    required: false,
    constraints: {},
    defaultValue: null,
    ui_metadata: {
      widget: 'url',
      placeholder: 'https://example.com',
      visible: true,
      readOnly: false,
      width: 'full',
    },
  },
  {
    id: 'fld_birth_date',
    key: 'birthDate',
    label: 'Birth date',
    description: 'Calendar date for datepicker components.',
    dataType: 'date',
    group: 'profile',
    sortOrder: 50,
    required: false,
    constraints: { min: '1900-01-01' },
    defaultValue: null,
    ui_metadata: {
      widget: 'datepicker',
      displayFormat: 'YYYY-MM-DD',
      visible: true,
      readOnly: false,
      width: 'half',
    },
  },
  {
    id: 'fld_notes',
    key: 'notes',
    label: 'Notes',
    description: 'Free-form notes rendered as a textarea.',
    dataType: 'string',
    group: 'profile',
    sortOrder: 60,
    required: false,
    constraints: { maxLength: 2000 },
    defaultValue: null,
    ui_metadata: {
      widget: 'textarea',
      placeholder: 'Add notes for this prototype record.',
      visible: true,
      readOnly: false,
      width: 'full',
    },
  },
  {
    id: 'fld_tags',
    key: 'tags',
    label: 'Tags',
    description: 'List of short labels.',
    dataType: 'array',
    group: 'preferences',
    sortOrder: 30,
    required: false,
    constraints: { maxItems: 12, itemType: 'string' },
    defaultValue: [],
    ui_metadata: {
      widget: 'tags',
      placeholder: 'Add a tag',
      visible: true,
      readOnly: false,
      width: 'full',
    },
  },
];

/**
 * Insert seed rows when starter tables are empty.
 *
 * Users and data fields are seeded independently so an upgraded database that
 * already has users still receives the starter field catalog.
 *
 * @param {import('node:sqlite').DatabaseSync} db
 * @returns {boolean} `true` when seed data was written.
 */
export function seedIfEmpty(db) {
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  const fieldCount = db.prepare('SELECT COUNT(*) AS count FROM data_fields').get();
  if (userCount.count > 0 && fieldCount.count > 0) {
    return false;
  }

  db.exec('BEGIN');
  try {
    if (userCount.count === 0) {
      insertSeedUsers(db);
    }
    if (fieldCount.count === 0) {
      insertSeedDataFields(db);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return true;
}

/**
 * Replace starter tables with the seed users and data fields.
 *
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function seedDatabase(db) {
  db.exec('BEGIN');
  try {
    db.exec(`
      DELETE FROM sessions;
      DELETE FROM webauthn_challenges;
      DELETE FROM webauthn_credentials;
      DELETE FROM users;
      DELETE FROM data_fields;
    `);

    insertSeedUsers(db);
    insertSeedDataFields(db);

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
function insertSeedUsers(db) {
  const insertUser = db.prepare(`
    INSERT INTO users (id, email, display_name, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (const user of seedUsers) {
    insertUser.run(user.id, user.email, user.displayName, SEED_TIMESTAMP, SEED_TIMESTAMP);
  }
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
function insertSeedDataFields(db) {
  const insertField = db.prepare(`
    INSERT INTO data_fields (
      id, field_key, label, description, data_type, group_name, sort_order,
      required, constraints_json, default_value_json, ui_metadata_json, created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const field of seedDataFields) {
    insertField.run(
      field.id,
      field.key,
      field.label,
      field.description,
      field.dataType,
      field.group,
      field.sortOrder,
      field.required ? 1 : 0,
      JSON.stringify(field.constraints),
      field.defaultValue === null ? null : JSON.stringify(field.defaultValue),
      JSON.stringify(field.ui_metadata),
      SEED_TIMESTAMP,
      SEED_TIMESTAMP,
    );
  }
}
