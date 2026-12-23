// Shared URL semantics for the browser entrypoint and server HTML fallback.
export function versionFromScriptSrc(src, base = 'https://workspace.invalid/') {
  try { const url = new URL(String(src || ''), base); return url.pathname.endsWith('/app.js') ? url.searchParams.get('v') || null : null; }
  catch { return null; }
}
function decodeHtmlAttribute(value) {
  return value.replace(/&(?:amp|quot|apos|lt|gt|#\d+|#x[0-9a-f]+);/gi, entity => {
    const key = entity.slice(1, -1).toLowerCase();
    const named = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };
    if (named[key]) return named[key];
    const code = key.startsWith('#x') ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : '\ufffd';
  });
}
export function resolveAppVersion({ override, html = '', fallback = 'dev' } = {}) {
  if (override) return String(override);
  for (const match of String(html).matchAll(/<script\b[^>]*\bsrc\s*=\s*(["'])(.*?)\1/gi)) {
    const version = versionFromScriptSrc(decodeHtmlAttribute(match[2]));
    if (version) return version;
  }
  return String(fallback);
}
