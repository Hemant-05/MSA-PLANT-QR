export const plantPageSize = 24;

// Order the complete matching result on the server before applying pagination.
// Home's featured collection keeps its existing ordering.
export async function getPlantCatalog(query, params, { hasNames, hasRare }) {
  const page = Math.min(100000, Math.max(1, parseInt(params.page, 10) || 1));
  const search = '%' + String(params.q || '').slice(0, 100) + '%';
  const featured = params.featured === '1';
  const nameColumns = hasNames ? 'hindi_name,botanical_name' : 'NULL AS hindi_name,NULL AS botanical_name';
  const rareColumn = hasRare ? 'rare' : '0 AS rare';
  const where = 'active=1 AND (name LIKE ? OR code LIKE ?' +
    (hasNames ? ' OR hindi_name LIKE ? OR botanical_name LIKE ?' : '') + ')' +
    (featured ? ' AND featured=1' : '');
  const terms = Array(hasNames ? 4 : 2).fill(search);
  const order = hasRare && !featured ? 'rare DESC,code ASC' : 'code ASC';
  const [items, totals] = await Promise.all([
    query(`SELECT code,name,${nameColumns},${rareColumn},image_key FROM plants WHERE ${where} ORDER BY ${order} LIMIT ${plantPageSize} OFFSET ${(page - 1) * plantPageSize}`, terms),
    query(`SELECT COUNT(*) total FROM plants WHERE ${where}`, terms),
  ]);
  return { items, total: totals[0].total };
}

// Only authenticated admin routes call this mutation. Preserve every other
// plant field, particularly its immutable QR token and published state.
export async function setRarePlants(query, body) {
  const { ids, rare } = body ?? {};
  const validId = id => typeof id === 'string' && /^[1-9]\d{0,19}$/.test(id) && BigInt(id) <= 18446744073709551615n;
  if (typeof rare !== 'boolean' || !Array.isArray(ids) || !ids.length || ids.length > 60000 || !ids.every(validId)) {
    throw Object.assign(new Error('Select valid plant records and a rare species status.'), { status: 400 });
  }
  const targets = [...new Set(ids)];
  const result = await query(`UPDATE plants SET rare=? WHERE id IN (${targets.map(() => 'CAST(? AS UNSIGNED)').join(',')})`, [rare, ...targets]);
  return { updated: result.affectedRows };
}
