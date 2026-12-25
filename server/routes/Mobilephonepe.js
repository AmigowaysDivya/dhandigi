const express = require('express')
const router = express.Router()
const prisma = require('../prisma')
const { v4: uuidv4 } = require('uuid')
const qs = require('querystring') // built-in Node.js

// ─── Helper: Get PhonePe credentials from DB ──────────────────────────────────
async function getPhonePeKeys() {
  const gateway = await prisma.amigoPaygateway.findFirst({
    where: { gatewayName: 'Phonepe' }
  })
  if (!gateway) throw new Error('PhonePe gateway not found')

  const keys = {}
  gateway.keyName.forEach((name, i) => {
    keys[name.trim()] = gateway.keyValue[i]
  })

  return {
    clientId:     keys['Client ID'],
    clientSecret: keys['Client Secret'],
    merchantId:   keys['Merchant Id'],
  }
}

// ─── Helper: Get Auth Token (cached) ─────────────────────────────────────────
let cachedToken = null
let tokenExpiresAt = 0

async function getAuthToken(clientId, clientSecret) {
  const now = Math.floor(Date.now() / 1000)

  // Reuse token if still valid (with 60s buffer)
  if (cachedToken && tokenExpiresAt > now + 60) {
    return cachedToken
  }

  const response = await fetch(
    'https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token',
    // For PRODUCTION: 'https://api.phonepe.com/apis/identity-manager/v1/oauth/token'
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: qs.stringify({
        client_id:      clientId,
        client_secret:  clientSecret,
        client_version: '1',
        grant_type:     'client_credentials',
      }),
    }
  )

  const data = await response.json()
  if (!data.access_token) throw new Error('Failed to get PhonePe auth token')

  cachedToken    = data.access_token
  tokenExpiresAt = data.expires_at

  return cachedToken
}

router.post('/create-sdk-order', async (req, res) => {
  try {
    const { amount, userId } = req.body

    if (!amount || !userId) {
      return res.status(400).json({ message: 'amount and userId are required' })
    }

    const { clientId, clientSecret, merchantId } = await getPhonePeKeys()
    const authToken = await getAuthToken(clientId, clientSecret)

    const merchantOrderId = `ORDER_${uuidv4()}`

    const response = await fetch(
      'https://api-preprod.phonepe.com/apis/pg-sandbox/checkout/v2/sdk/order',
      // For PRODUCTION: 'https://api.phonepe.com/apis/pg/checkout/v2/sdk/order'
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `O-Bearer ${authToken}`,
        },
        body: JSON.stringify({
          merchantOrderId,
          amount: Math.round(amount * 100), // paise
          expireAfter: 1200,                // 20 mins
          paymentFlow: { type: 'PG_CHECKOUT' },
        }),
      }
    )

    const data = await response.json()

    if (!data.token) {
      throw new Error(data.message || 'Failed to create PhonePe SDK order')
    }

    // Return to Flutter → it passes orderId + token + merchantId to the SDK
    res.json({
      success:          true,
      merchantOrderId,        // your own order ID (for tracking)
      orderId:          data.orderId,   // PhonePe's order ID
      token:            data.token,
      merchantId,
    })

  } catch (err) {
    console.error('PhonePe create-sdk-order error:', err)
    res.status(500).json({ message: err.message || 'Order creation failed' })
  }
})

// ─── 2. Check Order Status ────────────────────────────────────────────────────
// POST /api/phonepe/sdk-order-status
// Body: { merchantOrderId }
router.post('/sdk-order-status', async (req, res) => {
  try {
    const { merchantOrderId } = req.body
    if (!merchantOrderId) {
      return res.status(400).json({ message: 'merchantOrderId is required' })
    }

    const { clientId, clientSecret } = await getPhonePeKeys()
    const authToken = await getAuthToken(clientId, clientSecret)

    const response = await fetch(
      `https://api-preprod.phonepe.com/apis/pg-sandbox/checkout/v2/order/${merchantOrderId}/status`,
      // PRODUCTION: `https://api.phonepe.com/apis/pg/checkout/v2/order/${merchantOrderId}/status`
      {
        method: 'GET',
        headers: {
          'Authorization': `O-Bearer ${authToken}`,
        },
      }
    )

    const data = await response.json()

    res.json({
      success: true,
      state:   data.state,   // COMPLETED / FAILED / PENDING
      amount:  data.amount / 100,
      data,
    })

  } catch (err) {
    console.error('PhonePe sdk-order-status error:', err)
    res.status(500).json({ message: err.message || 'Status check failed' })
  }
})

module.exports = router