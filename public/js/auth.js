// ===== AUTH MODULE =====

function showLoginScreen() {
  showScreen('login');
  if (typeof ChallengeUI !== 'undefined') ChallengeUI.showInvite();
  document.getElementById('login-error').textContent = '';
  document.getElementById('login-nickname').value = '';
  document.getElementById('login-password').value = '';
}

// claim: a guest saving their progress (same form, same account row)
let registerClaimMode = false;
function showRegisterScreen(opts = {}) {
  registerClaimMode = !!opts.claim;
  showScreen('register');
  document.getElementById('reg-error').textContent = '';
  document.getElementById('reg-nickname').value = '';
  document.getElementById('reg-password').value = '';
  const accept = document.getElementById('reg-accept');
  if (accept) accept.checked = false;
  const title = document.getElementById('reg-title');
  if (title) title.textContent = registerClaimMode ? 'SALVA I PROGRESSI' : 'NUOVO PILOTA';
  const hint = document.getElementById('reg-claim-hint');
  if (hint) hint.classList.toggle('hidden', !registerClaimMode);
  document.getElementById('register-btn').textContent = registerClaimMode ? 'SALVA' : 'CREA';
}

function showRecoverScreen() {
  showScreen('recover');
  document.getElementById('recover-error').textContent = '';
  document.getElementById('recover-nickname').value = '';
  document.getElementById('recover-code').value = '';
  document.getElementById('recover-password').value = '';
}

// Shows the code and waits for the player to confirm they wrote it down. Resolves
// only on acknowledgement, so the caller can hold the flow until then.
function showRecoveryCode(code) {
  return new Promise(resolve => {
    const overlay = document.getElementById('recovery-code-overlay');
    const check = document.getElementById('recovery-ack-check');
    const done = document.getElementById('recovery-done');
    const copy = document.getElementById('recovery-copy');

    document.getElementById('recovery-code-value').textContent = code;
    check.checked = false;
    done.disabled = true;
    copy.textContent = 'COPIA';
    overlay.classList.remove('hidden');

    const onCheck = () => { done.disabled = !check.checked; };
    const onCopy = async () => {
      try {
        await navigator.clipboard.writeText(code);
        copy.textContent = 'COPIATO [[check]]';
      } catch (e) {
        copy.textContent = 'COPIA NON RIUSCITA';
      }
    };
    const cleanup = () => {
      check.removeEventListener('change', onCheck);
      copy.removeEventListener('click', onCopy);
      done.removeEventListener('click', onDone);
    };
    const onDone = () => {
      if (!check.checked) return;
      cleanup();
      overlay.classList.add('hidden');
      resolve();
    };

    check.addEventListener('change', onCheck);
    copy.addEventListener('click', onCopy);
    done.addEventListener('click', onDone);
  });
}

async function handleRecover() {
  const nickname = document.getElementById('recover-nickname').value.trim();
  const code = document.getElementById('recover-code').value.trim();
  const password = document.getElementById('recover-password').value;
  const errEl = document.getElementById('recover-error');

  if (!nickname || !code || !password) { errEl.textContent = 'COMPILA TUTTI I CAMPI'; return; }
  if (password.length < 8) { errEl.textContent = 'PASSWORD: MINIMO 8 CARATTERI'; return; }

  const btn = document.getElementById('recover-btn');
  btn.textContent = '...';
  btn.disabled = true;

  const res = await apiFetch('/auth/recover', {
    method: 'POST',
    body: JSON.stringify({ nickname, code, newPassword: password })
  });

  btn.textContent = 'RECUPERA';
  btn.disabled = false;

  if (res.success) {
    setToken(res.data.token);
    setNickname(res.data.nickname);
    // The used code is now dead — hand over the replacement before moving on
    setGuest(false);
    if (res.data.recoveryCode) await showRecoveryCode(res.data.recoveryCode);
    afterSignIn();
  } else {
    errEl.textContent = res.error || 'RECUPERO FALLITO';
  }
}

function initAuthHandlers() {
  const deleteDialog = document.getElementById('delete-account-dialog');
  const deleteForm = document.getElementById('delete-account-form');
  let deleting = false;
  document.getElementById('btn-delete-account').addEventListener('click', async () => {
    if (isGuest()) {
      if (!(await arcadeConfirm('Eliminare l\'account ospite e tutti i progressi? Non si può annullare.', 'ELIMINA'))) return;
      const res = await apiFetch('/auth/guest', { method: 'DELETE', body: JSON.stringify({ confirmation: 'ELIMINA' }) });
      if (!res.success) { arcadeAlert(res.error || 'Eliminazione non riuscita. Riprova.'); return; }
      clearToken(); setNickname(''); setGuest(false);
      window.location.reload();
      return;
    }
    deleteForm.reset();
    document.getElementById('delete-account-error').textContent = '';
    deleteDialog.showModal();
  });
  document.getElementById('delete-account-cancel').addEventListener('click', () => deleteDialog.close());
  deleteDialog.addEventListener('cancel', e => { if (deleting) e.preventDefault(); });
  deleteForm.addEventListener('submit', async e => {
    e.preventDefault();
    if (deleting || !deleteForm.reportValidity()) return;
    deleting = true;
    const confirm = document.getElementById('delete-account-confirm');
    const cancel = document.getElementById('delete-account-cancel');
    const password = document.getElementById('delete-account-password');
    confirm.disabled = cancel.disabled = true;
    confirm.textContent = 'ELIMINAZIONE…';
    document.getElementById('delete-account-error').textContent = '';
    const res = await apiFetch('/auth/account', {
      method: 'DELETE',
      body: JSON.stringify({ password: password.value, confirmation: 'ELIMINA' })
    });
    password.value = '';
    deleting = false;
    confirm.disabled = cancel.disabled = false;
    confirm.textContent = 'ELIMINA DEFINITIVAMENTE';
    if (res.success) {
      const nickname = getNickname();
      localStorage.removeItem(`gs_loadout_${nickname}`);
      localStorage.removeItem(`gs_tutorial_done_${nickname}`);
      Object.keys(localStorage).filter(key => key.startsWith('gs_season_intro_') && key.endsWith(`_${nickname}`))
        .forEach(key => localStorage.removeItem(key));
      clearToken();
      setNickname('');
      // Reload also drops all cached profile, pass and game data from memory.
      window.location.reload();
    } else if (!getToken()) {
      deleteDialog.close();
    } else {
      document.getElementById('delete-account-error').textContent = res.error || 'Eliminazione non riuscita. Riprova.';
    }
  });
  document.getElementById('login-btn').addEventListener('click', handleLogin);
  document.getElementById('login-nickname').addEventListener('keydown', e => { if (e.key === 'Enter') handleLogin(); });
  document.getElementById('login-password').addEventListener('keydown', e => { if (e.key === 'Enter') handleLogin(); });

  document.getElementById('register-btn').addEventListener('click', handleRegister);
  document.getElementById('reg-nickname').addEventListener('keydown', e => { if (e.key === 'Enter') handleRegister(); });
  document.getElementById('reg-password').addEventListener('keydown', e => { if (e.key === 'Enter') handleRegister(); });

  document.getElementById('goto-register').addEventListener('click', showRegisterScreen);
  document.getElementById('goto-login').addEventListener('click', () => (registerClaimMode ? showMainMenu() : showLoginScreen()));

  document.getElementById('goto-recover').addEventListener('click', showRecoverScreen);
  document.getElementById('recover-back').addEventListener('click', showLoginScreen);
  document.getElementById('recover-btn').addEventListener('click', handleRecover);
  document.getElementById('recover-password').addEventListener('keydown', e => { if (e.key === 'Enter') handleRecover(); });
}

async function handleLogin() {
  const nickname = document.getElementById('login-nickname').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl = document.getElementById('login-error');

  if (!nickname || !password) { errEl.textContent = 'COMPILA TUTTI I CAMPI'; return; }

  const btn = document.getElementById('login-btn');
  btn.textContent = '...';
  btn.disabled = true;

  const res = await apiFetch('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ nickname, password })
  });

  btn.textContent = 'ENTRA';
  btn.disabled = false;

  if (res.success) {
    setToken(res.data.token);
    setNickname(res.data.nickname);
    setGuest(false);
    // Accounts created before recovery codes existed are issued one here
    if (res.data.recoveryCode) await showRecoveryCode(res.data.recoveryCode);
    await showRenameNotice(res.data.renamedTo);
    afterSignIn();
  } else {
    errEl.textContent = res.error || 'Accesso non riuscito';
  }
}

async function handleRegister() {
  const nickname = document.getElementById('reg-nickname').value.trim();
  const password = document.getElementById('reg-password').value;
  const errEl = document.getElementById('reg-error');

  if (!nickname || !password) { errEl.textContent = 'COMPILA TUTTI I CAMPI'; return; }
  if (nickname.length < 3) { errEl.textContent = 'NICKNAME TROPPO CORTO'; return; }
  if (password.length < 8) { errEl.textContent = 'PASSWORD: MINIMO 8 CARATTERI'; return; }
  const accept = document.getElementById('reg-accept');
  if (accept && !accept.checked) { errEl.textContent = 'SPUNTA LA CASELLA SU ETÀ E TERMINI'; accept.focus(); return; }

  const btn = document.getElementById('register-btn');
  btn.textContent = '...';
  btn.disabled = true;

  const claim = registerClaimMode && isGuest();
  const res = await apiFetch(claim ? '/auth/claim-guest' : '/auth/register', {
    method: 'POST',
    body: JSON.stringify({ nickname, password, acceptTerms: Boolean(accept && accept.checked) })
  });

  btn.textContent = claim ? 'SALVA' : 'CREA';
  btn.disabled = false;

  if (res.success) {
    setToken(res.data.token);
    setNickname(res.data.nickname);
    setGuest(false);
    registerClaimMode = false;
    if (res.data.recoveryCode) await showRecoveryCode(res.data.recoveryCode);
    if (claim) {
      showMainMenu();
      arcadeAlert(`PROGRESSI SALVATI\nOra sei ${res.data.nickname}: entri con nickname e password da qualsiasi dispositivo e compari in classifica.`);
    } else {
      afterSignIn();
    }
  } else {
    errEl.textContent = res.error || 'Registrazione non riuscita';
  }
}

// ===== ACCOUNT SECURITY =====
const IS_SANDBOX = typeof window !== 'undefined' && !!window.SandboxServer;

// One dialog for every action that needs the password. onSubmit gets
// { current, next } and returns an error message, or null to close.
function openPasswordDialog({ title, description, withNew = false, confirmLabel = 'CONFERMA', onSubmit }) {
  const dialog = document.getElementById('password-dialog');
  // Page cached from an older version: reload to get the dialog
  if (!dialog) { location.reload(); return; }
  const form = document.getElementById('password-dialog-form');
  const current = document.getElementById('password-dialog-current');
  const next = document.getElementById('password-dialog-new');
  const repeat = document.getElementById('password-dialog-repeat');
  const error = document.getElementById('password-dialog-error');
  const confirm = document.getElementById('password-dialog-confirm');
  const cancel = document.getElementById('password-dialog-cancel');

  form.reset();
  error.textContent = '';
  document.getElementById('password-dialog-title').textContent = title;
  document.getElementById('password-dialog-description').textContent = description || '';
  document.getElementById('password-dialog-new-fields').hidden = !withNew;
  next.required = repeat.required = withNew;
  confirm.textContent = confirmLabel;

  let busy = false;
  const close = () => { form.onsubmit = null; cancel.onclick = null; dialog.onclose = null; form.reset(); };
  cancel.onclick = () => { if (!busy) dialog.close(); };
  dialog.oncancel = e => { if (busy) e.preventDefault(); };
  dialog.onclose = close;
  form.onsubmit = async e => {
    e.preventDefault();
    if (busy || !form.reportValidity()) return;
    if (withNew && next.value !== repeat.value) { error.textContent = 'Le due password nuove non coincidono.'; return; }
    busy = true;
    confirm.disabled = cancel.disabled = true;
    error.textContent = '';
    const message = await onSubmit({ current: current.value, next: next.value });
    busy = false;
    confirm.disabled = cancel.disabled = false;
    if (message) { error.textContent = message; current.value = ''; current.focus(); }
    else if (dialog.open) dialog.close();
  };
  dialog.showModal();
  current.focus();
}

function setAccountStatus(text) {
  const el = document.getElementById('account-security-status');
  if (el) el.textContent = text;
}

function openChangePassword() {
  openPasswordDialog({
    title: 'CAMBIA PASSWORD',
    description: 'Dopo il cambio verrai disconnesso da tutti gli altri dispositivi.',
    withNew: true,
    confirmLabel: 'CAMBIA PASSWORD',
    onSubmit: async ({ current, next }) => {
      const res = await apiFetch('/auth/change-password', {
        method: 'POST', body: JSON.stringify({ currentPassword: current, newPassword: next })
      });
      if (!res.success) return getToken() ? (res.error || 'Cambio non riuscito. Riprova.') : null;
      setToken(res.data.token);
      setAccountStatus('Password cambiata. Gli altri dispositivi sono stati disconnessi.');
      return null;
    }
  });
}

async function logoutEverywhere() {
  if (!await arcadeConfirm('Vuoi uscire da tutti gli altri dispositivi? Qui resterai connesso.', 'ESCI OVUNQUE')) return;
  const res = await apiFetch('/auth/logout-all', { method: 'POST', body: '{}' });
  if (res.success) {
    setToken(res.data.token);
    setAccountStatus('Fatto: tutti gli altri dispositivi sono stati disconnessi.');
  } else if (getToken()) {
    setAccountStatus(res.error || 'Operazione non riuscita. Riprova.');
  }
}

// The admin changed this player's nickname (the old one still signs in):
// say the new one once, so the player uses it from now on.
async function showRenameNotice(newNickname) {
  if (!newNickname) return;
  await arcadeAlert(`IL TUO NICKNAME È CAMBIATO\nOra ti chiami ${newNickname}.\nUsa questo nome per accedere, la password è la stessa.`);
}

// Asks returning players once to accept an updated privacy notice / terms.
const TERMS_VERSION = '2026-12-12'; // keep in sync with lib/session.js
async function maybeShowTermsNotice() {
  if (IS_SANDBOX || !getToken()) return;
  const fresh = window.lastAuthMe && Date.now() - window.lastAuthMe.at < 30000;
  const me = fresh ? { success: true, data: window.lastAuthMe.data } : await apiFetch('/auth/me');
  if (!me.success || !me.data || !me.data.termsOutdated) return;
  const dialog = document.getElementById('terms-dialog');
  const error = document.getElementById('terms-dialog-error');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  await new Promise(resolve => {
    const form = document.getElementById('terms-dialog-form');
    dialog.oncancel = e => e.preventDefault(); // an answer is needed
    form.onsubmit = async e => {
      e.preventDefault();
      const res = await apiFetch('/auth/accept-terms', { method: 'POST', body: JSON.stringify({ version: TERMS_VERSION }) });
      if (res.success || !getToken()) { dialog.close(); resolve(); }
      else error.textContent = res.error || 'Non è stato possibile salvare. Riprova.';
    };
    dialog.showModal();
  });
}

function initAccountSecurityHandlers() {
  const changeBtn = document.getElementById('btn-change-password');
  const logoutAllBtn = document.getElementById('btn-logout-all');
  // A page cached from before these buttons existed must still start
  if (!changeBtn || !logoutAllBtn) return;
  if (IS_SANDBOX) { changeBtn.hidden = true; logoutAllBtn.hidden = true; return; }

  changeBtn.addEventListener('click', openChangePassword);
  logoutAllBtn.addEventListener('click', logoutEverywhere);
}
