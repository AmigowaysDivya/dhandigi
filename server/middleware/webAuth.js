const jwt = require("jsonwebtoken");
const prisma = require("../prisma");

const requireWebUserAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
  
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "No token provided",
      });
    }

    const token = authHeader.split(" ")[1];

    let decoded;

    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      return res.status(401).json({
        message: "Invalid or expired token",
      });
    }

    // Your JWT uses `id`, not `userId`
    if (!decoded.id) {
      return res.status(401).json({
        message: "Invalid token",
      });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: {
        id: decoded.id,
      },
    });

    if (!user || user.status !== "1") {
      return res.status(401).json({
        message: "Account not found or disabled",
      });
    }

    // Make logged-in user available to controllers
    req.amigoUsers = user;

    // Optional: decoded JWT data
    req.user = decoded;

    next();
  } catch (err) {
    console.error("Web User Auth Error:", err);

    return res.status(500).json({
      message: "Server error",
    });
  }
};

module.exports = {
  requireWebUserAuth,
};