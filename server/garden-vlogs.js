import { gardenPlaylist, gardenVlogFallback } from '../shared/garden-vlogs.js';

const feedUrl = 'https://www.youtube.com/feeds/videos.xml?playlist_id=' + gardenPlaylist;
const namedEntities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const editorTitles = new Map(gardenVlogFallback.map(video => [video.id, video]));

function readField(entry, tag) {
  const value = entry.match(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>'))?.[1]?.trim() || '';
  if (value.startsWith('<![CDATA[') && value.endsWith(']]>')) return value.slice(9, -3);
  return value.replace(/&(amp|lt|gt|quot|apos|#x[\da-f]+|#\d+);/gi, (entity, code) => {
    if (Object.hasOwn(namedEntities, code)) return namedEntities[code];
    const point = code.startsWith('#x') ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
  });
}

export function createGardenVlogFeed(fetchFeed = fetch) {
  let videos = gardenVlogFallback;
  let refreshAfter = 0;
  let pending;

  async function refresh() {
    try {
      const response = await fetchFeed(feedUrl, { signal: AbortSignal.timeout(4500) });
      if (!response.ok) throw new Error('Feed unavailable');
      const xml = await response.text();
      const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, entry]) => ({
        id: readField(entry, 'yt:videoId'),
        title: readField(entry, 'title'),
        published: Date.parse(readField(entry, 'published')),
      })).filter(video => /^[\w-]{11}$/.test(video.id) && video.title && Number.isFinite(video.published));
      if (!entries.length) throw new Error('Feed contains no usable videos');
      entries.sort((a, b) => b.published - a.published);
      videos = [...new Map(entries.map(video => [video.id, video])).values()].slice(0, 6)
        .map(({ id, title }) => editorTitles.get(id) || { id, title });
      refreshAfter = Date.now() + 15 * 60_000;
    } catch {
      refreshAfter = Date.now() + 60_000;
    }
    return videos;
  }

  return async () => {
    if (Date.now() < refreshAfter) return videos;
    pending ??= refresh().finally(() => { pending = undefined; });
    return pending;
  };
}
