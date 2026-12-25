function lineText(items) {
  let end = -Infinity;
  return [...items].sort((a, b) => a.transform[4] - b.transform[4]).map(item => {
    const x = item.transform[4];
    const gap = x - end > Math.max(2, item.height * .15) ? ' ' : '';
    end = x + item.width;
    return gap + item.str;
  }).join('').replace(/\s+/g, ' ').trim();
}

export function readPlantHeading(items, [left, bottom, right, top]) {
  const width = right - left;
  const header = items.filter(item => item.str && item.transform[5] > bottom + (top - bottom) * .79);
  const ids = new Set(header.flatMap(item => item.str.match(/\bMB\s*\d{2,}\b/gi) || [])
    .map(id => id.replace(/\s/g, '').toUpperCase()));
  if (ids.size !== 1) throw new Error('Could not identify one plant ID in the page-two heading.');

  const title = header.filter(item => item.transform[4] < left + width * .32 && item.height >= width * .022 && /\p{L}/u.test(item.str))
    .sort((a, b) => b.height - a.height)[0];
  if (!title) throw new Error('Could not read the plant name on page two.');
  const baseline = title.transform[5];
  const titleItems = header.filter(item => Math.abs(item.transform[5] - baseline) < 2 && (!item.height || item.height >= title.height * .65));
  const text = lineText(titleItems);
  const separator = text.search(/[|｜]/u);
  const firstHindi = text.search(/\p{Script=Devanagari}/u);
  const split = separator >= 0 ? separator : firstHindi;
  const name = (split >= 0 ? text.slice(0, split) : text).trim();
  if (!name || name.length > 255) throw new Error('Could not read the English plant name on page two.');
  const rawHindi = split < 0 ? '' : text.slice(split + Number(separator >= 0)).trim();
  const hindi_name = /\p{Script=Devanagari}/u.test(rawHindi) && !/[\u0000-\u001f\ufffd]/u.test(rawHindi)
    && rawHindi.length <= 255 ? rawHindi.normalize('NFC') : '';
  const hindiGlyphs = hindi_name ? [] : titleItems.filter(item => /[\p{Script=Devanagari}\u0000\ufffd]/u.test(item.str));

  const subtitle = header.filter(item => item.transform[4] < left + width * .17
    && baseline - item.transform[5] > title.height * .28 && baseline - item.transform[5] < title.height * 2.2
    && item.height >= width * .01 && item.height < title.height && /^[A-Z][a-z]+[\s.]|^[×✕]\s*[A-Z]/u.test(item.str.trim()))
    .sort((a, b) => b.transform[5] - a.transform[5])[0];
  const botanical = subtitle ? lineText(header.filter(item =>
    Math.abs(item.transform[5] - subtitle.transform[5]) < 1.5
    && item.transform[4] < left + width * .95
    && (!item.height || item.fontName === subtitle.fontName))) : '';
  const botanical_name = botanical.length <= 255 && /[a-z]+\s+[a-z]/i.test(botanical) ? botanical : '';
  const hindiRegion = hindiGlyphs.length ? [
    Math.max(left, Math.min(...hindiGlyphs.map(item => item.transform[4])) - 5),
    baseline - title.height * .35,
    Math.min(right, Math.max(...hindiGlyphs.map(item => item.transform[4] + item.width)) + 6),
    baseline + title.height * 1.35,
  ] : null;
  return { code: [...ids][0], name, hindi_name, botanical_name, hindiRegion };
}
/** Read a taxonomic family only when an explicit Family field appears.
 * Do not infer a family from the species name or unrelated prose. */
export function readPlantFamily(items) {
  const sorted = items.filter(item => item.str?.trim() && item.transform)
    .sort((a, b) => b.transform[5] - a.transform[5]);
  const groups = [];
  for (const item of sorted) {
    const group = groups.at(-1);
    if (group && Math.abs(group[0].transform[5] - item.transform[5]) <= 2) group.push(item);
    else groups.push([item]);
  }
  const lines = groups.map(lineText);
  // Botanical families normally end in -aceae; accept recognized alternative
  // nomenclature when it is explicitly printed on the plant guide.
  const taxon = /^([A-Za-z]+aceae|Leguminosae|Compositae|Gramineae|Cruciferae|Labiatae|Umbelliferae|Palmae|Guttiferae)\b/i;
  const values = new Map();
  for (let i = 0; i < lines.length; i++) {
    const field = /\b(?:plant\s+|botanical\s+)?family\s*[:：–—-]\s*/i.exec(lines[i])
      || /^(?:plant\s+|botanical\s+)?family(?:\s+|$)/i.exec(lines[i]);
    if (!field) continue;
    const remainder = lines[i].slice(field.index + field[0].length).trim();
    const value = (remainder || lines[i + 1] || '').match(taxon)?.[1];
    if (value) values.set(value.toLowerCase(), value[0].toUpperCase() + value.slice(1).toLowerCase());
  }
  return values.size === 1 ? [...values.values()][0] : '';
}
