const express = require('express')
const router = express.Router()
const prisma = require('../prisma')
const { StandardCheckoutClient, Env, StandardCheckoutPayRequest } = require('pg-sdk-node')
const { v4: uuidv4 } = require('uuid')

// ─── Singleton PhonePe Client ─────────────────────────────────────────────────
let phonePeClientInstance = null

async function getPhonePeClient() {
  if (phonePeClientInstance) return phonePeClientInstance

  const gateway = await prisma.amigoPaygateway.findFirst({
    where: { gatewayName: 'Phonepe' }
  })

  if (!gateway) throw new Error('PhonePe gateway not found')

  const keys = {}
  gateway.keyName.forEach((name, i) => {
    keys[name.trim()] = gateway.keyValue[i]
  })

  const clientId     = keys['Client ID']
  const clientSecret = keys['Client Secret']
  const merchantId   = keys['Merchant Id']

  // Force SANDBOX for testing
  const client = StandardCheckoutClient.getInstance(
    clientId,
    clientSecret,
    1,           // clientVersion
    Env.SANDBOX  // hardcoded SANDBOX
  )

  phonePeClientInstance = { client, merchantId }
  return phonePeClientInstance
} 

router.post('/phonepe-initiate', async (req, res) => {
  try {
    const { amount, userId, redirectUrl } = req.body

    if (!amount || !userId || !redirectUrl) {
      return res.status(400).json({ message: 'amount, userId, redirectUrl are required' })
    }

    const { client } = await getPhonePeClient()

    const merchantOrderId = `ORDER_${uuidv4()}`

    const request = StandardCheckoutPayRequest.builder()
      .merchantOrderId(merchantOrderId)
      .amount(Math.round(amount * 100)) // paise
      .redirectUrl(redirectUrl)
      .build()

    const response = await client.pay(request)

    res.json({
      success: true,
      orderId: merchantOrderId,
      redirectUrl: response.redirectUrl
    })

  } catch (err) {
    console.error('PhonePe initiate error:', err)
    res.status(500).json({ message: err.message || 'Payment initiation failed' })
  }
})


// ─── 2. Check Order Status (POST) ────────────────────────────────────────────
// POST /api/phonepe/status
// Body: { orderId }
router.post('/phonepe-status', async (req, res) => {
  try {
    const { orderId } = req.body

    if (!orderId) {
      return res.status(400).json({ message: 'orderId is required' })
    }

    const { client } = await getPhonePeClient()

    const response = await client.getOrderStatus(orderId)

    res.json({
      success: true,
      orderId,
      status: response.state,         // COMPLETED / PENDING / FAILED
      amount: response.amount / 100,  // paise to rupees
      data: response
    })

  } catch (err) {
    console.error('PhonePe status error:', err)
    res.status(500).json({ message: err.message || 'Status check failed' })
  }
})

// ─── 3. Callback / Webhook ────────────────────────────────────────────────────
// POST /api/phonepe/callback
router.post('/phonepe-callback', async (req, res) => {
  try {
    const { client } = await getPhonePeClient()

    const isValid = client.verifyCallback(
      req.headers['x-verify'],
      req.body.response
    )

    if (!isValid) {
      return res.status(400).json({ message: 'Invalid callback signature' })
    }

    const decoded     = Buffer.from(req.body.response, 'base64').toString('utf-8')
    const paymentData = JSON.parse(decoded)

    const { merchantOrderId, state, amount } = paymentData

    console.log('PhonePe Callback:', paymentData)

    if (state === 'COMPLETED') {
      // TODO: update your DB here
      // await prisma.paymentOrder.update({
      //   where: { orderId: merchantOrderId },
      //   data: { status: 'SUCCESS' }
      // })

      return res.json({
        success: true,
        message: 'Payment successful',
        data: { orderId: merchantOrderId, amount: amount / 100, state }
      })
    }

    return res.json({
      success: false,
      message: 'Payment not completed',
      data: { orderId: merchantOrderId, state }
    })

  } catch (err) {
    console.error('PhonePe callback error:', err)
    res.status(500).json({ message: err.message || 'Callback processing failed' })
  }
})

router.post('/phonepe-debug', async (req, res) => {
  const gateway = await prisma.amigoPaygateway.findFirst({
    where: { gatewayName: 'Phonepe' }
  })
  res.json(gateway)
})

module.exports = router