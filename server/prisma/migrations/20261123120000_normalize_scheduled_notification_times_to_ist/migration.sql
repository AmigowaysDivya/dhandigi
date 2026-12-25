-- Previous schedule values were stored using IST clock fields as though they
-- were UTC, then compared to an IST-clock surrogate.  Normalize outstanding
-- rows to their actual UTC instants: 5:30 to undo the parse and 5:30 to apply
-- the IST offset.  Sent/failed rows remain an immutable delivery history.
UPDATE "amigo_scheduled_notification"
SET "scheduledAt" = "scheduledAt" - INTERVAL '11 hours'
WHERE "status" = 'PENDING';
