// utils/otp.js

// ─────────────────────────────────────────────────────────────
// OTP Store
// In-memory for now.
// For production with multiple server instances, use Redis later.
// ─────────────────────────────────────────────────────────────

const otpStore = new Map()

const OTP_EXPIRY_MS = 5 * 60 * 1000 // 5 minutes

// ─────────────────────────────────────────────────────────────
// Generate OTP
// Currently fixed to 1212 for both local and production.
// ─────────────────────────────────────────────────────────────

function generateOtp(phone) {
  const otp = '1212'

  otpStore.set(phone, {
    otp,
    expiresAt: Date.now() + OTP_EXPIRY_MS,
  })

  return otp
}

// ─────────────────────────────────────────────────────────────
// Verify OTP
// ─────────────────────────────────────────────────────────────

function verifyOtp(phone, inputOtp) {
  const record = otpStore.get(phone)

  // OTP was never generated
  if (!record) {
    return {
      valid: false,
      reason: 'OTP not sent or already used',
    }
  }

  // OTP expired
  if (Date.now() > record.expiresAt) {
    otpStore.delete(phone)

    return {
      valid: false,
      reason: 'OTP expired. Please request a new one.',
    }
  }

  // OTP doesn't match
  if (record.otp !== String(inputOtp).trim()) {
    return {
      valid: false,
      reason: 'Incorrect OTP',
    }
  }

  // OTP is valid
  // Delete it so it can only be used once
  otpStore.delete(phone)

  return {
    valid: true,
  }
}

// ─────────────────────────────────────────────────────────────
// Send OTP
// Replace console.log with SMS provider later.
// ─────────────────────────────────────────────────────────────

async function sendOtp(phone) {
  const otp = generateOtp(phone)

  console.log(`[OTP] Phone: ${phone} → OTP: ${otp}`)

  // TODO:
  // Add your SMS provider here later.
  //
  // Example:
  //
  // await fetch('YOUR_SMS_API_URL', {
  //   method: 'POST',
  //   headers: {
  //     Authorization: `Bearer ${process.env.SMS_API_KEY}`,
  //     'Content-Type': 'application/json',
  //   },
  //   body: JSON.stringify({
  //     phone,
  //     otp,
  //   }),
  // })

  return {
    success: true,
    otp,
  }
}

module.exports = {
  sendOtp,
  verifyOtp,
}