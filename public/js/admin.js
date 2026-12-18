// ===== ADMIN PANEL =====
// Only the owner's account sees the button (the server adds `admin` to
// /auth/me for ADMIN_USER_ID) and every call is checked again on the server.
// Opening the panel asks for the password; the admin token lasts 30 minutes
// and lives only in this tab (sessionStorage).
const AdminUI = (() => {
  const KEY = 'gs_admin_token';
  const $ = id => document.getElementById(id);
  const token = () => sessionStorage.getItem(KEY) || '';

  async function call(path, opts = {}) {
    const res = await apiFetch(`/admin${path}`, { ...opts, headers: { 'X-Admin-Token': token() } });
    if (res.adminExpired) { sessionStorage.removeItem(KEY); await unlock(); return { success: false, error: 'Riprova' }; }
    return res;
  }

  function unlock() {
    return new Promise(resolve => {
      // closing the dialog without a password gives up
      document.getElementById('password-dialog')?.addEventListener('close', () => resolve(!!token()), { once: true });
      openPasswordDialog({
        title: 'PANNELLO ADMIN',
        description: 'Per sicurezza inserisci di nuovo la tua password. L\'accesso dura 30 minuti.',
        confirmLabel: 'ENTRA',
        onSubmit: async ({ current }) => {
          const res = await apiFetch('/admin/session', { method: 'POST', body: JSON.stringify({ password: current }) });
          if (!res.success) return res.error || 'Accesso negato';
          sessionStorage.setItem(KEY, res.data.token);
          resolve(true);
          return null;
        }
      });
    });
  }

  // settings button, shown only to the admin account
  function sync() {
    const btn = $('btn-settings-admin');
    const me = window.lastAuthMe && window.lastAuthMe.data;
    if (btn) btn.classList.toggle('hidden', !(me && me.admin));
  }

  const when = iso => iso ? new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-';
  const ACTIONS = { session: 'ACCESSO', session_denied: 'PASSWORD ERRATA', rename: 'RINOMINA', ban: 'SOSPESO', unban: 'RIATTIVATO', clear_scores: 'PUNTEGGI CANCELLATI' };

  async function open() {
    if (!token()) { const ok = await unlock(); if (!ok) return; }
    showScreen('admin');
    await loadStats();
  }

  async function loadStats() {
    const box = $('admin-stats');
    box.innerHTML = '<div class="loading">CARICAMENTO…</div>';
    const res = await call('/stats');
    if (!res.success) { box.innerHTML = `<div class="loading">${escapeHtml(res.error || 'ERRORE')}</div>`; return; }
    const d = res.data;
    const tile = (k, v) => `<div class="adm-tile"><b>${formatNumber(v || 0)}</b><span>${k}</span></div>`;
    const raid = d.raid ? `${Math.round(100 * Math.min(1, (d.raid.damage || 0) / (d.raid.hp || 1)))}% · ${d.raid.defeated_at ? 'ABBATTUTO' : 'IN CORSO'}` : 'NON INIZIATO';
    box.innerHTML = `
      <div class="adm-tiles">
        ${tile('PILOTI', d.players)}${tile('OSPITI', d.guests)}${tile('ATTIVI 24H', d.active_day)}
        ${tile('ATTIVI 7G', d.active_week)}${tile('PARTITE 24H', d.runs_day)}${tile('SFIDA OGGI', d.daily_day)}
      </div>
      <div class="adm-line">RAID DELLA SETTIMANA: ${raid} · SOSPESI: ${d.banned || 0}</div>
      <div class="adm-k">ULTIME AZIONI</div>
      <ul class="adm-log">${(d.log || []).map(l => `<li><span>${when(l.created_at)}</span> ${ACTIONS[l.action] || escapeHtml(l.action)}
        ${l.detail && (l.detail.nickname || l.detail.to) ? `· ${escapeHtml(l.detail.to ? `${l.detail.from} IN ${l.detail.to}` : l.detail.nickname)}` : ''}</li>`).join('') || '<li>Nessuna</li>'}</ul>`;
  }

  async function search() {
    const q = $('admin-q').value.trim();
    const list = $('admin-results');
    list.innerHTML = '<li class="loading">RICERCA…</li>';
    const res = await call(`/find?q=${encodeURIComponent(q)}`);
    if (!res.success) { list.innerHTML = `<li class="loading">${escapeHtml(res.error || 'ERRORE')}</li>`; return; }
    if (!res.data.length) { list.innerHTML = '<li class="loading">NESSUN PILOTA</li>'; return; }
    list.innerHTML = res.data.map(u => `
      <li class="adm-user${u.banned_at ? ' is-banned' : ''}" data-id="${u.id}">
        <div class="adm-user-head"><b>${escapeHtml(u.nickname)}</b>${u.is_guest ? ' <i>OSPITE</i>' : ''}${u.banned_at ? ' <i class="adm-red">SOSPESO</i>' : ''}</div>
        <div class="adm-user-sub">ID ${u.id} · ${u.games_played} PARTITE · RECORD ${formatNumber(u.max_score)} · WAVE ${u.max_wave} · VISTO ${when(u.last_seen_at)}</div>
        ${u.banned_reason ? `<div class="adm-user-sub">MOTIVO: ${escapeHtml(u.banned_reason)}</div>` : ''}
        <div class="adm-user-act">
          <input class="adm-input" maxlength="20" placeholder="NUOVO NICKNAME" data-f="nick">
          <button class="btn btn-ghost btn-small" data-a="rename">RINOMINA</button>
          <button class="btn btn-ghost btn-small" data-a="clear">CANCELLA PUNTEGGI</button>
          ${u.banned_at ? '<button class="btn btn-ghost btn-small" data-a="unban">RIATTIVA</button>'
            : '<input class="adm-input" maxlength="120" placeholder="MOTIVO (FACOLTATIVO)" data-f="reason"><button class="btn btn-ghost btn-small adm-danger" data-a="ban">SOSPENDI</button>'}
        </div>
      </li>`).join('');
    list.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => act(b)));
  }

  async function act(btn) {
    const row = btn.closest('.adm-user');
    const id = row.dataset.id;
    const name = row.querySelector('b').textContent;
    const field = f => (row.querySelector(`[data-f="${f}"]`) || {}).value || '';
    let res;
    if (btn.dataset.a === 'rename') {
      const nickname = field('nick').trim();
      if (!nickname) { arcadeAlert('Scrivi il nuovo nickname'); return; }
      if (!(await arcadeConfirm(`Rinominare ${name} in ${nickname}?`, 'RINOMINA'))) return;
      res = await call('/rename', { method: 'POST', body: JSON.stringify({ userId: id, nickname }) });
    } else if (btn.dataset.a === 'clear') {
      if (!(await arcadeConfirm(`Togliere ${name} da tutte le classifiche? Record, sfide degli ultimi 7 giorni e danni del raid di questa settimana vengono cancellati.`, 'CANCELLA'))) return;
      res = await call('/clear-scores', { method: 'POST', body: JSON.stringify({ userId: id }) });
    } else if (btn.dataset.a === 'ban') {
      if (!(await arcadeConfirm(`Sospendere ${name}? Non potrà più entrare e sparisce dalle classifiche.`, 'SOSPENDI'))) return;
      res = await call('/ban', { method: 'POST', body: JSON.stringify({ userId: id, banned: true, reason: field('reason').trim() }) });
    } else if (btn.dataset.a === 'unban') {
      if (!(await arcadeConfirm(`Riattivare ${name}?`, 'RIATTIVA'))) return;
      res = await call('/ban', { method: 'POST', body: JSON.stringify({ userId: id, banned: false }) });
    }
    if (!res || !res.success) { arcadeAlert((res && res.error) || 'Operazione non riuscita'); return; }
    arcadeAlert('[[check]] Fatto');
    search();
    loadStats();
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('btn-settings-admin')?.addEventListener('click', () => {
      document.getElementById('settings-overlay').classList.add('hidden');
      open();
    });
    $('admin-back')?.addEventListener('click', () => showMainMenu());
    $('admin-search-form')?.addEventListener('submit', e => { e.preventDefault(); search(); });
    $('admin-refresh')?.addEventListener('click', loadStats);
  });

  return { open, sync };
})();
window.AdminUI = AdminUI;
