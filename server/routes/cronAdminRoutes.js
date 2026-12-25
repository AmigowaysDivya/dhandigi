// routes/cronAdminRoutes.js  (auto-loaded by server.js → mounted at /api)
const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const cronManager = require("../utils/cronManager");

// TODO: replace with your real admin auth middleware
const { requireAdminAuth } = require("../middleware/adminAuth");
const who = (req) => req.admin?.name || req.user?.name || "admin";
const runningNow = new Set();

router.use("/admin/crons", requireAdminAuth);

// List all crons
router.get("/admin/crons", async (req, res) => {
  try {
    res.json({ success: true, data: await cronManager.listJobs() });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Logs for one cron (?page=1&limit=20&event=FAILED)
router.get("/admin/crons/:key/logs", async (req, res) => {
  try {
    const job = await prisma.amigoCronRegistry.findUnique({ where: { key: req.params.key } });
    if (!job) return res.status(404).json({ success: false, error: "Cron not found" });

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Number(req.query.limit) || 20);
    const where = { jobId: job.id, ...(req.query.event ? { event: req.query.event } : {}) };

    const [logs, total] = await Promise.all([
      prisma.amigoCronRunLogs.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * limit, take: limit }),
      prisma.amigoCronRunLogs.count({ where }),
    ]);
    res.json({ success: true, data: logs, total, page, limit });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Stop (reason required)
router.post("/admin/crons/:key/stop", async (req, res) => {
  try {
    const job = await cronManager.stopJob(req.params.key, req.body?.reason, who(req));
    res.json({ success: true, data: job });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message });
  }
});

// Start / resume
router.post("/admin/crons/:key/start", async (req, res) => {
  try {
    res.json({ success: true, data: await cronManager.startJob(req.params.key, who(req)) });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message });
  }
});

// Run once now
// router.post("/admin/crons/:key/run", async (req, res) => {
//   try {
//     await cronManager.runNow(req.params.key, who(req));
//     res.json({ success: true, message: "Cron triggered" });
//   } catch (e) {
//     res.status(400).json({ success: false, error: e.message });
//   }
// });


// Run once now (returns immediately; job continues in background)
router.post("/admin/crons/:key/run", async (req, res) => {
  const { key } = req.params;
  try {
    const job = await prisma.amigoCronRegistry.findUnique({ where: { key } });
    if (!job) return res.status(404).json({ success: false, error: "Cron not found" });

    if (runningNow.has(key)) {
      return res.status(409).json({ success: false, error: "This cron is already running" });
    }
    runningNow.add(key);

    // Respond first, then do the work
    res.status(202).json({
      success: true,
      message: "Cron started in background. Check the logs for the result.",
    });

    cronManager
      .runNow(key, who(req))
      .catch((err) => console.error(`[cron:${key}] manual run failed:`, err.message))
      .finally(() => runningNow.delete(key));
  } catch (e) {
    runningNow.delete(key);
    if (!res.headersSent) res.status(400).json({ success: false, error: e.message });
  }
});
module.exports = router;