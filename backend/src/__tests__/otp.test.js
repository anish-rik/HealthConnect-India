/**
 * otp.test.js — Tests for the OTP store utility (helpers.js).
 *
 * OTP_MAX_ATTEMPTS = 6: attempts 1-6 increment the counter;
 * on the 7th call the counter equals MAX, the entry is deleted, and
 * "Too many incorrect attempts" is returned.
 * Any subsequent call returns "not found".
 */
const { storeOtp, verifyOtp } = require('../utils/helpers');

const PHONE = '9876543210';

afterEach(() => {
  // Best-effort cleanup — consume any leftover OTP
  for (let i = 0; i < 8; i++) verifyOtp(PHONE, '000000');
});

describe('verifyOtp', () => {
  it('6 wrong guesses lock the account; 7th returns "Too many"; 8th returns "not found"', () => {
    storeOtp(PHONE, '123456');

    // Guesses 1-6: each returns "Incorrect OTP" and increments the counter
    for (let i = 0; i < 6; i++) {
      const r = verifyOtp(PHONE, '000000');
      expect(r.valid).toBe(false);
      expect(r.reason).toMatch(/incorrect otp/i);
    }

    // Guess 7: counter === MAX_ATTEMPTS, entry is deleted, "Too many" returned
    const r7 = verifyOtp(PHONE, '000000');
    expect(r7.valid).toBe(false);
    expect(r7.reason).toMatch(/too many/i);

    // Guess 8: entry already gone → "not found"
    const r8 = verifyOtp(PHONE, '000000');
    expect(r8.valid).toBe(false);
    expect(r8.reason).toMatch(/not found/i);
  });

  it('correct guess is valid and consumed on first use', () => {
    storeOtp(PHONE, '654321');

    const result = verifyOtp(PHONE, '654321');
    expect(result.valid).toBe(true);

    // Second use — entry already consumed
    const result2 = verifyOtp(PHONE, '654321');
    expect(result2.valid).toBe(false);
    expect(result2.reason).toMatch(/not found/i);
  });
});
