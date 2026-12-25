const express = require('express')
const router = express.Router()
const path = require('path')
const fs = require('fs')
const multer = require('multer')
const prisma = require('../prisma')
const { requireAdminAuth } = require('../middleware/adminAuth')
const { uploadFile, getBannerImageUrl } = require('../middleware/upload') // adjust path if needed


const uploadMobileBanner = uploadFile('mobile_banner', 'image')

const mobileBannerDir = path.join(__dirname, '..', 'uploads', 'mobile_banner')

function deleteImageFile(filename) {
  if (!filename) return
  const filePath = path.join(mobileBannerDir, filename)
  fs.unlink(filePath, (err) => {
    if (err && err.code !== 'ENOENT') {
      console.error('Failed to delete image file:', err)
    }
  })
}

const mobileBannerStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, mobileBannerDir + '/')
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + path.extname(file.originalname)
    cb(null, uniqueName)
  }
})

const mobileBannerFileFilter = (req, file, cb) => {
  const allowed = [
    'image/jpeg',
    'image/png',
    'image/jpg',
    'image/webp',
    'application/octet-stream' // ← PHP proxy sends this
  ]
  if (allowed.includes(file.mimetype)) {
    cb(null, true)
  } else {
    cb(new Error('Only image files allowed: ' + file.mimetype))
  }
}


// ---------- Helpers ----------
const ALLOWED_TYPES = ['header', 'chit']

function deleteImageFile(filename) {
  if (!filename) return
  const filePath = path.join(mobileBannerDir, filename)
  fs.unlink(filePath, (err) => {
    if (err && err.code !== 'ENOENT') {
      console.error('Failed to delete image file:', err)
    }
  })
}

function parseId(raw) {
  if (raw === undefined || raw === null || raw === '') return null
  if (!/^\d+$/.test(String(raw))) return null
  try {
    return BigInt(raw)
  } catch {
    return null
  }
}
function serializeSlider(slider) {
  if (!slider) return slider
  return {
    ...slider,
    id: slider.id?.toString(),
    imageUrl: getBannerImageUrl(slider.image),   // ← changed
    buttonValue: slider.button_value ?? slider.buttonValue ?? null
  }
}

function normalizeStatus(value) {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  const truthy = ['1', 'true', 'on', 'publish', 'yes']
  return truthy.includes(String(value).toLowerCase()) ? '1' : '0'
}

function nowString() {
  return new Date().toISOString()
}

function validateSliderBody(body, { partial = false } = {}) {
  const errors = []
  const { type, title, navigation } = body

  // if (!partial || type !== undefined) {
  //   if (!type) errors.push('Type is required')
  //   else if (!ALLOWED_TYPES.includes(type)) errors.push(`Type must be one of: ${ALLOWED_TYPES.join(', ')}`)
  // }

  // if (!partial || title !== undefined) {
  //   if (!title || !title.trim()) errors.push('Title is required')
  // }

  // if (!partial || navigation !== undefined) {
  //   if (!navigation || !String(navigation).trim()) {
  //     errors.push('Navigation is required')
  //   }
  // }

  return errors
}

// ==================== ADMIN ROUTES (auth required) ====================

// ---------- CREATE ----------
router.post('/createmobile-slider', requireAdminAuth, uploadMobileBanner.single('image'), async (req, res) => {
  try {
    const {
      type,
      title,
      description,
      navigation,
      link,
      bg_color,
      text_color,
      button_bg_color,
      button_text_color,
      button_value,
      status
    } = req.body

    const errors = validateSliderBody(req.body)
    if (!req.file) errors.push('Image is required')
    if (errors.length) {
      if (req.file) deleteImageFile(req.file.filename)
      return res.status(400).json({ message: 'Validation failed', errors })
    }

    const slider = await prisma.amigoMobileSlider.create({
      data: {
        type,
        title: title.trim(),
        image: req.file.filename,
        description: description || null,
        navigation: navigation && String(navigation).trim() ? String(navigation).trim() : null,
        link: link && link.trim() ? link.trim() : null,
        bgColor: bg_color || null,
        textColor: text_color || null,
        buttonBgColor: button_bg_color || null,
        buttonTextColor: button_text_color || null,
    buttonValue: button_value || null,
        status: normalizeStatus(status) ?? '1',
        created: nowString()
      }
    })

    res.status(201).json({
      message: 'Slider created successfully',
      slider: serializeSlider(slider)
    })
  } catch (err) {
    if (req.file) deleteImageFile(req.file.filename)
    console.error(err)
    res.status(500).json({ message: err.message })
  }
})

// ---------- LIST (admin — all sliders) ----------
router.post('/listmobile-sliders', requireAdminAuth, async (req, res) => {
  try {
    const { type, navigation, status, page = 1, limit = 20 } = req.body

    const where = {}
    if (type) where.type = type
    if (navigation) where.navigation = navigation
    if (status !== undefined) where.status = normalizeStatus(status)

    const take = Math.min(parseInt(limit, 10) || 20, 100)
    const skip = (Math.max(parseInt(page, 10) || 1, 1) - 1) * take

    const [sliders, total] = await Promise.all([
      prisma.amigoMobileSlider.findMany({
        where,
        orderBy: { id: 'desc' },
        take,
        skip
      }),
      prisma.amigoMobileSlider.count({ where })
    ])

    res.json({
      total,
      page: Number(page),
      limit: take,
      sliders: sliders.map(serializeSlider)
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
})

// ---------- GET ONE ----------
router.post('/getmobile-slider', requireAdminAuth, async (req, res) => {
  try {
    const id = parseId(req.body.id)
    if (id === null) return res.status(400).json({ message: 'Invalid id' })

    const slider = await prisma.amigoMobileSlider.findUnique({ where: { id } })
    if (!slider) return res.status(404).json({ message: 'Slider not found' })

    res.json({ slider: serializeSlider(slider) })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
})

// ---------- UPDATE ----------
router.post('/updatemobile-slider', requireAdminAuth, uploadMobileBanner.single('image'), async (req, res) => {
  try {
    const id = parseId(req.body.id)
    if (id === null) {
      if (req.file) deleteImageFile(req.file.filename)
      return res.status(400).json({ message: 'Invalid id' })
    }

    const existing = await prisma.amigoMobileSlider.findUnique({ where: { id } })
    if (!existing) {
      if (req.file) deleteImageFile(req.file.filename)
      return res.status(404).json({ message: 'Slider not found' })
    }

    const errors = validateSliderBody(req.body, { partial: true })
    if (errors.length) {
      if (req.file) deleteImageFile(req.file.filename)
      return res.status(400).json({ message: 'Validation failed', errors })
    }

    const {
      type,
      title,
      description,
      navigation,
      link,
      bg_color,
      text_color,
      button_bg_color,
      button_text_color,
      button_value,
      status
    } = req.body

    const data = {}
    if (type !== undefined) data.type = type
    if (title !== undefined) data.title = title.trim()
    if (description !== undefined) data.description = description
    if (navigation !== undefined) {
      data.navigation = navigation && String(navigation).trim() ? String(navigation).trim() : null
    }
    if (link !== undefined) data.link = link && link.trim() ? link.trim() : null
    if (bg_color !== undefined) data.bgColor = bg_color
    if (text_color !== undefined) data.textColor = text_color
    if (button_bg_color !== undefined) data.buttonBgColor = button_bg_color
    if (button_text_color !== undefined) data.buttonTextColor = button_text_color
    if (button_value !== undefined) data.buttonValue = button_value
    if (status !== undefined) data.status = normalizeStatus(status)

    if (req.file) {
      data.image = req.file.filename
    }

    const updated = await prisma.amigoMobileSlider.update({
      where: { id },
      data
    })

    if (req.file && existing.image) {
      deleteImageFile(existing.image)
    }

    res.json({
      message: 'Slider updated successfully',
      slider: serializeSlider(updated)
    })
  } catch (err) {
    if (req.file) deleteImageFile(req.file.filename)
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
})

// ---------- DELETE ----------
router.post('/deletemobile-slider', requireAdminAuth, async (req, res) => {
  try {
    const id = parseId(req.body.id)
    if (id === null) return res.status(400).json({ message: 'Invalid id' })

    const existing = await prisma.amigoMobileSlider.findUnique({ where: { id } })
    if (!existing) return res.status(404).json({ message: 'Slider not found' })

    await prisma.amigoMobileSlider.delete({ where: { id } })

    if (existing.image) deleteImageFile(existing.image)

    res.json({ message: 'Slider deleted successfully' })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
})

// ==================== MOBILE ROUTE (public, published only) ====================

// ---------- LIST (public — published only) ----------
router.post('/api/mobile/listbanners', requireAdminAuth, async (req, res) => {
  try {
    const { type, navigation } = req.body

    const where = { status: '1' }
    if (type) where.type = type
    if (navigation) where.navigation = navigation

    const sliders = await prisma.amigoMobileSlider.findMany({
      where,
      orderBy: { id: 'desc' }
    })

    res.json({
      sliders: sliders.map(serializeSlider)
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
})

module.exports = router