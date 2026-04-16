/**
 * JWT token utilities
 * Handles token generation and verification
 */

const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const config = require('../config');

/**
 * Generate a unique JWT ID (jti) for token rotation / blacklisting.
 */
const generateJti = () => crypto.randomUUID();

/**
 * Generate access token
 */
const generateAccessToken = (payload) => {
  return jwt.sign(payload, config.jwt.accessSecret, {
    expiresIn: config.jwt.expiresIn,
  });
};

/**
 * Generate refresh token
 */
const generateRefreshToken = (payload) => {
  return jwt.sign(
    { ...payload, jti: generateJti() },
    config.jwt.refreshSecret,
    { expiresIn: config.jwt.refreshExpiresIn },
  );
};

/**
 * Generate both access and refresh tokens
 */
const generateTokenPair = (user) => {
  const payload = {
    id: user.id,
    email: user.email,
  };

  return {
    accessToken: generateAccessToken(payload),
    refreshToken: generateRefreshToken({ ...payload, type: 'refresh' }),
  };
};

/**
 * Verify a token
 * @param {string} token - JWT token to verify
 * @param {string} [secret] - Optional secret override (e.g. refreshSecret for refresh tokens)
 */
const verifyToken = (token, secret) => {
  return jwt.verify(token, secret || config.jwt.accessSecret);
};

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  generateTokenPair,
  verifyToken,
};
