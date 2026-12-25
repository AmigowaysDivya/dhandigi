process.env.TZ = "Asia/Kolkata";

require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const prisma = require("./prisma");
const logoutRoute = require("./routes/logoutRoute");
const PORT = process.env.PORT || 5055;
const startAnniversaryCron = require("./utils/anniversaryCron");
const { registerAllCrons } = require("./cron/registerCrons");
const app = express();
const httpServer = http.createServer(app);
const { Server } = require("socket.io");

const {
  setupSupportChatSocket,
} = require("./socket/supportChatSocket");
const io = new Server(httpServer, {
  cors: {
    origin: "*", // Configure allowed origins for production.
    methods: ["GET", "POST"],
  },
});

app.set("io", io);

setupSupportChatSocket(io);

console.log("✅ Support chat Socket.IO initialized");
const cron = require("node-cron");

// REMOVED: const cron = require("node-cron");
// REMOVED: require("./cron/Sipcron");
// REMOVED: goldRateNotification require (now registered in cron/registerCrons.js)

app.use(cors());

app.use((req, res, next) => {
  if (req.headers["content-type"]?.startsWith("multipart/form-data"))
    return next();
  express.json({
    limit: "50mb",
    verify: (req, res, buf) => {
      req.rawBody = Buffer.from(buf);
    },
  })(req, res, next);
});
app.use((req, res, next) => {
  if (req.headers["content-type"]?.startsWith("multipart/form-data"))
    return next();
  express.urlencoded({ extended: true })(req, res, next);
});

app.use(async (req, res, next) => {
  const originalJson = res.json;
  res.json = async function (data) {
    if (data && data.maintenance === undefined) {
      try {
        const settings = await prisma.amigoAdminSetting.findFirst({
          select: { appMode: true },
        });
        data.maintenance = settings?.appMode !== 0; // 0 = maintenance, 1 = live
      } catch {
        data.maintenance = false;
      }
    }
    return originalJson.call(this, data);
  };
  next();
});

const UPLOAD_ROOT = path.join(__dirname, "uploads");
if (!fs.existsSync(UPLOAD_ROOT)) fs.mkdirSync(UPLOAD_ROOT, { recursive: true });

// both http://localhost:5055/uploads and http://localhost:5055/api/uploads
app.use("/uploads", express.static(UPLOAD_ROOT));
app.use("/api/uploads", express.static(UPLOAD_ROOT));
app.use("/api/activity", logoutRoute);

// Auto-loads every file in /routes, including the new cronAdminRoutes.js
const routesPath = path.join(__dirname, "routes");
fs.readdirSync(routesPath)
  .filter((file) => file.endsWith(".js"))
  .forEach((file) => {
    const route = require(path.join(routesPath, file));
    app.use("/api", route);
    console.log(`✅ Loaded route: ${file}`);
  });

app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

httpServer.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`Port ${PORT} already in use`);
    process.exit(1);
  }
  throw err;
});

httpServer.listen(PORT, async () => {
  console.log(`🚀 Server running on port ${PORT}`);
  try {
    await prisma.$connect();
    console.log("✅ Prisma connected to PostgreSQL successfully");
  } catch (err) {
    console.error("❌ Prisma connection failed:", err.message);
    await prisma.$disconnect();
    process.exit(1);
  }

  // NEW: all managed crons (metal rates, interest, bonus, SIP, gold-rate notification)
  try {
    await registerAllCrons();
  } catch (err) {
    // don't kill the API if a cron fails to register
    console.error("❌ Cron registration failed:", err.message);
  }

  // startAnniversaryCron(); // still self-scheduled until converted
});


// REMOVED: the 3 inline cron.schedule blocks (metal rates 9AM, interest, bonus)
// REMOVED: const { processInterest, processBonus } = require("./routes/interestCron");
//          (now used inside cron/registerCrons.js)
// cron.schedule(
//   "0 9 * * *",
//   async () => {
//     try {
//       console.log("[Cron] Updating metal rates...", new Date().toISOString());

//       const today = new Date();
//       const startOfDay = new Date(
//         today.getFullYear(),
//         today.getMonth(),
//         today.getDate(),
//         0,
//         0,
//         0,
//       );
//       const endOfDay = new Date(
//         today.getFullYear(),
//         today.getDate(),
//         today.getDate(),
//         23,
//         59,
//         59,
//       );

//       const [todayGold, todaySilver] = await Promise.all([
//         prisma.metalRateHistory.findFirst({
//           where: {
//             metalType: "gold",
//             recordedAt: { gte: startOfDay, lte: endOfDay },
//           },
//         }),
//         prisma.metalRateHistory.findFirst({
//           where: {
//             metalType: "silver",
//             recordedAt: { gte: startOfDay, lte: endOfDay },
//           },
//         }),
//       ]);

//       if (todayGold && todaySilver) {
//         console.log("[Cron] Rates already saved for today. Skipping.");
//         return;
//       }

//       const rateRes = await fetch("https://dhanbill.dhandigigold.com/api/?url=digigold-rates", {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({ apiKey: process.env.ICSPRO_API_KEY }),
//       });
//       const rateResult = await rateRes.json();

//       if (!rateResult?.success) {
//         console.error("[Cron] Failed to fetch rates:", rateResult);
//         return;
//       }

//       const rates = rateResult?.rates?.manual || {};

//       await Promise.all(
//         [
//           !todayGold
//             ? prisma.metalRateHistory.create({
//               data: {
//                 metalType: "gold",
//                 rateUpdateType: "auto",
//                 rate: Number(rates.boardRateGold || 0),
//                 sellRate: Number(
//                   rates.sellRateGold || rates.boardRateGold || 0,
//                 ),
//                 updatedBy: "system",
//               },
//             })
//             : null,
//           !todaySilver
//             ? prisma.metalRateHistory.create({
//               data: {
//                 metalType: "silver",
//                 rateUpdateType: "auto",
//                 rate: Number(rates.boardRateSilver || 0),
//                 sellRate: Number(
//                   rates.sellRateSilver || rates.boardRateSilver || 0,
//                 ),
//                 updatedBy: "system",
//               },
//             })
//             : null,
//         ].filter(Boolean),
//       );

//       console.log("[Cron] Metal rates saved:", {
//         gold: rates.boardRateGold,
//         silver: rates.boardRateSilver,
//       });
//     } catch (err) {
//       console.error("[Cron] Metal rate update error:", err.message);
//     }
//     // ✅ TZ already set at top of file via process.env.TZ = "Asia/Kolkata"
//   },
//   { timezone: "Asia/Kolkata" },
// );

// console.log("[Cron] Metal rate scheduler started — runs daily at 9:00 AM IST");

// const { processInterest, processBonus } = require("./routes/interestCron");

// cron.schedule("0 0 * * *", async () => {
//   console.log("[Cron] Running interest processor...", new Date().toISOString());
//   try {
//     const result = await processInterest(false);
//     console.log("[Cron] Interest done:", JSON.stringify(result, null, 2));
//   } catch (err) {
//     console.error("[Cron] Interest error:", err.message);
//   }
// }, { timezone: "Asia/Kolkata" });

// console.log("[Cron] Interest scheduler started — runs daily at midnight IST");

// cron.schedule("0 0 * * *", async () => {
//   console.log("[Cron] Running bonus processor...", new Date().toISOString());
//   try {
//     const result = await processBonus();
//     console.log("[Cron] Bonus done:", JSON.stringify(result, null, 2));
//   } catch (err) {
//     console.error("[Cron] Bonus error:", err.message);
//   }
// }, { timezone: "Asia/Kolkata" });

// console.log("[Cron] Bonus scheduler started — runs daily at midnight IST");
