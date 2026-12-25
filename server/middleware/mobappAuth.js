const jwt = require("jsonwebtoken");
const prisma = require("../prisma");

// tokens issued before this time are rejected for everyone
const TOKEN_CUTOFF_IAT = 1795149046;

const requireAppUserAuth = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ message: "No token provided" });

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ message: "Invalid or expired token" });
    }

    if (!decoded.iat || decoded.iat < TOKEN_CUTOFF_IAT) {
      return res.status(401).json({
        success: false,
        code: "SESSION_REPLACED",
        message: "Your session has expired. Please log in again.",
      });
    }

    if (decoded.type !== "app_user") {
      return res.status(401).json({ message: "Invalid token" });
    }

    // load the user BEFORE checking sessionClearedAt
    const user = await prisma.amigoUsers.findUnique({
      where: { id: decoded.userId },
    });
    if (!user || String(user.status) !== "1") {
      return res.status(401).json({ message: "Account not found or disabled" });
    }

    // admin clicked "Clear App Session"
    if (
      user.sessionClearedAt &&
      decoded.iat < Math.floor(user.sessionClearedAt.getTime() / 1000)
    ) {
      return res.status(401).json({
        success: false,
        text: "Error",
        status: false,
        code: "SESSION_CLEARED",
        message: "Your session was reset. Please log in again.",
      });
    }

    const testUser = await prisma.amigoTestAccount.findUnique({
      where: { userId: decoded.userId },
    });
    const isActiveTestUser = testUser?.isActive === true;

    // one device per account (test accounts are exempt)
    if (
      !isActiveTestUser &&
      (!decoded.sessionId ||
        !user.activeSessionId ||
        decoded.sessionId !== user.activeSessionId)
    ) {
      return res.status(200).json({
        success: false,
        code: "SESSION_REPLACED",
        message:
          "Your account was logged in on another device. Please log in again.",
      });
    }

    req.amigoUsers = user;
    req.auth = decoded;

    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = { requireAppUserAuth };