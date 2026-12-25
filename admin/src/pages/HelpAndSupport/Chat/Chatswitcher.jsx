import { Link, useLocation } from "react-router-dom";
import { Headset, MessageCircle } from "lucide-react";

const PERSONAL_PATH = "/billing-panel/admin/chat";
const SUPPORT_PATH = "/support-chat";

const isEmployeeUser = () => {
  try {
    return JSON.parse(localStorage.getItem("user") || "{}").user_type === "employee";
  } catch {
    return false;
  }
};

/**
 * Tab switcher shown at the top of both chat pages.
 * Props:
 *   supportBadge  (number) optional – e.g. count of WAITING support requests
 *   personalBadge (number) optional – e.g. unread personal chats
 */
export default function ChatSwitcher({ supportBadge = 0, personalBadge = 0 }) {
  const { pathname } = useLocation();
  const onSupport = pathname.startsWith(SUPPORT_PATH);

  const tabs = [
    {
      label: "Personal Chat",
      icon: MessageCircle,
      to: PERSONAL_PATH,
      active: !onSupport,
      badge: personalBadge,
    },
    // Employees don't have access to customer support (same rule as TopNav)
    ...(isEmployeeUser()
      ? []
      : [
          {
            label: "Customer Support",
            icon: Headset,
            to: SUPPORT_PATH,
            active: onSupport,
            badge: supportBadge,
          },
        ]),
  ];

  if (tabs.length < 2) return null;

  return (
    <div
      role="tablist"
      aria-label="Chat type"
      className="inline-flex items-center gap-1 rounded-xl border border-border bg-secondary/60 p-1"
    >
     {tabs.map(({ label, icon: Icon, to, active, badge }) => {
  const className = `flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
    active
      ? "bg-green-700 text-white shadow-sm"
      : "text-muted-foreground hover:bg-card hover:text-foreground"
  }`;

  const content = (
    <>
      <Icon size={16} />
      <span>{label}</span>
      {badge > 0 && (
        <span
          className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold ${
            active ? "bg-white/25 text-white" : "bg-destructive text-destructive-foreground"
          }`}
        >
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </>
  );

  // Personal chat is a different app: force a full page load
  return to === PERSONAL_PATH ? (
    <a key={to} href={to} role="tab" aria-selected={active} className={className}>
      {content}
    </a>
  ) : (
    <Link key={to} to={to} role="tab" aria-selected={active} className={className}>
      {content}
    </Link>
  );
})}
    </div>
  );
}