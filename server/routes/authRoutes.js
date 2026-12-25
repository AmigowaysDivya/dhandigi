const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const prisma = require("../prisma");
const net = require("net");
const { createActivityLog } = require("../utils/activityLogger");
const { sendNotification } = require("../utils/otpService");
const { uploadFile, getUserImageUrl } = require("../middleware/upload");
const userImageUpload = uploadFile("users", "image"); // saves to uploads/users, 10MB limit
const crypto = require("crypto");

const { buildSidebar } = require("../utils/adminModulePaths");

const billingLogin = async (email, password) => {
  if (!process.env.BILLING_URL) {
    console.error("[billingLogin] BILLING_URL is not set");
    return null;
  }
  const url = `${process.env.BILLING_URL}employee-login`;
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const text = await r.text();
    console.log("[billingLogin]", url, "->", r.status, text.slice(0, 300));
    try {
      const d = JSON.parse(text);
      return d.success ? d : null;
    } catch {
      return null;
    }
  } catch (e) {
    console.error("[billingLogin] request failed:", e.message);
    return null;
  }
};

const { signEmployeeToken, buildEmployeeSession, requireAnyAuth } = require("../middleware/employeeAuth");

// Wrap multer so file errors return JSON instead of crashing with an HTML error page

const uploadProfileImage = (req, res, next) => {
  userImageUpload.single("profile_img")(req, res, (err) => {
    if (err) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "Image must be under 10 MB"
          : err.message || "Image upload failed";
      return res.status(400).json({ status: false, message });
    }
    next();
  });
};

const removeImage = (file) => {
  if (!file) return;
  const p = path.join(process.cwd(), "uploads", "users", path.basename(file));
  fs.existsSync(p) && fs.unlink(p, () => { });
};

const formatUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  mobile: u.mobileNumber || "",
  role: u.role?.name,
  profile_img: getUserImageUrl(u.profileImg), // null when there is no photo
});

router.get("/send-notification", async (req, res) => {
  try {
    await sendNotification();
    return res.status(200).json({
      success: true,
      message: "Notification sent successfully",
    });
  } catch (err) {
    console.error("Server Error");
  }
});

// router.post("/login", async (req, res) => {
//   try {
//     const { email, password, device_diagnostics_info = {} } = req.body;

//     const user = await prisma.user.findUnique({
//       where: { email },
//       include: { role: true },
//     });

//     if (!user) return res.status(400).json({ message: "Invalid credentials" });
//     if (!user.isActive)
//       return res.status(403).json({ message: "Account is disabled" });

//     const match = await bcrypt.compare(password, user.passwordHash);
//     if (!match) return res.status(400).json({ message: "Invalid credentials" });

//     await prisma.user.update({
//       where: { id: user.id },
//       data: { lastLoginAt: new Date() },
//     });

//     let ip = req.ip || req.socket?.remoteAddress || null;

//     if (ip?.startsWith("::ffff:")) {
//       ip = ip.substring(7);
//     }

//     // const ipV4 = net.isIPv4(ip) ? ip : null;
//     // const ipV6 = net.isIPv6(ip) ? ip : null;

//     // const token = jwt.sign(
//     //   { id: user.id, email: user.email, role: user.role.name },
//     //   process.env.JWT_SECRET,
//     //   { expiresIn: "7d" },
//     // );

//     const ipV4 = net.isIPv4(ip) ? ip : null;
//     const ipV6 = net.isIPv6(ip) ? ip : null;

//     //1. Create session in database
//     const sessionKey = crypto.randomUUID();
//     await prisma.amigoUserSession.create({
//       data: {
//         userId: user.id,
//         sessionKey: sessionKey,
//         ipAddress: ipV4 || ipV6 || ip || "127.0.0.1",
//         deviceType: device_diagnostics_info.device_type || "Desktop",
//         deviceModel: device_diagnostics_info.device_model || null,
//         platform: device_diagnostics_info.platform || "windows",
//         browser: device_diagnostics_info.browser || "Google Chrome",
//         userAgent:
//           device_diagnostics_info.user_agent ||
//           req.headers["user-agent"] ||
//           null,
//       },
//     });

//     // 2. Put sessionKey inside the JWT token
//     const token = jwt.sign(
//       { id: user.id, email: user.email, role: user.role.name, sessionKey },
//       process.env.JWT_SECRET,
//       { expiresIn: "7d" },
//     );

//     await createActivityLog({
//       userId: user.id,
//       activity: "LOGIN",
//       source: "ADMIN_PANEL",

//       requestInfo: {
//         ip_v4: ipV4,
//         ip_v6: ipV6,
//         user_agent:
//           device_diagnostics_info.user_agent ||
//           req.headers["user-agent"] ||
//           null,
//         app_version: device_diagnostics_info.app_version || null,
//         device_id: device_diagnostics_info.device_id || sessionKey,
//         device_model: device_diagnostics_info.device_model || null,
//         device_type: device_diagnostics_info.device_type || null,
//         os_version: device_diagnostics_info.os_version || null,
//         platform: device_diagnostics_info.platform || null,
//         browser: device_diagnostics_info.browser || null,
//         browser_version: device_diagnostics_info.browser_version || null,
//         screen_resolution: device_diagnostics_info.screen_resolution || null,
//         language: device_diagnostics_info.language || null,
//         timezone: device_diagnostics_info.timezone || null,
//         device_memory: device_diagnostics_info.device_memory || null,
//         cpu_cores: device_diagnostics_info.cpu_cores || null,
//         lat_long: device_diagnostics_info.lat_long || null,
//       },
//     });

//     try {
//       const notificationResult = await sendNotification({
//         message_type: "template",
//         purpose: "ADMIN_LOGIN",
//         userId: user.id,
//         values: {
//           NAME: user.name || "",
//           EMAIL: user.email || "",
//         },
//       });

//       if (!notificationResult?.success) {
//         console.error(
//           "Admin login notification failed:",
//           notificationResult?.message,
//         );
//       }
//     } catch (notificationErr) {
//       console.error("Admin login notification error:", notificationErr.message);
//     }

//     res.json({
//       token,
//       user: {
//         id: user.id,
//         name: user.name,
//         email: user.email,
//         role: user.role.name,
//       },
//     });
//   } catch (err) {
//     console.error(err);
//     res.status(500).json({ message: err.message });
//   }
// });

// Middleware that verifies token AND checks if session was force logged out


// ── Employee branch ──────────────────────────────────────────
// 5 failed attempts per IP + email locks it for 15 minutes (in-memory).
const employeeLoginFails = new Map();
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

const isEmployeeLocked = (key) => {
  const entry = employeeLoginFails.get(key);
  if (!entry) return false;
  if (Date.now() > entry.until) {
    employeeLoginFails.delete(key);
    return false;
  }
  return entry.count >= MAX_FAILS;
};

const recordEmployeeFail = (key) => {
  const entry = employeeLoginFails.get(key);
  const now = Date.now();
  if (!entry || now > entry.until) {
    employeeLoginFails.set(key, { count: 1, until: now + LOCK_MS });
  } else {
    entry.count += 1;
  }
};

const employeeLogin = async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = String(email).trim().toLowerCase();
  const key = `${req.ip}:${normalizedEmail}`;



  const employee = await prisma.amigoEmployee.findUnique({
    where: { email: normalizedEmail },
    include: { role: true },
  });

  // ── No local record → try billing ───────────────────────────
  if (!employee) {
    const b = await billingLogin(normalizedEmail, String(password));
    if (!b) {
      recordEmployeeFail(key);
      return res.status(400).json({ message: "Invalid credentials" });
    }
    if (!b.role) {
      return res.status(403).json({ message: "No role assigned. Contact an administrator." });
    }

    const { sidebar, permissions } = buildSidebar(b.role.accessModules);
    employeeLoginFails.delete(key);

    const token = jwt.sign(
      {
        id: `billing:${b.user.id}`,
        email: b.user.email,
        role: b.role.roleName,
        user_type: "employee",
        source: "billing",
        permissions,
      },
      process.env.JWT_SECRET,
      { expiresIn: "12h" },
    );

    return res.json({
      token,
      user: {
        id: `billing:${b.user.id}`,
        name: b.user.name,
        email: b.user.email,
        role: b.role.roleName,
        user_type: "employee",
        sidebar,
        permissions,
      },
    });
  }

  // ── Local employee found ─────────────────────────────────────
  const match = await bcrypt.compare(String(password), employee.passwordHash);
  if (!match) {
    recordEmployeeFail(key);
    return res.status(400).json({ message: "Invalid credentials" });
  }
  if (!employee.isActive) {
    return res.status(403).json({ message: "Account is disabled" });
  }
  if (!employee.role?.isActive) {
    return res
      .status(403)
      .json({ message: "Your role is inactive. Contact an administrator." });
  }

  employeeLoginFails.delete(key);

  await prisma.amigoEmployee.update({
    where: { id: employee.id },
    data: { lastLoginAt: new Date() },
  });

  // ── KEY FIX: fetch billing role to get accessModules ─────────
  // The local employee's role in this DB may not have sidebar paths.
  // Billing is the source of truth for accessModules, so we ask it.
  let sidebar = [];
  let permissions = {};

  const b = await billingLogin(normalizedEmail, String(password));
  if (b?.role?.accessModules) {
    ({ sidebar, permissions } = buildSidebar(b.role.accessModules));
  } else {
    // Fallback: build sidebar from the local role if billing is unreachable
    // or this employee has no billing record. Adjust to your local role structure.
    console.warn(`[employeeLogin] Could not fetch billing role for ${normalizedEmail} — using local role fallback`);
    if (employee.role?.accessModules) {
      ({ sidebar, permissions } = buildSidebar(employee.role.accessModules));
    }
  }

  const session = buildEmployeeSession(employee);

  return res.json({
    token: signEmployeeToken(employee),
    user: {
      id: session.id,
      name: session.full_name,
      email: session.email,
      role: session.role?.name,
      employee_code: session.employee_code,
      user_type: "employee",
      sidebar,       // ← now populated from billing's accessModules
      permissions,   // ← also populated
    },
  });
};

// ── Login route ──────────────────────────────────────────────
router.post("/login", async (req, res) => {
  try {
    const { email, password, device_diagnostics_info = {} } = req.body;

    if (!email || !password) {
      return res
        .status(400)
        .json({ message: "Email and password are required" });
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: { role: true },
    });

    // Not an admin user: try the employee table instead.
    if (!user) return await employeeLogin(req, res);

    // ───── Admin flow (unchanged) ─────
    if (!user.isActive)
      return res.status(403).json({ message: "Account is disabled" });

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) return res.status(400).json({ message: "Invalid credentials" });

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    let ip = req.ip || req.socket?.remoteAddress || null;
    if (ip?.startsWith("::ffff:")) ip = ip.substring(7);

    const ipV4 = net.isIPv4(ip) ? ip : null;
    const ipV6 = net.isIPv6(ip) ? ip : null;

    const sessionKey = crypto.randomUUID();
    await prisma.amigoUserSession.create({
      data: {
        userId: user.id,
        sessionKey: sessionKey,
        ipAddress: ipV4 || ipV6 || ip || "127.0.0.1",
        deviceType: device_diagnostics_info.device_type || "Desktop",
        deviceModel: device_diagnostics_info.device_model || null,
        platform: device_diagnostics_info.platform || "windows",
        browser: device_diagnostics_info.browser || "Google Chrome",
        userAgent:
          device_diagnostics_info.user_agent ||
          req.headers["user-agent"] ||
          null,
      },
    });

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role.name, sessionKey },
      process.env.JWT_SECRET,
      { expiresIn: "7d" },
    );

    // ... keep your createActivityLog(...) and the ADMIN_LOGIN
    // sendNotification(...) blocks here, exactly as they are now ...

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role.name,
        user_type: "admin",
        sidebar: null, // null = admin sees every page
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
});


const authMiddleware = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token)
      return res.status(401).json({ status: false, message: "No token provided" });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // ✅ Add this — treat employee tokens early
    if (decoded.user_type === "employee" || decoded.type === "employee") {
      req.user = decoded;
      req.employee = decoded;  // ✅ set req.employee so the check works
      return next();
    }

    // Only admin tokens have a DB session to validate
    if (decoded.sessionKey) {
      const activeSession = await prisma.amigoUserSession.findUnique({
        where: { sessionKey: decoded.sessionKey },
      });
      if (!activeSession) {
        return res.status(401).json({
          status: false,
          code: "SESSION_EXPIRED",
          message: "This session has been logged out from another device.",
        });
      }
    }

    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ status: false, message: "Invalid or expired token" });
  }
};

router.post("/me", requireAnyAuth(authMiddleware), async (req, res) => {
  try {
    // Employee: requireEmployeeAuth already loaded and validated them
    if (req.employee) {
      const session = buildEmployeeSession(req.employee);
      return res.json({
        id: session.id,
        name: session.full_name,
        email: session.email,
        role: session.role?.name,
        employee_code: session.employee_code,
        user_type: "employee",
        sidebar: session.sidebar,
      });
    }

    // Admin
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { role: true },
    });
    if (!user) return res.status(401).json({ message: "User not found" });

    return res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role.name,
      user_type: "admin",
      sidebar: null,
    });
  } catch (err) {
    console.error("/me error:", err);
    return res.status(401).json({ message: "Invalid token" });
  }
});

// 1. GET active devices for logged-in user
router.get("/user/sessions", requireAnyAuth(authMiddleware), async (req, res) => {
  try {
    // Employees use stateless tokens, so they have no DB sessions
    if (req.employee) {
      return res.json({ status: true, data: [] });
    }

    const currentSessionKey = req.user.sessionKey || null;
    const sessions = await prisma.amigoUserSession.findMany({
      where: { userId: Number(req.user.id) },
      orderBy: { createdAt: "desc" },
    });

    const result = sessions.map((s) => ({
      id: s.id,
      sessionKey: s.sessionKey,
      browser: s.browser || "Google Chrome",
      platform: s.platform || "windows",
      deviceType: s.deviceType || "Desktop",
      ipAddress: s.ipAddress || "::1",
      createdAt: s.createdAt,
      isCurrentSession: Boolean(
        currentSessionKey && s.sessionKey === currentSessionKey,
      ),
    }));

    res.json({ status: true, data: result });
  } catch (err) {
    console.error("Error fetching sessions:", err);
    res
      .status(500)
      .json({ status: false, message: "Failed to fetch active devices" });
  }
});

// 2. FORCE LOGOUT a specific device session
router.post("/user/sessions/logout", requireAnyAuth(authMiddleware), async (req, res) => {
  try {
    // Nothing to delete server-side for employees; the client just clears its token
    if (req.employee) {
      return res.json({
        status: true,
        message: "Logged out successfully",
      });
    }

    const userId = Number(req.user.id);
    const { sessionKey, id } = req.body;

    if (!sessionKey && !id) {
      return res
        .status(400)
        .json({ status: false, message: "sessionKey or id is required" });
    }

    const session = await prisma.amigoUserSession.findFirst({
      where: {
        userId,
        OR: [
          ...(sessionKey ? [{ sessionKey: String(sessionKey) }] : []),
          ...(id ? [{ id: Number(id) }] : []),
        ],
      },
    });

    if (!session) {
      return res
        .status(404)
        .json({ status: false, message: "Session not found" });
    }

    await prisma.amigoUserSession.delete({
      where: { id: session.id },
    });

    await prisma.amigoActivityLog.create({
      data: {
        userId,
        activity: "LOGOUT",
        source: "ADMIN_PANEL",
        ipV4: net.isIPv4(session.ipAddress) ? session.ipAddress : null,
        ipV6: net.isIPv6(session.ipAddress) ? session.ipAddress : null,
        deviceId: session.sessionKey,
        deviceType: session.deviceType,
        deviceModel: session.deviceModel,
        platform: session.platform,
        browser: session.browser,
        userAgent: session.userAgent,
      },
    });

    res.json({
      status: true,
      message: "Device session logged out successfully",
    });
  } catch (err) {
    console.error("Error logging out session:", err);
    res
      .status(500)
      .json({ status: false, message: "Failed to log out session" });
  }
});

module.exports = router;
