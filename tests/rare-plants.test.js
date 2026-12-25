import test from 'node:test';
import assert from 'node:assert/strict';
import { getHomePlants, getPlantCatalog, setRarePlants } from '../server/plant-catalog.js';
import { createPlantSchemaCheck } from '../server/plant-schema.js';

test('rare species sort before pagination and search applies to both groups', async () => {
  const calls = [];
  const query = async (sql, values) => {
    calls.push({ sql, values });
    return sql.includes('COUNT(*)') ? [{ total: 31 }] : [{ code: 'MB046', rare: 1 }];
  };
  const result = await getPlantCatalog(query, { page: '2', q: 'Tulsi' }, { hasNames: true, hasRare: true });
  assert.equal(result.total, 31);
  assert.equal(result.items[0].rare, 1);
  assert.match(calls[0].sql, /SELECT code,name,hindi_name,botanical_name,rare,image_key/);
  assert.match(calls[0].sql, /WHERE active=1 AND \(name LIKE \? OR code LIKE \? OR hindi_name LIKE \? OR botanical_name LIKE \?\) ORDER BY rare DESC,code ASC LIMIT 24 OFFSET 24$/);
  assert.deepEqual(calls[0].values, Array(4).fill('%Tulsi%'));
  assert.deepEqual(calls[1].values, calls[0].values);
  assert.doesNotMatch(calls[0].sql, /token|pdf_key/);
});

test('featured collection retains code ordering, and older schemas fall back safely', async () => {
  const calls = [];
  const query = async sql => { calls.push(sql); return sql.includes('COUNT(*)') ? [{ total: 0 }] : []; };
  await getPlantCatalog(query, { featured: '1' }, { hasNames: true, hasRare: true });
  assert.match(calls[0], /AND featured=1 ORDER BY code ASC LIMIT 24 OFFSET 0/);
  calls.length = 0;
  await getPlantCatalog(query, {}, { hasNames: false, hasRare: false });
  assert.match(calls[0], /NULL AS hindi_name,NULL AS botanical_name,0 AS rare/);
  assert.match(calls[0], /ORDER BY code ASC/);
  assert.doesNotMatch(calls[0], /rare DESC/);
});

test('home showcase gets four published rare and four nonrare featured plants independently', async () => {
  const calls = [];
  const rows = Array.from({ length: 10 }, (_, index) => ({
    code: `MB${String(index + 1).padStart(3, '0')}`,
    active: index !== 0,
    rare: index < 6 ? 1 : 0,
    featured: index !== 1,
  }));
  const query = async sql => {
    calls.push(sql);
    const limit = Number(sql.match(/LIMIT (\d+)$/)[1]);
    return rows.filter(row => row.active &&
      (!sql.includes('rare=1') || row.rare === 1) &&
      (!sql.includes('rare=0') || row.rare === 0) &&
      (!sql.includes('featured=1') || row.featured)).slice(0, limit);
  };
  const result = await getHomePlants(query, { hasNames: true, hasRare: true });
  assert.deepEqual(result.rare.map(row => row.code), ['MB002', 'MB003', 'MB004', 'MB005']);
  assert.deepEqual(result.featured.map(row => row.code), ['MB007', 'MB008', 'MB009', 'MB010']);
  assert.deepEqual(result.carousel.map(row => row.code), ['MB003', 'MB004', 'MB005', 'MB006', 'MB007', 'MB008', 'MB009', 'MB010']);
  assert.match(calls[0], /WHERE active=1 AND rare=1 ORDER BY code ASC LIMIT 4$/);
  assert.match(calls[1], /WHERE active=1 AND featured=1 AND rare=0 ORDER BY code ASC LIMIT 4$/);
  assert.match(calls[2], /WHERE active=1 AND featured=1 ORDER BY code ASC LIMIT 24$/);
  for (const sql of calls) assert.doesNotMatch(sql, /token|pdf_key/);
});

test('home showcase works with no rare column or empty groups', async () => {
  const calls = [];
  const query = async sql => { calls.push(sql); return []; };
  assert.deepEqual(await getHomePlants(query, { hasNames: false, hasRare: false }), { rare: [], featured: [], carousel: [] });
  assert.equal(calls.length, 2);
  for (const sql of calls) {
    assert.match(sql, /NULL AS hindi_name,NULL AS botanical_name,0 AS rare/);
    assert.doesNotMatch(sql, /rare=[01]/);
  }
  calls.length = 0;
  assert.deepEqual(await getHomePlants(query, { hasNames: true, hasRare: true }), { rare: [], featured: [], carousel: [] });
  assert.equal(calls.length, 3);
});

test('rare tag updates only the selected, unique IDs and can clear tags', async () => {
  const calls = [];
  const query = async (sql, values) => { calls.push({ sql, values }); return { affectedRows: 2 }; };
  assert.deepEqual(await setRarePlants(query, { ids: ['1', '14', '1'], rare: true }), { updated: 2 });
  assert.equal(calls[0].sql, 'UPDATE plants SET rare=? WHERE id IN (CAST(? AS UNSIGNED),CAST(? AS UNSIGNED))');
  assert.deepEqual(calls[0].values, [true, '1', '14']);
  await setRarePlants(query, { ids: ['14'], rare: false });
  assert.deepEqual(calls[1].values, [false, '14']);
});

test('rare tag rejects invalid IDs, empty selections, and nonboolean status', async () => {
  const query = async () => assert.fail('Invalid mutation must not execute SQL');
  for (const body of [{ ids: [], rare: true }, { ids: ['1 OR 1=1'], rare: true }, { ids: ['18446744073709551616'], rare: false }, { ids: ['1'], rare: 'false' }]) {
    await assert.rejects(setRarePlants(query, body), { status: 400 });
  }
});

test('rare schema migration adds a boolean default false without changing other plant data', async () => {
  const calls = [];
  const ensure = createPlantSchemaCheck(async (sql, args) => { calls.push({ sql, args }); return []; }, ['rare'], '006-rare-plants.sql');
  assert.equal(await ensure(), true);
  assert.deepEqual(calls[0].args, ['rare']);
  assert.match(calls[1].sql, /ADD COLUMN rare BOOLEAN NOT NULL DEFAULT FALSE$/);
  assert.equal(await ensure(), true);
  assert.equal(calls.length, 2);
});
