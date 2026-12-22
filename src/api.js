import { useEffect, useState } from 'react';

export const media = key => '/media/' + encodeURIComponent(key);

export function imageSource(key, widths) {
  // GIFs use the original file so every animation frame is preserved.
  if (!/^[a-f0-9]{48}\.(?:jpg|png|webp)$/.test(key)) return { src: media(key) };
  const variant = width => '/media/thumb/v1/' + width + '/' + key;
  return {
    src: variant(widths[0]),
    srcSet: widths.map(width => variant(width) + ' ' + width + 'w').join(', '),
  };
}

export async function api(endpoint, options) {
  const response = await fetch('/api' + endpoint, options);
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    const error = new Error(data?.error || 'The server could not complete the request. Try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export function json(method, body) {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

export function useLoad(endpoint) {
  const [result, setResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    api(endpoint, { signal: controller.signal }).then(
      data => setResult({ endpoint, data }),
      error => {
        if (!controller.signal.aborted) setResult({ endpoint, error });
      },
    );
    return () => controller.abort();
  }, [endpoint]);

  return result?.endpoint === endpoint ? [result.data, result.error] : [];
}
