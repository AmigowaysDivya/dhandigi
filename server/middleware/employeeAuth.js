// middleware/employeeAuth.js
// Token + permission helpers for AmigoEmployee logins.
//
// Employee tokens are signed with a DIFFERENT secret than your admin tokens,
// so an employee token is rejected by the existing admin authMiddleware.
// Optional: set EMPLOYEE_JWT_SECRET in .env. If it is missing, a secret is
// derived from JWT_SECRET.

const jwt = require("jsonwebtoken");
const prisma = require("../prisma");

const EMPLOYEE_JWT_SECRET =
  process.env.EMPLOYEE_JWT_SECRET || `${process.env.JWT_SECRET}:employee`;

const signEmployeeToken = (employee) =>
  jwt.sign({ id: employee.id, type: "employee" }, EMPLOYEE_JWT_SECRET, {
    expiresIn: "12h",
  });

// What the frontend needs after login: who they are and which pages they may open.
const buildEmployeeSession = (employee) => ({
  id: employee.id,
  employee_code: employee.employeeCode,
  full_name: employee.fullName,
  email: employee.email,
  role: employee.role ? { id: employee.role.id, name: employee.role.name } : null,
  sidebar: Array.isArray(employee.role?.permissions?.sidebar)
    ? employee.role.permissions.sidebar
    : [],
});

// Verifies the token, then reloads the employee from the database so that
// disabling an employee or changing their role's pages takes effect immediately.
const requireEmployeeAuth = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) {
      return res.status(401).json({ status: false, message: "No token provided" });
    }

    const decoded = jwt.verify(token, EMPLOYEE_JWT_SECRET);
    if (decoded.type !== "employee") {
      return res.status(401).json({ status: false, message: "Invalid token" });
    }

    const employee = await prisma.amigoEmployee.findUnique({
      where: { id: decoded.id },
      include: { role: true },
    });

    if (!employee || !employee.isActive || !employee.role?.isActive) {
      return res
        .status(403)
        .json({ status: false, message: "Account or role is disabled" });
    }

    req.employee = employee;
    req.sidebar = buildEmployeeSession(employee).sidebar;
    next();
  } catch (err) {
    return res
      .status(401)
      .json({ status: false, message: "Invalid or expired token" });
  }
};

// Use after requireEmployeeAuth to enforce a page permission on the server:
//   router.get("/orders/list", requireEmployeeAuth, requireSidebarAccess("/orders"), handler)
const requireSidebarAccess =
  (...paths) =>
  (req, res, next) => {
    if (!paths.some((p) => req.sidebar?.includes(p))) {
      return res
        .status(403)
        .json({ status: false, message: "You do not have access to this page" });
    }
    next();
  };

  const requireAnyAuth = (adminAuth) => (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  const peek = token ? jwt.decode(token) : null;
  if (peek?.type === "employee") {
    return requireEmployeeAuth(req, res, () => {
      req.user = { id: req.employee.id, type: "employee" }; // so handlers can read req.user
      next();
    });
  }
  return adminAuth(req, res, next); // admin tokens: unchanged behavior
};

const loadEmployeeFromToken = async (token) => {
  const decoded = jwt.verify(token, EMPLOYEE_JWT_SECRET);
  if (decoded.type !== "employee") throw new Error("Invalid token type");

  const employee = await prisma.amigoEmployee.findUnique({
    where: { id: decoded.id },
    include: { role: true },
  });
  if (!employee || !employee.isActive || !employee.role?.isActive) {
    const e = new Error("Account or role is disabled");
    e.code = "DISABLED";
    throw e;
  }
  return employee;
};

module.exports = {
  signEmployeeToken, buildEmployeeSession, requireEmployeeAuth,
  requireSidebarAccess, requireAnyAuth, loadEmployeeFromToken,
};
