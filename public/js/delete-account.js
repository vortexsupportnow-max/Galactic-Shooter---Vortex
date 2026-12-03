'use strict';

const form = document.getElementById('delete-form');
const button = document.getElementById('submit-button');
const message = document.getElementById('form-message');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  message.textContent = '';
  message.className = 'message';

  const nickname = document.getElementById('nickname').value.trim();
  const code = document.getElementById('code').value.trim();
  const confirmation = document.getElementById('confirmation').value.trim();

  if (!nickname || !code || confirmation !== 'ELIMINA') {
    message.textContent = 'Controlla i campi e digita ELIMINA per confermare.';
    message.classList.add('error');
    return;
  }

  button.disabled = true;
  button.textContent = 'Eliminazione in corso…';
  try {
    const response = await fetch('/api/auth/account/delete-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname, code, confirmation })
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.error || 'Non è stato possibile completare la richiesta.');
    }
    form.reset();
    form.querySelectorAll('input').forEach((input) => { input.disabled = true; });
    message.textContent = 'Account eliminato. I dati di gioco collegati sono stati rimossi dal database.';
    message.classList.add('success');
    button.hidden = true;
  } catch (error) {
    message.textContent = error.message || 'Errore temporaneo. Riprova più tardi.';
    message.classList.add('error');
    button.disabled = false;
    button.textContent = 'Elimina definitivamente l\'account';
  }
});
