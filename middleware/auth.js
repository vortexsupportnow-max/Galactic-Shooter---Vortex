'use strict';

const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config');
const { getDB } = require('../db/database');
const { tokenVersionMatches } = require('../lib/session');

module.exports = async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ success: false, error: 'Accesso richiesto' });
  }

  const token = authHeader.split(' ')[1];
  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
    if (!decoded || !['string', 'number'].includes(typeof decoded.userId) || String(decoded.userId).length === 0) {
      return res.status(401).json({ success: false, error: 'Sessione non valida' });
    }
  } catch (err) {
    return res.status(401).json({ success: false, error: 'Sessione non valida' });
  }

  // Check the account on every protected request. This makes account deletion,
  // password changes and "sign out everywhere" take effect immediately for
  // previously issued JWTs instead of waiting for them to expire.
  try {
    const { data: user, error } = await getDB()
      .from('users')
      .select('id, token_version, banned_at')
      .eq('id', decoded.userId)
      .maybeSingle();

    if (error) {
      console.error('[auth] account existence check failed:', error.message);
      return res.status(503).json({
        success: false,
        error: 'Accesso temporaneamente non disponibile'
      });
    }
    if (!user || !tokenVersionMatches(decoded, user)) {
      return res.status(401).json({ success: false, error: 'Sessione non valida' });
    }
    if (user.banned_at) {
      return res.status(401).json({ success: false, error: 'Account sospeso' });
    }

    req.user = decoded;
    return next();
  } catch (err) {
    console.error('[auth] account existence check failed:', err && err.message);
    return res.status(503).json({
      success: false,
      error: 'Accesso temporaneamente non disponibile'
    });
  }
};
