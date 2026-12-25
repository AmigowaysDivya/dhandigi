const express = require('express')
const router = express.Router()
const prisma = require('../prisma')
const { v4: uuidv4 } = require('uuid')
const crypto = require('crypto')

// ─── Helper: Get CCAvenue credentials from DB ─────────────────────────────────
async function getCCavenueKeys() {
  const gateway = await prisma.amigoPaygateway.findFirst({
    where: { gatewayName: 'CCAvenue' }
  })
  if (!gateway) throw new Error('CCAvenue gateway not found')

  const keys = {}
  gateway.keyName.forEach((name, i) => {
    keys[name.trim()] = gateway.keyValue[i]
  })

  return {
  accessCode:  keys['Access_Code'],
  workingKey:  keys['Working_Key'],
  merchantId:  keys['Merchant_ID'],
}
}

// ─── Helper: AES-128-CBC Encryption (CCAvenue standard) ──────────────────────
function encrypt(plainText, workingKey) {
  const m = crypto.createHash('md5')
  m.update(workingKey)
  const keyBytes = m.digest()                          // 16 bytes → AES-128

  const iv = Buffer.alloc(16, 0)                       // CCAvenue uses zero IV
  const cipher = crypto.createCipheriv('aes-128-cbc', keyBytes, iv)

  let encrypted = cipher.update(plainText, 'utf8', 'hex')
  encrypted += cipher.final('hex')
  return encrypted
}

// ─── Helper: AES-128-CBC Decryption ──────────────────────────────────────────
function decrypt(encryptedText, workingKey) {
  const m = crypto.createHash('md5')
  m.update(workingKey)
  const keyBytes = m.digest()

  const iv = Buffer.alloc(16, 0)
  const decipher = crypto.createDecipheriv('aes-128-cbc', keyBytes, iv)

  let decrypted = decipher.update(encryptedText, 'hex', 'utf8')
  decrypted += decipher.final('utf8')
  return decrypted
}

// ─── Helper: Build query string from object ───────────────────────────────────
function toQueryString(obj) {
  return Object.entries(obj)
    .map(([k, v]) => `${k}=${v}`)
    .join('&')
}

// ─── Helper: Parse query string to object ────────────────────────────────────
function parseQueryString(str) {
  return Object.fromEntries(
    str.split('&').map(pair => {
      const [k, ...v] = pair.split('=')
      return [k, v.join('=')]
    })
  )
}


// ─── 1. Create CCAvenue Order (generate encRequest) ──────────────────────────
// POST /api/ccavenue/create-order
// Body: { amount, userId, customerName, customerEmail, customerPhone }
router.post('/create-order', async (req, res) => {
  try {
    const { amount, userId } = req.body

    if (!amount || !userId) {
      return res.status(400).json({ message: 'amount and userId are required' })
    }

    const { accessCode, workingKey, merchantId } = await getCCavenueKeys()

    const orderId = `ORDER_${uuidv4()}`

    // CCAvenue order params (test environment)
    const orderParams = {
      merchant_id:     merchantId,
      order_id:        orderId,
      amount:          parseFloat(amount).toFixed(2),
      currency:        'INR',
      redirect_url:    'https://dhandigigold.com/api/ccavenue/response',
      cancel_url:      'https://dhandigigold.com/api/ccavenue/response',
      language:        'EN',
      merchant_param1: userId,   // store userId for reference
    }

    const plainText  = toQueryString(orderParams)
    const encRequest = encrypt(plainText, workingKey)

    // Flutter SDK needs: accessCode + encRequest + environment
    res.json({
      success:     true,
      orderId,                    // your order ID (for tracking)
      accessCode,                 // pass directly to Flutter SDK
      encRequest,                 // encrypted order data → Flutter SDK
      // Flutter SDK uses these 4 fields:
      // CCAvenueOrder(
      //   accessCode: accessCode,
      //   encRequest: encRequest,
      //   paymentEnvironment: "test",    ← "test" or "production"
      //   encryptionMode: "aes128",
      // )
    })

  } catch (err) {
    console.error('CCAvenue create-order error:', err)
    res.status(500).json({ message: err.message || 'Order creation failed' })
  }
})

// ─── 2. Handle CCAvenue Response (decrypt encResponse) ───────────────────────
// POST /api/ccavenue/response
// CCAvenue posts back: { encResp }
router.post('/response', async (req, res) => {
  try {
    const { encResp } = req.body

    if (!encResp) {
      return res.status(400).json({ message: 'encResp is required' })
    }

    const { workingKey } = await getCCavenueKeys()
    const decrypted      = decrypt(encResp, workingKey)
    const responseParams = parseQueryString(decrypted)

    const {
      order_id,
      tracking_id,
      bank_ref_no,
      order_status,   // Success / Failure / Aborted
      amount,
      currency,
      payment_mode,
      failure_message,
    } = responseParams

    console.log('CCAvenue Response:', responseParams)

    // TODO: Update your DB order record here based on order_status
    // e.g. await prisma.order.update({ where: { id: order_id }, data: { status: order_status } })

    res.json({
      success:      order_status === 'Success',
      orderId:      order_id,
      trackingId:   tracking_id,
      bankRefNo:    bank_ref_no,
      status:       order_status,   // "Success" / "Failure" / "Aborted"
      amount,
      currency,
      paymentMode:  payment_mode,
      failureMsg:   failure_message || null,
      raw:          responseParams,
    })

  } catch (err) {
    console.error('CCAvenue response error:', err)
    res.status(500).json({ message: err.message || 'Response handling failed' })
  }
})



router.post('/order-status', async (req, res) => {
  try {
    const { orderId } = req.body
    if (!orderId) {
      return res.status(400).json({ message: 'orderId is required' })
    }

    const { accessCode, workingKey, merchantId } = await getCCavenueKeys()

    // Build status request params
    const statusParams = toQueryString({
      merchant_id:    merchantId,
      order_no:       orderId,
    })
    const encRequest = encrypt(statusParams, workingKey)

    // CCAvenue Order Status API (Test)
    const response = await fetch(
      'https://test.ccavenue.com/apis/servlet/DoWebTrans',
      // PRODUCTION: 'https://secure.ccavenue.com/apis/servlet/DoWebTrans'
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          enc_request:  encRequest,
          access_code:  accessCode,
          request_type: 'JSON',
          response_type: 'JSON',
          command:      'orderStatusTracker',
          version:      '1.1',
        }),
      }
    )

    const raw  = await response.text()

    // Response comes as: enc_response=HEXSTRING
    const encResponse   = raw.split('enc_response=')[1]
    const decrypted     = decrypt(encResponse, workingKey)
    const statusData    = JSON.parse(decrypted)

    res.json({
      success:    true,
      status:     statusData.Order_Status,   // Success / Failure / Aborted
      amount:     statusData.Amount,
      trackingId: statusData.Tracking_Id,
      data:       statusData,
    })

  } catch (err) {
    console.error('CCAvenue order-status error:', err)
    res.status(500).json({ message: err.message || 'Status check failed' })
  }
})

router.get('/debug-keys', async (req, res) => {
  const gateway = await prisma.amigoPaygateway.findFirst({
    where: { gatewayName: 'CCAvenue' }
  })
  res.json(gateway)
})

module.exports = router