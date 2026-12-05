/**
 * smsService.js
 * SMS OTP delivery with Fast2SMS (primary) and Twilio fallback.
 *
 * Priority:
 *   1. Fast2SMS (FAST2SMS_API_KEY set)  — free tier, works on Indian numbers
 *   2. Twilio   (TWILIO_* vars set)     — paid, works globally
 *   3. Console  (development only)      — logs OTP to server console
 *
 * In production with no provider configured the caller receives { noProvider: true }
 * and should return a 503 to the client. The OTP is never sent to the client.
 */

const axios = require('axios');
const crypto = require('crypto');

/**
 * Generate a cryptographically-secure 6-digit OTP.
 */
function generateOtp() {
  // crypto.randomInt(min, max) is available from Node 14.10+
  return String(crypto.randomInt(100000, 1000000));
}

async function sendViaFast2SMS(phone, otp) {
  const apiKey = process.env.FAST2SMS_API_KEY;
  if (!apiKey) throw new Error('FAST2SMS_API_KEY not set');

  const response = await axios.post(
    'https://www.fast2sms.com/dev/bulkV2',
    {
      route: 'otp',
      variables_values: otp,
      flash: 0,
      numbers: phone,
    },
    {
      headers: { authorization: apiKey, 'Content-Type': 'application/json' },
      timeout: 10000,
    }
  );

  if (!response.data.return) {
    throw new Error(`Fast2SMS error: ${JSON.stringify(response.data)}`);
  }

  return { provider: 'fast2sms', messageId: response.data.request_id };
}

async function sendViaTwilio(phone, otp) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken  = process.env.TWILIO_AUTH_TOKEN;
  const from       = process.env.TWILIO_PHONE_NUMBER;

  if (!accountSid || !authToken || !from) throw new Error('Twilio credentials not set');

  const e164 = phone.startsWith('+') ? phone : `+91${phone}`;
  const auth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');

  const params = new URLSearchParams({
    From: from,
    To: e164,
    Body: `Your HealthConnect India OTP is ${otp}. Valid for 10 minutes. Do not share with anyone.`,
  });

  const response = await axios.post(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    params.toString(),
    {
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 10000,
    }
  );

  return { provider: 'twilio', messageId: response.data.sid };
}

/**
 * Send an OTP. Returns a result object.
 * Check `result.noProvider` — if true, return 503; never expose the OTP in production.
 *
 * @param {string} phone  10-digit phone (without country code)
 * @param {string} otp    6-digit OTP
 * @returns {{ provider: string, messageId?: string, devMode?: boolean, noProvider?: boolean }}
 */
async function sendOtp(phone, otp) {
  if (process.env.FAST2SMS_API_KEY) {
    try {
      return await sendViaFast2SMS(phone, otp);
    } catch (err) {
      console.warn('[smsService] Fast2SMS failed, trying Twilio:', err.message);
    }
  }

  if (process.env.TWILIO_ACCOUNT_SID) {
    try {
      return await sendViaTwilio(phone, otp);
    } catch (err) {
      console.warn('[smsService] Twilio failed:', err.message);
    }
  }

  // No SMS provider configured
  if (process.env.NODE_ENV === 'production') {
    // Signal to caller to return 503; never log or expose OTP
    console.error('[smsService] No SMS provider configured in production. Cannot deliver OTP.');
    return { provider: 'none', noProvider: true };
  }

  // Development-only console fallback — OTP logged but NOT returned in API response
  console.log(`[smsService] DEV MODE — OTP for +91${phone}: ${otp}`);
  return { provider: 'console', devMode: true };
}

module.exports = { generateOtp, sendOtp };
