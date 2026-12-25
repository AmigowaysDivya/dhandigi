// utils/cronManager.js
// Central registry: every cron registers here so admins can start/stop/run it.
const cron = require("node-cron"); // assumes node-cron v3
const prisma = require("../prisma");


let cronParser = null;
try { cronParser = require("cron-parser"); } catch { /* optional: npm i cron-parser for nextRunAt */ }

const registry = new Map(); // key -> { def, task, busy }

async function addLog(jobId, event, extra = {}) {
  try {
    await prisma.amigoCronRunLogs.create({ data: { jobId, event, ...extra } });
  } catch (e) {
    console.error("[CronManager] log write failed:", e.message);
  }
}


async function execute(key, triggeredBy = "system", manual = false) {
  const entry = registry.get(key);
  if (!entry) throw new Error(`Cron "${key}" is not registered`);

  const job = await prisma.amigoCronRegistry.findUnique({ where: { key } });
  if (!job) return;

  // Scheduled runs respect the stop flag; manual runs from admin don't.
  if (!manual && !job.isEnabled) return;

  if (entry.busy) {
    await addLog(job.id, "SKIPPED", { message: "Previous run still in progress", triggeredBy });
    return;
  }

  entry.busy = true;
  await prisma.amigoCronRegistry.update({ where: { key }, data: { isRunning: true } });
  const started = Date.now();
  let status = "SUCCESS";
  let message = null;

  try {
    const result = await entry.def.handler();
    if (result?.skipped) {
      status = "SKIPPED";
      message = result.message || "Nothing to do";
    } else if (result) {
      if (result.failed > 0) status = "PARTIAL"; // some items failed, run completed
      message = JSON.stringify(result).slice(0, 1000);
    }
  } catch (err) {
    status = "FAILED";
    message = err.message;
    console.error(`[Cron:${key}] failed:`, err);
  } finally {
    const durationMs = Date.now() - started;
    entry.busy = false;

    // quiet crons (e.g. every-minute checks): don't spam logs / overwrite "last run" with no-op skips
    if (entry.def.quiet && status === "SKIPPED" && !manual) {
      await prisma.amigoCronRegistry.update({ where: { key }, data: { isRunning: false, lastCheckedAt: new Date() } });
      return;
    }
    await prisma.amigoCronRegistry.update({
      where: { key },
      data: {
        isRunning: false,
        lastRunAt: new Date(started),
        lastCheckedAt: new Date(),
        lastStatus: status,
        lastDurationMs: durationMs,
        lastError: status === "FAILED" ? message : null,
      },
    });
    await addLog(job.id, manual ? "MANUAL_RUN" : status, {
      message: manual ? `${status}: ${message ?? "ok"}` : message,
      triggeredBy,
      durationMs,
    });
  }
}



async function register(def) {
  const { key, name, category, schedule, filePath, handler,
    description = null, type = "scheduled", timezone = "Asia/Kolkata" } = def;

  if (!cron.validate(schedule)) throw new Error(`Invalid cron expression for "${key}": ${schedule}`);
  if (typeof handler !== "function") throw new Error(`Cron "${key}" needs a handler function`);

  // isEnabled is NOT overwritten, so an admin's "stopped" state survives restarts.
  const row = await prisma.amigoCronRegistry.upsert({
    where: { key },
    update: { name, category, type, schedule, timezone, filePath, description, isRunning: false },
    create: { key, name, category, type, schedule, timezone, filePath, description },
  });

  const task = cron.schedule(schedule, () => execute(key, "system"), { scheduled: false, timezone });
  registry.set(key, { def, task, busy: false });

  if (row.isEnabled) task.start();
  console.log(`[CronManager] ${row.isEnabled ? "started" : "registered (STOPPED)"}: ${key} [${schedule} ${timezone}]`);
  return row;
}

async function stopJob(key, reason, adminName = "admin") {
  if (!reason || !reason.trim()) throw new Error("A reason is required to stop a cron");
  const entry = registry.get(key);
  if (!entry) throw new Error(`Cron "${key}" is not registered`);

  entry.task.stop(); // an in-flight run is allowed to finish
  const job = await prisma.amigoCronRegistry.update({
    where: { key },
    data: { isEnabled: false, stoppedAt: new Date(), stoppedBy: adminName, stopReason: reason.trim() },
  });
  await addLog(job.id, "STOPPED", { reason: reason.trim(), triggeredBy: adminName });
  return job;
}

async function startJob(key, adminName = "admin") {
  const entry = registry.get(key);
  if (!entry) throw new Error(`Cron "${key}" is not registered`);

  entry.task.start();
  const job = await prisma.amigoCronRegistry.update({
    where: { key },
    data: { isEnabled: true, stoppedAt: null, stoppedBy: null, stopReason: null },
  });
  await addLog(job.id, "RESUMED", { triggeredBy: adminName });
  return job;
}

async function runNow(key, adminName = "admin") {
  execute(key, adminName, true); // fire and forget; UI refreshes for the result
}

async function listJobs() {
  const rows = await prisma.amigoCronRegistry.findMany({ orderBy: { id: "asc" } });
  return rows.map((r) => {
    let nextRunAt = null;
    if (r.isEnabled && cronParser) {
      try {
        nextRunAt = cronParser.parseExpression(r.schedule, { tz: r.timezone }).next().toDate();
      } catch { /* ignore */ }
    }
    return { ...r, nextRunAt };
  });
}

module.exports = { register, stopJob, startJob, runNow, listJobs };