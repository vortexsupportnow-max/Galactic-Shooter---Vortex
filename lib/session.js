'use strict';

const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config');

// Bump when privacy.html or termini.html change in a way players must accept again.
const TERMS_VERSION = '2026-12-12';

const TOKEN_TTL = '7d';
// A guest has no password to sign in again with: the token on the device IS
// the account, so it lives as long as the account can (30 days unused, see
// lib/inactivity.js, renewed by every app start).
const GUEST_TOKEN_TTL = '400d';

// Every token carries the account's token_version ("tv"). The auth middleware
// rejects tokens whose tv no longer matches, so bumping the column signs the
// account out everywhere. Tokens issued before this existed have no tv: they
// count as version 0, which is what every account starts at.
function signSession(user) {
  return jwt.sign(
    { userId: user.id, nickname: user.nickname, tv: user.token_version || 0 },
    JWT_SECRET,
    { expiresIn: user.is_guest ? GUEST_TOKEN_TTL : TOKEN_TTL }
  );
}

function tokenVersionMatches(decoded, user) {
  return (Number(decoded.tv) || 0) === (Number(user.token_version) || 0);
}

module.exports = { signSession, tokenVersionMatches, TERMS_VERSION };
