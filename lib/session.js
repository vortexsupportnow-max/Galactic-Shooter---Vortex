'use strict';

const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config');

// Bump when privacy.html or termini.html change in a way players must accept again.
const TERMS_VERSION = '2026-12-02';

const TOKEN_TTL = '7d';

// Every token carries the account's token_version ("tv"). The auth middleware
// rejects tokens whose tv no longer matches, so bumping the column signs the
// account out everywhere. Tokens issued before this existed have no tv: they
// count as version 0, which is what every account starts at.
function signSession(user) {
  return jwt.sign(
    { userId: user.id, nickname: user.nickname, tv: user.token_version || 0 },
    JWT_SECRET,
    { expiresIn: TOKEN_TTL }
  );
}

function tokenVersionMatches(decoded, user) {
  return (Number(decoded.tv) || 0) === (Number(user.token_version) || 0);
}

module.exports = { signSession, tokenVersionMatches, TERMS_VERSION };
