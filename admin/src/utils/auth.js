// Safely decode JWT payload (handles base64url)
export const getUserFromToken = () => {
  try {
    const token = localStorage.getItem("token");
    if (!token) return null;

    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(decodeURIComponent(escape(atob(base64))));

    return {
      id: payload.id,
      name: payload.name || "Admin",
      email: payload.email || "",
      mobile: payload.mobile || payload.phone || "",
      role: payload.role || "Admin",
    };
  } catch {
    return null;
  }
};

export const getInitials = (name = "") => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "A";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};