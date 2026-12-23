const CDN_SUFFIXES = ['zcdn.me', 'zadn.vn', 'zaloapp.com', 'zalo.me'];
export function validateProfileImageUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || !CDN_SUFFIXES.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))) throw new Error('Nguồn ảnh hồ sơ không được hỗ trợ.');
  return url;
}
export async function fetchProfileImage(value, request = fetch) {
  let url = validateProfileImageUrl(value);
  for (let redirects = 0; redirects <= 2; redirects++) {
    const response = await request(url, { redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif', Referer: 'https://chat.zalo.me/' } });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      url = validateProfileImageUrl(new URL(response.headers.get('location'), url));
      continue;
    }
    const upstreamType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const contentType = upstreamType === 'image/jpg' ? 'image/jpeg' : upstreamType;
    if (!response.ok || !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(contentType)) { await response.body?.cancel(); throw new Error('Không tải được ảnh hồ sơ từ Zalo.'); }
    const chunks = []; let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 4 * 1024 * 1024) throw new Error('Ảnh hồ sơ vượt kích thước cho phép.');
      chunks.push(chunk);
    }
    return { contentType, body: Buffer.concat(chunks) };
  }
  throw new Error('Ảnh hồ sơ chuyển hướng quá nhiều lần.');
}
// Bounded RAM only, keyed by account and subject. Authorization is checked before every use.
export function createProfileImageCache({ ttl = 300000, negativeTtl = 30000, errorTtl = 5000, maxBytes = 32 * 1024 * 1024 } = {}) {
  const entries = new Map(); const pending = new Map(); let bytes = 0;
  function save(key, entry) {
    if (entries.has(key)) { bytes -= entries.get(key).image?.body.length || 0; entries.delete(key); }
    const size = entry.image?.body.length || 0;
    while (entries.size && (entries.size >= 64 || bytes + size > maxBytes)) {
      const first = entries.keys().next().value; bytes -= entries.get(first).image?.body.length || 0; entries.delete(first);
    }
    if (size <= maxBytes) { entries.set(key, entry); bytes += size; }
  }
  return async function load(key, resolveUrl, request = fetch) {
    const existing = entries.get(key);
    if (existing?.expiresAt > Date.now()) { if (existing.error) throw existing.error; return existing.image; }
    if (pending.has(key)) return pending.get(key);
    if (pending.size >= 32) throw new Error('Đang tải nhiều ảnh hồ sơ, vui lòng thử lại.');
    const work = (async () => {
      try {
        const url = await resolveUrl();
        if (!url) { save(key, { expiresAt: Date.now() + negativeTtl, image: null }); return null; }
        let image;
        try { image = await fetchProfileImage(url, request); }
        catch { image = await fetchProfileImage(await resolveUrl(), request); }
        save(key, { expiresAt: Date.now() + ttl, image }); return image;
      } catch (error) { save(key, { expiresAt: Date.now() + errorTtl, error }); throw error; }
    })();
    pending.set(key, work);
    try { return await work; } finally { pending.delete(key); }
  };
}
