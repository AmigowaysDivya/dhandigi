// routes/amigoStaff.js
// CRUD for AmigoRole and AmigoEmployee, plus employee login.
//
// Setup:
//   npm i bcrypt
//   app.use("/api/admin", require("./routes/amigoStaff"));
//
// Endpoints (all under the mount path):
//   POST   /employees/login      (public)   employee sign-in, returns token + sidebar
//   GET    /employees/me         (employee) fresh profile + sidebar
//   POST   /roles/create         POST   /roles/list
//   GET    /roles/:id            PUT    /roles/:id        DELETE /roles/:id
//   POST   /employees/create     POST   /employees/list
//   GET    /employees/:id        PUT    /employees/:id    DELETE /employees/:id

const express = require("express");
const bcrypt = require("bcrypt");
const { Prisma } = require("@prisma/client");
const router = express.Router();

const prisma = require("../prisma"); // adjust to wherever your Prisma client is exported

// const { requireAdminAuth } = require("../middleware/auth"); // adjust to your admin auth

// ── Response helpers (same shape as your other routes) ───────
const ok = (res, message, data = null, code = 200) =>
  res.status(code).json({ status: true, text: "Success", message, data, maintenance: false });

const fail = (res, code, message) =>
  res.status(code).json({ status: false, text: "Error", message, maintenance: false });

const handleError = (res, err, label) => {
  if (err.code === "P2002") {
    const fields = [].concat(err.meta?.target || []).join(", ");
    return fail(res, 409, `${fields || "Value"} already exists`);
  }
  if (err.code === "P2025") return fail(res, 404, "Record not found");
  if (err.code === "P2003") return fail(res, 400, "Invalid reference (role does not exist)");
  console.error(`${label} error:`, err);
  return fail(res, 500, err.message);
};

const parseId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const paginate = (page, limit) => {
  const safePage = Math.max(parseInt(page, 10) || 1, 1);
  const take = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
  return { safePage, take, skip: (safePage - 1) * take };
};

const buildPagination = (total, safePage, take) => ({
  total,
  page: safePage,
  limit: take,
  total_pages: Math.ceil(total / take),
});

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// EMP0001, EMP0002, ... built from the row id, so it can never collide.
const makeEmployeeCode = (id) => `EMP${String(id).padStart(4, "0")}`;

// ── Formatters (never expose passwordHash) ───────────────────
const formatRole = (r) => ({
  id: r.id,
  name: r.name,
  description: r.description,
  permissions: r.permissions,
  is_active: r.isActive,
  employee_count: r._count?.employees ?? undefined,
  created_at: r.createdAt,
  updated_at: r.updatedAt,
});

const formatEmployee = (e) => ({
  id: e.id,
  employee_code: e.employeeCode,
  full_name: e.fullName,
  email: e.email,
  phone: e.phone,
  role_id: e.roleId,
  role: e.role ? { id: e.role.id, name: e.role.name } : null,
  is_active: e.isActive,
  last_login_at: e.lastLoginAt,
  created_at: e.createdAt,
  updated_at: e.updatedAt,
});

const employeeInclude = { role: { select: { id: true, name: true } } };

// ═════════════════════════════════════════════════════════════
//  EMPLOYEE LOGIN  (public routes: keep these ABOVE requireAdminAuth)
// ═════════════════════════════════════════════════════════════

// Simple in-memory brute-force guard: 5 failed attempts per IP + email, 15 min lock.
// (Resets on server restart and is per process. Use Redis if you run several instances.)
const loginFails = new Map();
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

const isLocked = (key) => {
  const entry = loginFails.get(key);
  if (!entry) return false;
  if (Date.now() > entry.until) {
    loginFails.delete(key);
    return false;
  }
  return entry.count >= MAX_FAILS;
};

const recordFail = (key) => {
  const entry = loginFails.get(key);
  const now = Date.now();
  if (!entry || now > entry.until) {
    loginFails.set(key, { count: 1, until: now + LOCK_MS });
  } else {
    entry.count += 1;
  }
};

router.post("/employees/login", async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!email || !password) return fail(res, 400, "Email and password are required");

    const key = `${req.ip}:${email}`;
    if (isLocked(key)) {
      return fail(res, 429, "Too many failed attempts. Try again in 15 minutes.");
    }

    const employee = await prisma.amigoEmployee.findUnique({
      where: { email },
      include: { role: true },
    });

    const valid = employee ? await bcrypt.compare(password, employee.passwordHash) : false;
    if (!valid) {
      recordFail(key);
      return fail(res, 401, "Invalid email or password");
    }
    if (!employee.isActive) return fail(res, 403, "Account is disabled");
    if (!employee.role?.isActive) {
      return fail(res, 403, "Your role is inactive. Contact an administrator.");
    }

    loginFails.delete(key);
    await prisma.amigoEmployee.update({
      where: { id: employee.id },
      data: { lastLoginAt: new Date() },
    });

    return ok(res, "Login successful", {
      token: signEmployeeToken(employee),
      user: buildEmployeeSession(employee),
    });
  } catch (err) {
    return handleError(res, err, "Employee login");
  }
});

// Call this when the panel loads so the sidebar always matches the role's current pages.
router.get("/employees/me",  (req, res) =>
  ok(res, "Profile fetched successfully", buildEmployeeSession(req.employee)),
);

// Everything below is admin-only. Enable this once your admin auth is wired in:
// router.use(requireAdminAuth);

// ═════════════════════════════════════════════════════════════
//  ROLES
// ═════════════════════════════════════════════════════════════

// Cleans the sidebar list the panel sends.
// Drops items that are not paths (null, "", "#", objects, numbers), adds a missing leading "/",
// removes duplicates. Returns { sidebar } or { error } (the error names the bad item).
const cleanSidebar = (s) => {
  if (!Array.isArray(s)) return { error: `permissions.sidebar must be an array, got ${typeof s}` };

  const out = [];
  for (const item of s) {
    if (typeof item !== "string") continue; // null, undefined, objects, numbers
    let p = item.trim();
    if (!p || p === "#" || p === "/#") continue; // empty or group header with no page
    if (!p.startsWith("/")) p = `/${p}`;
    if (p.length > 200) return { error: `permissions.sidebar has a path that is too long: ${p.slice(0, 40)}...` };
    out.push(p);
  }

  const sidebar = [...new Set(out)];
  if (sidebar.length > 500) return { error: "permissions.sidebar can have at most 500 paths" };
  return { sidebar };
};

// Shared validation for role create/update. Returns { error } or { data }.
const validateRoleInput = (body, { partial }) => {
  const data = {};
  const { name, description, permissions, is_active } = body;

  if (name !== undefined || !partial) {
    const n = String(name ?? "").trim();
    if (n.length < 2 || n.length > 50) return { error: "Role name must be 2 to 50 characters" };
    data.name = n;
  }
  if (description !== undefined) {
    const d = description === null ? null : String(description).trim();
    if (d && d.length > 255) return { error: "Description must be 255 characters or less" };
    data.description = d || null;
  }
  if (permissions !== undefined) {
    if (permissions !== null && !isPlainObject(permissions)) {
      return { error: "permissions must be an object or null" };
    }

    let cleaned = permissions;
    if (permissions?.sidebar !== undefined) {
      const { sidebar, error } = cleanSidebar(permissions.sidebar);
      if (error) return { error };
      cleaned = { ...permissions, sidebar }; // do not change req.body
    }

    // Prisma needs DbNull to store a JSON null
    data.permissions = cleaned === null ? Prisma.DbNull : cleaned;
  }
  if (is_active !== undefined) {
    if (typeof is_active !== "boolean") return { error: "is_active must be true or false" };
    data.isActive = is_active;
  }
  return { data };
};

// CREATE
router.post("/roles/create", async (req, res) => {
  try {
    const { error, data } = validateRoleInput(req.body || {}, { partial: false });
    if (error) return fail(res, 400, error);

    const role = await prisma.amigoRole.create({ data });
    return ok(res, "Role created successfully", formatRole(role), 201);
  } catch (err) {
    return handleError(res, err, "Create role");
  }
});

// LIST
router.post("/roles/list", async (req, res) => {
  try {
    const { page, limit, search = "", is_active } = req.body || {};
    const { safePage, take, skip } = paginate(page, limit);

    const term = String(search || "").trim().slice(0, 100);
    const where = {
      ...(typeof is_active === "boolean" && { isActive: is_active }),
      ...(term && {
        OR: [
          { name: { contains: term, mode: "insensitive" } },
          { description: { contains: term, mode: "insensitive" } },
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      prisma.amigoRole.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        include: { _count: { select: { employees: true } } },
      }),
      prisma.amigoRole.count({ where }),
    ]);

    return res.status(200).json({
      status: true,
      text: "Success",
      message: "Roles fetched successfully",
      data: rows.map(formatRole),
      pagination: buildPagination(total, safePage, take),
      maintenance: false,
    });
  } catch (err) {
    return handleError(res, err, "List roles");
  }
});

// READ ONE
router.get("/roles/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return fail(res, 400, "Invalid role id");

    const role = await prisma.amigoRole.findUnique({
      where: { id },
      include: { _count: { select: { employees: true } } },
    });
    if (!role) return fail(res, 404, "Role not found");

    return ok(res, "Role fetched successfully", formatRole(role));
  } catch (err) {
    return handleError(res, err, "Get role");
  }
});

// UPDATE
router.put("/roles/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return fail(res, 400, "Invalid role id");

    const { error, data } = validateRoleInput(req.body || {}, { partial: true });
    if (error) return fail(res, 400, error);
    if (Object.keys(data).length === 0) return fail(res, 400, "Nothing to update");

    const role = await prisma.amigoRole.update({ where: { id }, data });
    return ok(res, "Role updated successfully", formatRole(role));
  } catch (err) {
    return handleError(res, err, "Update role");
  }
});

// DELETE (blocked while employees still use the role)
router.delete("/roles/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return fail(res, 400, "Invalid role id");

    const inUse = await prisma.amigoEmployee.count({ where: { roleId: id } });
    if (inUse > 0) {
      return fail(
        res,
        409,
        `Role is assigned to ${inUse} employee(s). Reassign them or deactivate the role instead.`,
      );
    }

    await prisma.amigoRole.delete({ where: { id } });
    return ok(res, "Role deleted successfully");
  } catch (err) {
    return handleError(res, err, "Delete role");
  }
});

// ═════════════════════════════════════════════════════════════
//  EMPLOYEES
// ═════════════════════════════════════════════════════════════

// Shared validation for employee create/update. Returns { error } or { data }.
// employee_code is NOT accepted from the client: it is generated on create.
// Password hashing happens in the route, not here.
const validateEmployeeInput = (body, { partial }) => {
  const data = {};
  const { full_name, email, phone, role_id, is_active, password } = body;

  if (full_name !== undefined || !partial) {
    const n = String(full_name ?? "").trim();
    if (n.length < 2 || n.length > 100) return { error: "Full name must be 2 to 100 characters" };
    data.fullName = n;
  }
  if (email !== undefined || !partial) {
    const e = String(email ?? "").trim().toLowerCase();
    if (!emailRegex.test(e) || e.length > 150) return { error: "A valid email is required" };
    data.email = e;
  }
  if (phone !== undefined) {
    const p = phone === null ? "" : String(phone).trim();
    if (p && !/^[0-9+\-\s]{7,20}$/.test(p)) return { error: "Invalid phone number" };
    data.phone = p || null; // empty -> null, so the unique index isn't hit by ""
  }
  if (role_id !== undefined || !partial) {
    const rid = parseId(role_id);
    if (!rid) return { error: "A valid role_id is required" };
    data.roleId = rid;
  }
  if (is_active !== undefined) {
    if (typeof is_active !== "boolean") return { error: "is_active must be true or false" };
    data.isActive = is_active;
  }
  if (password !== undefined || !partial) {
    if (typeof password !== "string" || password.length < 8 || password.length > 72) {
      return { error: "Password must be 8 to 72 characters" };
    }
  }
  return { data, password };
};

// CREATE
router.post("/employees/create", async (req, res) => {
  try {
    const body = req.body || {};
    const { error, data } = validateEmployeeInput(body, { partial: false });
    if (error) return fail(res, 400, error);

    const role = await prisma.amigoRole.findUnique({ where: { id: data.roleId } });
    if (!role) return fail(res, 400, "Role not found");
    if (!role.isActive) return fail(res, 400, "Role is inactive");

    const passwordHash = await bcrypt.hash(body.password, 10);

    // Insert first (the id is only known afterwards), then set the code from it.
    const employee = await prisma.$transaction(async (tx) => {
      const created = await tx.amigoEmployee.create({ data: { ...data, passwordHash } });
      return tx.amigoEmployee.update({
        where: { id: created.id },
        data: { employeeCode: makeEmployeeCode(created.id) },
        include: employeeInclude,
      });
    });

    return ok(res, "Employee created successfully", formatEmployee(employee), 201);
  } catch (err) {
    return handleError(res, err, "Create employee");
  }
});

// LIST
router.post("/employees/list", async (req, res) => {
  try {
    const { page, limit, search = "", role_id, is_active } = req.body || {};
    const { safePage, take, skip } = paginate(page, limit);

    const term = String(search || "").trim().slice(0, 100);
    const rid = parseId(role_id);
    const where = {
      ...(rid && { roleId: rid }),
      ...(typeof is_active === "boolean" && { isActive: is_active }),
      ...(term && {
        OR: [
          { fullName: { contains: term, mode: "insensitive" } },
          { email: { contains: term, mode: "insensitive" } },
          { phone: { contains: term } },
          { employeeCode: { contains: term, mode: "insensitive" } },
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      prisma.amigoEmployee.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        include: employeeInclude,
      }),
      prisma.amigoEmployee.count({ where }),
    ]);

    return res.status(200).json({
      status: true,
      text: "Success",
      message: "Employees fetched successfully",
      data: rows.map(formatEmployee),
      pagination: buildPagination(total, safePage, take),
      maintenance: false,
    });
  } catch (err) {
    return handleError(res, err, "List employees");
  }
});

// READ ONE
router.get("/employees/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return fail(res, 400, "Invalid employee id");

    const employee = await prisma.amigoEmployee.findUnique({
      where: { id },
      include: employeeInclude,
    });
    if (!employee) return fail(res, 404, "Employee not found");

    return ok(res, "Employee fetched successfully", formatEmployee(employee));
  } catch (err) {
    return handleError(res, err, "Get employee");
  }
});

// UPDATE (every field optional; password only changes when it is sent)
router.put("/employees/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return fail(res, 400, "Invalid employee id");

    const body = req.body || {};
    const { error, data } = validateEmployeeInput(body, { partial: true });
    if (error) return fail(res, 400, error);

    if (data.roleId !== undefined) {
      const role = await prisma.amigoRole.findUnique({ where: { id: data.roleId } });
      if (!role) return fail(res, 400, "Role not found");
      if (!role.isActive) return fail(res, 400, "Role is inactive");
    }

    if (body.password !== undefined) {
      data.passwordHash = await bcrypt.hash(body.password, 10);
    }

    if (Object.keys(data).length === 0) return fail(res, 400, "Nothing to update");

    const employee = await prisma.amigoEmployee.update({
      where: { id },
      data,
      include: employeeInclude,
    });
    return ok(res, "Employee updated successfully", formatEmployee(employee));
  } catch (err) {
    return handleError(res, err, "Update employee");
  }
});

// DELETE
router.delete("/employees/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return fail(res, 400, "Invalid employee id");

    await prisma.amigoEmployee.delete({ where: { id } });
    return ok(res, "Employee deleted successfully");
  } catch (err) {
    return handleError(res, err, "Delete employee");
  }
});

module.exports = router;