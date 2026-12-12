/* ============================================================
   Dar Al Ghuraba Books — Payment Security Middleware
   ============================================================
   Webhook signature verification for payment gateways.
   Follows SRP: only responsible for payment security logic.
   ============================================================ */
const crypto = require('crypto');

/**
 * Verify JazzCash webhook signature (HMAC-SHA256).
 * JazzCash sends a hash in pp_SecureHash field.
 */
function verifyJazzCashSignature(payload, integritySalt) {
  if (!integritySalt) return false;

  try {
    // JazzCash constructs hash from sorted key-value pairs
    const sortedKeys = Object.keys(payload)
      .filter((key) => key !== 'pp_SecureHash' && payload[key] !== '')
      .sort();

    const hashString = integritySalt + '&' + sortedKeys.map((key) => payload[key]).join('&');

    const computedHash = crypto
      .createHmac('sha256', integritySalt)
      .update(hashString)
      .digest('hex')
      .toUpperCase();

    return computedHash === (payload.pp_SecureHash || '').toUpperCase();
  } catch (error) {
    console.error('JazzCash signature verification error:', error.message);
    return false;
  }
}

/**
 * Verify Easypaisa webhook signature.
 */
function verifyEasypaisaSignature(payload, hashKey) {
  if (!hashKey) return false;

  try {
    const sortedKeys = Object.keys(payload)
      .filter((key) => key !== 'hash' && payload[key] !== '')
      .sort();

    const hashString = sortedKeys.map((key) => payload[key]).join('&') + '&' + hashKey;

    const computedHash = crypto.createHash('sha256').update(hashString).digest('hex');

    return computedHash === payload.hash;
  } catch (error) {
    console.error('Easypaisa signature verification error:', error.message);
    return false;
  }
}

/**
 * Verify Safepay webhook signature.
 * Uses HMAC-SHA512 over JSON.stringify(req.body.data) matching @sfpy/node-sdk,
 * with timing-safe comparison.
 */
function verifySafepaySignature(payloadOrRawBody, signature, webhookSecret) {
  if (!webhookSecret || !signature) return false;

  try {
    const sigBuf = Buffer.from(String(signature), 'hex');
    if (sigBuf.length === 0) return false;

    const candidates = [];
    if (payloadOrRawBody && typeof payloadOrRawBody === 'object' && payloadOrRawBody.data !== undefined) {
      candidates.push(Buffer.from(JSON.stringify(payloadOrRawBody.data)));
    } else if (typeof payloadOrRawBody === 'string') {
      try {
        const parsed = JSON.parse(payloadOrRawBody);
        if (parsed && parsed.data !== undefined) {
          candidates.push(Buffer.from(JSON.stringify(parsed.data)));
        }
      } catch {
        // Ignore parse failure and fall back to raw string check
      }
      candidates.push(Buffer.from(payloadOrRawBody));
    }

    return candidates.some((dataBuf) => {
      const computedHex = crypto
        .createHmac('sha512', webhookSecret)
        .update(dataBuf)
        .digest('hex');
      const computedBuf = Buffer.from(computedHex, 'hex');
      return computedBuf.length === sigBuf.length && crypto.timingSafeEqual(computedBuf, sigBuf);
    });
  } catch (error) {
    console.error('Safepay signature verification error:', error.message);
    return false;
  }
}

module.exports = {
  verifyJazzCashSignature,
  verifyEasypaisaSignature,
  verifySafepaySignature,
};
