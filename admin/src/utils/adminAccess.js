
import { navItems } from "../components/layout/AdminSidebar";

const BILLING = "https://dhanbill.dhandigigold.com/api/?url=";

// Must match billing's adminModules.js naming exactly:
//   "<Group label> - <Child label>"; Billing Management children keep plain labels
const nameFor = (group, child) =>
  group.label === "Billing Management"
    ? child.label
    : `${group.label} - ${child.label}`;

const ALL_MODULES = navItems.flatMap((item) =>
  item.children
    ? item.children.map((c) => ({
        moduleName: nameFor(item, c),
        path: c.path,
      }))
    : [
        {
          moduleName:
            item.label === "Dashboard" ? "Home Dashboard" : item.label,
          path: item.path,
        },
      ]
);

const hasAny = (p = {}) => Object.values(p).some((v) => v === 1);

const post = async (endpoint, body) => {
  const res = await fetch(BILLING + endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${endpoint} failed (${res.status})`);
  return res.json();
};

/**
 * @param {string} email      logged-in employee's email
 * @param {string} companyId  company id used by billing's credentials list
 * @returns {Promise<null | {roleName, sidebar, permissions}>}  null = no role / no access
 */
export async function loadEmployeeAccess(email, companyId) {
  // 1. email -> roleId
  // ⚠️ Check the Payload tab of "getcompany-credentials-listbyid" in the browser
  //    Network tab and use the exact body it sends.
  const creds = await post("getcompany-credentials-listbyid", { id: companyId });
  const me = (creds.users || []).find(
    (u) => u.email?.toLowerCase() === String(email).toLowerCase()
  );
  if (!me?.roleId) return null;

  // 2. roleId -> role (with accessModules)
  const roles = await post("getall-role-list", {});
  const role = (roles.data || []).find((r) => r._id === me.roleId);
  if (!role) return null;

  // 3. role -> allowed paths + permissions
  const granted = new Map(
    (role.accessModules || [])
      .filter((m) => hasAny(m.permissions))
      .map((m) => [m.moduleName, m.permissions])
  );

  return {
    roleName: role.roleName,
    sidebar: ALL_MODULES.filter((m) => granted.has(m.moduleName)).map(
      (m) => m.path
    ),
    permissions: Object.fromEntries(granted),
  };
}

// ---------- helpers for pages / buttons ----------

const getUser = () => {
  try {
    return JSON.parse(localStorage.getItem("user") || "{}");
  } catch {
    return {};
  }
};

// Super admin / company users (anything except "employee") can do everything.
// Usage: {can("Admin Management - Redeem Setting", "excelDownload") && <button>Excel</button>}
export const can = (moduleName, action) => {
  const u = getUser();
  if (u.user_type !== "employee") return true;
  return u.permissions?.[moduleName]?.[action] === 1;
};

// Route guard helper: is this path allowed for the current user?
export const canOpenPath = (pathname) => {
  const u = getUser();
  if (u.user_type !== "employee") return true;
  const allowed = new Set(u.sidebar || []);
  if (pathname === "/no-access") return true;
  return [...allowed].some((p) => p !== "/" && pathname.startsWith(p));
};