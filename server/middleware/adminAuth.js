const jwt = require("jsonwebtoken");
const {
  loadEmployeeFromToken,
  buildEmployeeSession,
} = require("./employeeAuth"); // adjust the path if this file is in a different folder

const requireAdminAuth = async (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ message: "No token provided" });

  // Untrusted peek, only to choose which secret verifies the token
  const peek = jwt.decode(token);

  if (peek?.type === "employee") {
    try {
      const employee = await loadEmployeeFromToken(token); // real verification happens here
      req.employee = employee;
      req.sidebar = buildEmployeeSession(employee).sidebar;
      req.user = {
        id: employee.id,
        type: "employee",
        role: employee.role?.name,
      };
      return next();
    } catch (err) {
      const disabled = err.code === "DISABLED";
      return res.status(disabled ? 403 : 401).json({
        message: disabled ? err.message : "Invalid or expired token",
      });
    }
  }

  // Admin flow, unchanged
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
};

const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: "No token provided" });
  // Employees never pass role-based admin routes, even if a role name matches
  if (req.user.type === "employee") {
    return res.status(403).json({ message: "Insufficient permissions" });
  }
  if (!allowedRoles.includes(req.user.role)) {
    return res.status(403).json({ message: "Insufficient permissions" });
  }
  next();
};

module.exports = { requireAdminAuth, requireRole };