'use strict';

// Who is the admin, and the short-lived admin session.
//
// Admin rights never come from the database or from the client: only the
// account whose id is in the ADMIN_USER_ID environment variable (set by the
// owner in Vercel) is the admin. Even that account must type its password
// again to open the panel, which gives a separate token valid for 30 minutes,
// signed with its own key and tied to the account's token_version (a password
// change or "sign out everywhere" ends it too).

const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config');

const ADMIN_TOKEN_TTL = '30m';
const BANNED_MESSAGE = 'Questo account è stato sospeso. Per chiarimenti scrivi all\'indirizzo nella pagina Privacy.';
const adminKey = () => `${JWT_SECRET}|admin-panel`;

function adminId() {
  const id = String(process.env.ADMIN_USER_ID || '').trim();
  return /^\d+$/.test(id) ? id : null;
}
function isAdminId(userId) {
  const id = adminId();
  return !!id && userId != null && String(userId) === id;
}

function signAdminToken(user) {
  return jwt.sign({ adm: String(user.id), tv: user.token_version || 0 }, adminKey(), { expiresIn: ADMIN_TOKEN_TTL });
}
// returns the decoded token or null
function verifyAdminToken(token, user) {
  try {
    const d = jwt.verify(String(token || ''), adminKey());
    if (!d || d.adm !== String(user.id) || (d.tv || 0) !== (user.token_version || 0)) return null;
    return d;
  } catch (e) { return null; }
}

module.exports = { ADMIN_TOKEN_TTL, BANNED_MESSAGE, adminId, isAdminId, signAdminToken, verifyAdminToken };
