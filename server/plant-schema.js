const nameFields = ['hindi_name', 'botanical_name'];
const textColumn = 'VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL';
const columnTypes = { hindi_name: textColumn, botanical_name: textColumn, family: textColumn, rare: 'BOOLEAN NOT NULL DEFAULT FALSE' };
const denied = new Set(['ER_TABLEACCESS_DENIED_ERROR', 'ER_DBACCESS_DENIED_ERROR', 'ER_SPECIFIC_ACCESS_DENIED_ERROR', 'ER_COLUMNACCESS_DENIED_ERROR']);

export function createPlantSchemaCheck(query, fields = nameFields, migration = '001-plant-names.sql') {
  if (!fields.every(field => Object.hasOwn(columnTypes, field))) throw new Error('Unknown plant schema column');
  let ready = false;
  let pending;
  let retryAt = 0;

  async function migrate() {
    const columns = await query(`SELECT COLUMN_NAME AS name FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='plants'
        AND COLUMN_NAME IN (${fields.map(() => '?').join(',')})`, fields);
    const existing = new Set(columns.map(column => column.name));
    for (const field of fields) {
      if (existing.has(field)) continue;
      try {
        await query(`ALTER TABLE plants ADD COLUMN ${field} ${columnTypes[field]}`);
      } catch (error) {
        // Another app process may have added the column after the metadata check.
        if (error.code !== 'ER_DUP_FIELDNAME') throw error;
      }
    }
    ready = true;
    return true;
  }

  return async () => {
    if (ready) return true;
    if (Date.now() < retryAt) return false;
    pending ??= migrate().catch(error => {
      if (!denied.has(error.code)) throw error;
      retryAt = Date.now() + 10_000;
      console.warn('[database] Plant schema migration requires ALTER privileges. Run migrations/' + migration + ' in the app database.');
      return false;
    }).finally(() => { pending = undefined; });
    return pending;
  };
}
