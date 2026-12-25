const express = require('express')
const router = express.Router()
const prisma = require('../prisma')

router.post("/bonus-settings-list", async (req, res) => {
  try {
    const {
      search = "",
      metalType = "",
      status = "",
      fromDate = "",
      toDate = "",
    } = req.body;

    const where = {};

    // Search
    if (search.trim()) {
      where.OR = [
        {
          label: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          description: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          metalType: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
      ];
    }

    // Metal Type
    if (metalType) {
      where.metalType = metalType;
    }

    // Status
    if (status) {
      where.status = status;
    }

    // Date Range
    if (fromDate || toDate) {
      where.AND = [];

      if (fromDate) {
        where.AND.push({
          fromDate: {
            gte: new Date(fromDate),
          },
        });
      }

      if (toDate) {
        where.AND.push({
          toDate: {
            lte: new Date(toDate),
          },
        });
      }
    }

    const settings =
      await prisma.amigoDigiOrderExtraBonusSettings.findMany({
        where,
        orderBy: {
          createdAt: "desc",
        },
      });

    res.json(settings);
  } catch (err) {
    console.error("Bonus settings list error:", err);

    res.status(500).json({
      message: "Server error",
    });
  }
});

router.post('/bonus-settings-detail', async (req, res) => {
  try {
    const { id } = req.body

    const setting = await prisma.amigoDigiOrderExtraBonusSettings.findUnique({
      where: { id: parseInt(id) }
    })

    if (!setting) return res.status(404).json({ message: 'Not found' })

    res.json(setting)
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
})

router.post('/bonus-settings-create', async (req, res) => {
  try {
    const {
      label,
      taxFree,
      description,
      metalType,
      fromDate,
      toDate,
      minimumOrderAmount,
      bonusAmount,
      isCumulative,
      status,
      device_diagnostics_info = {}
    } = req.body

    const setting = await prisma.amigoDigiOrderExtraBonusSettings.create({
      data: {
        label,
        taxFree: taxFree ?? false,
        description,
        metalType,
        fromDate,
        toDate,
        minimumOrderAmount,
        bonusAmount,
        isCumulative: isCumulative ?? false,
        status
      }
    })

    try {
      await createUserActivity({
        activityType: "add_bonus_settings",
        userId: req.user?.id || null,
        orderId: null,
        source: device_diagnostics_info,
      });
    } catch (activityErr) {
      console.error(
        "Bonus settings creation activity failed:",
        activityErr.message
      );
    }

    res.json({ message: 'Created successfully', data: setting })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: err.message })
  }
})

router.post('/bonus-settings-update', async (req, res) => {
  try {
    const {
      id,
      label,        // ← add
      taxFree,      // ← add
      description,  // ← add
      metalType,
      fromDate,
      toDate,
      minimumOrderAmount,
      bonusAmount,
      isCumulative,
      status,
      device_diagnostics_info = {},
    } = req.body

    const existing = await prisma.amigoDigiOrderExtraBonusSettings.findUnique({
      where: { id: parseInt(id) }
    })

    if (!existing) return res.status(404).json({ message: 'Not found' })

    const setting = await prisma.amigoDigiOrderExtraBonusSettings.update({
      where: { id: parseInt(id) },
      data: {
        label,                        // ← add
        taxFree: taxFree ?? false,    // ← add
        description,                  // ← add
        metalType,
        fromDate,
        toDate,
        minimumOrderAmount,
        bonusAmount,
        isCumulative: isCumulative ?? false,
        status
      }
    })

     try {
      await createUserActivity({
        activityType: "update_bonus_settings",
        userId: req.user?.id || null,
        orderId: null,
        source: device_diagnostics_info,
      });
    } catch (activityErr) {
      console.error(
        "Bonus settings update activity failed:",
        activityErr.message
      );
    }

    res.json({ message: 'Updated successfully', data: setting })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
})

router.post('/bonus-settings-delete', async (req, res) => {
  try {
    const { id, device_diagnostics_info = {} } = req.body

    const existing = await prisma.amigoDigiOrderExtraBonusSettings.findUnique({
      where: { id: parseInt(id) }
    })

    if (!existing) return res.status(404).json({ message: 'Not found' })

    await prisma.amigoDigiOrderExtraBonusSettings.delete({
      where: { id: parseInt(id) }
    })

    try {
      await createUserActivity({
        activityType: "delete_bonus_settings",
        userId: req.user?.id || null,
        orderId: null,
        source: device_diagnostics_info,
      });
    } catch (activityErr) {
      console.error(
        "Bonus settings delete activity failed:",
        activityErr.message
      );
    }

    res.json({ message: 'Deleted successfully' })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
})


router.post("/purity-list", async (req, res) => {
  try {
    const {
      search = "",
      metalType = "",
      metal_type = "",
      status = "",
      fromDate = null,
      toDate = null,
    } = req.body || {};

    const selectedMetalType = metalType || metal_type;

    const where = {};

    // ------------------------------------------
    // METAL TYPE
    // ------------------------------------------
    if (selectedMetalType) {
      where.metalType = selectedMetalType;
    }

    // ------------------------------------------
    // STATUS
    // ------------------------------------------
    if (status) {
      where.status = status;
    }

    // ------------------------------------------
    // SEARCH
    // ------------------------------------------
    if (search.trim()) {
      where.OR = [
        {
          purityName: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          karatLabel: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
      ];
    }

    // ------------------------------------------
    // DATE FILTER
    // ------------------------------------------
    if (fromDate || toDate) {
      const createdAt = {};

      if (fromDate) {
        const from = new Date(fromDate);

        if (isNaN(from.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid fromDate",
          });
        }

        from.setHours(0, 0, 0, 0);
        createdAt.gte = from;
      }

      if (toDate) {
        const to = new Date(toDate);

        if (isNaN(to.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid toDate",
          });
        }

        to.setHours(23, 59, 59, 999);
        createdAt.lte = to;
      }

      where.createdAt = createdAt;
    }

    // ------------------------------------------
    // FETCH
    // ------------------------------------------
    const purities = await prisma.purityType.findMany({
      where,
      orderBy: {
        sortOrder: "asc",
      },
    });

    res.json({
      success: true,
      data: purities,
    });
  } catch (err) {
    console.error("Purity list error:", err);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});

router.post('/purity-detail', async (req, res) => {
  try {
    const { id } = req.body

    const purity = await prisma.purityType.findUnique({
      where: { id: parseInt(id) }
    })

    if (!purity) return res.status(404).json({ message: 'Not found' })

    res.json(purity)
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
})

router.post('/purity-create', async (req, res) => {
  try {
    const { metalType, purityName, purityValue, karatLabel, status, sortOrder } = req.body

    const existing = await prisma.purityType.findFirst({
      where: {
        metalType,
        purityName
      }
    })

    if (existing) return res.status(400).json({ message: 'This purity already exists for the selected metal' })

    const purity = await prisma.purityType.create({
      data: {
        metalType,
        purityName,
        purityValue,
        karatLabel: karatLabel ?? null,
        status: status ?? 'active',
        sortOrder: sortOrder ? parseInt(sortOrder) : null
      }
    })

    res.json({ message: 'Created successfully', data: purity })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
})

router.post('/purity-update', async (req, res) => {
  try {
    const { id, metalType, purityName, purityValue, karatLabel, status, sortOrder } = req.body

    const existing = await prisma.purityType.findUnique({
      where: { id: parseInt(id) }
    })

    if (!existing) return res.status(404).json({ message: 'Not found' })

    const duplicate = await prisma.purityType.findFirst({
      where: {
        metalType,
        purityName,
        NOT: { id: parseInt(id) }
      }
    })

    if (duplicate) return res.status(400).json({ message: 'This purity already exists for the selected metal' })

    const purity = await prisma.purityType.update({
      where: { id: parseInt(id) },
      data: {
        metalType,
        purityName,
        purityValue,
        karatLabel: karatLabel ?? null,
        status,
        sortOrder: sortOrder ? parseInt(sortOrder) : null
      }
    })

    res.json({ message: 'Updated successfully', data: purity })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
})

router.post('/purity-delete', async (req, res) => {
  try {
    const { id } = req.body

    const existing = await prisma.purityType.findUnique({
      where: { id: parseInt(id) }
    })

    if (!existing) return res.status(404).json({ message: 'Not found' })

    await prisma.purityType.delete({
      where: { id: parseInt(id) }
    })

    res.json({ message: 'Deleted successfully' })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
})

router.post('/purity-status-toggle', async (req, res) => {
  try {
    const { id } = req.body

    const existing = await prisma.purityType.findUnique({
      where: { id: parseInt(id) }
    })

    if (!existing) return res.status(404).json({ message: 'Not found' })

    const purity = await prisma.purityType.update({
      where: { id: parseInt(id) },
      data: {
        status: existing.status === 'active' ? 'inactive' : 'active'
      }
    })

    res.json({ message: 'Status updated successfully', data: purity })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
})

module.exports = router