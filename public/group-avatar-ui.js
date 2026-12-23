// Display-only enrichment via the existing read-only profile endpoint.
// No store writes, sync/bootstrap calls, SDK changes or persisted avatar cache.
const html = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const safeImage = (url) => /^https:\/\//i.test(String(url || '')) || /^\/api\/profile-image\?/.test(String(url || ''));

export function createGroupAvatarUi({ getJson, getAccountId, isConnected, onChange }) {
  const cache = new Map();
  const expires = new Map();
  const remember = (key, value) => { if (cache.size >= 256 && !cache.has(key)) { const first = cache.keys().next().value; cache.delete(first); expires.delete(first); } cache.set(key, value); expires.set(key, Date.now() + 300000); };
  const queued = new Set();
  const queue = [];
  let running = 0;
  document.addEventListener('error', (event) => {
    if (!(event.target instanceof HTMLImageElement) || !event.target.classList.contains('group-avatar-photo')) return;
    event.target.dataset.failed = 'true';
    if (event.target.dataset.photoType !== 'group') return;
    const root = event.target.closest('.group-avatar');
    const accountId = root?.dataset.groupAccount;
    const threadId = root?.dataset.groupThread;
    const key = `${accountId}:${threadId}`;
    if (accountId !== String(getAccountId())) return;
    if (cache.has(key)) {
      remember(key, { ...cache.get(key), url: '' }); onChange();
    } else if (isConnected() && !queued.has(key)) {
      queued.add(key); queue.push({ key, accountId, threadId }); queueMicrotask(pump);
    } else if (!isConnected()) {
      remember(key, { url: '', members: [] }); onChange();
    }
  }, true);
  const pump = () => {
    while (running < 2 && queue.length) {
      const job = queue.shift();
      if (job.accountId !== String(getAccountId()) || !isConnected()) { queued.delete(job.key); continue; }
      running++;
      getJson(`/api/threads/profile?threadId=${encodeURIComponent(job.threadId)}&accountId=${encodeURIComponent(job.accountId)}&avatarOnly=1`)
        .then((response) => {
          if (job.accountId !== String(getAccountId())) return;
          const item = response.item || {};
          remember(job.key, { url: safeImage(item.avatarUrl) ? item.avatarUrl : '', members: (item.members || []).map((member) => ({ avatarUrl: member.avatarUrl || member.avatar || '', displayName: member.displayName || member.zaloName || '' })) });
          onChange();
        }).catch(() => { if (job.accountId === String(getAccountId())) remember(job.key, { url: '', members: [] }); })
        .finally(() => { queued.delete(job.key); running--; pump(); });
    }
  };
  return {
    render(thread, className = 'avatar', id = '') {
      const accountId = String(getAccountId());
      const key = `${accountId}:${thread.id}`;
      if (expires.get(key) < Date.now()) { cache.delete(key); expires.delete(key); }
      const profile = cache.get(key);
      if (!thread.avatarUrl && !cache.has(key) && !queued.has(key) && accountId && isConnected()) {
        queued.add(key); queue.push({ key, accountId, threadId: thread.id }); queueMicrotask(pump);
      }
      const sourceUrl = profile ? profile.url : thread.avatarUrl || '';
      const url = safeImage(sourceUrl) ? sourceUrl : '';
      const members = (profile?.members?.length ? profile.members : thread.participants || []).filter((member) => safeImage(member.avatarUrl)).slice(0, 4);
      const label = html(thread.title || 'Nhóm Zalo');
      const attributes = `${id ? `id="${html(id)}"` : ''} class="${html(className)} group-avatar${url ? ' has-group-photo' : ' composite-avatar'}" data-group-account="${html(accountId)}" data-group-thread="${html(thread.id)}" role="img" aria-label="Ảnh nhóm ${label}"`;
      if (safeImage(url)) return `<div ${attributes}><img class="group-avatar-photo" data-photo-type="group" src="${html(url)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" /><span class="group-avatar-fallback">${html((thread.title || 'N').slice(0, 1))}</span></div>`;
      if (members.length) return `<div ${attributes} data-members="${members.length}">${members.map((member) => `<span class="group-avatar-tile"><img class="group-avatar-photo" src="${html(member.avatarUrl)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" /><span>${html((member.displayName || 'Z').slice(0, 1))}</span></span>`).join('')}</div>`;
      return `<div ${attributes}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M17 5a3 3 0 0 1 0 6M18 14a6 6 0 0 1 4 6"/></svg></div>`;
    }
  };
}
