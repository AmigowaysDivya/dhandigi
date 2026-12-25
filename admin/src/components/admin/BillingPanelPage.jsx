// // BillingPanelPage.jsx
// export default function BillingPanelPage() {
//     return (
//         <iframe
//             src="https://dhanbill.dhandigigold.com/admin/"
//             title="Billing Panel"
//             className="w-full h-full border-0"
//             style={{ minHeight: "calc(100vh - 4rem)" }}
//         />
//     );
// }


// import { useLocation } from "react-router-dom";

// export default function BillingPanelPage() {
//     const location = useLocation();
//     const billingPath = location.pathname.replace(/^\/billing-panel/, "") || "/admin";

//     return (
//         <iframe
//             key={billingPath}
//             // src={`https://dhanbill.dhandigigold.com${billingPath}?embed=1`}
//             src={`https://dhanbill.dhandigigold.com${billingPath}`}
//             title="Billing Panel"
//             style={{ width: "100%", height: "100%", minHeight: "calc(100vh - 4rem)", border: 0 }}
//         />
//     );
// }



import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

const BILLING_ORIGIN = "https://dhanbill.dhandigigold.com";

const BILLING_STORAGE_KEYS = [
    "authToken",
    "branchId",
    "branchName",
    "branches",
    "categoryType",
    "companyId",
    "isMainBranch",
    "role",
    "roleName",
    "userId",
    "username",
    "usertype",
];


// ---- DigiGold super admin only (no company of its own) ----
const SUPER_ADMIN_BILLING = {
    companyId: "6b22426eb2e906bef2d4625a",
    categoryType: "6b224221b2e906bef2d4621c",
    branchId: "6b22431db2e906bef2d462f0",
    branchName: "Main Branch",
    isMainBranch: "true",
    branches: [
        {
            branch_id: "6b22431db2e906bef2d462f0",
            branch_name: "Main Branch",
            branch_shortname: "Main Branch",
            isMainBranch: "true",
            status: "1",
        },
        {
            branch_id: "6b224330b2e906bef2d4631d",
            branch_name: "Maharashtra",
            branch_shortname: "Maharashtra",
            isMainBranch: "false",
            status: "1",
        },
    ],
};

const seedSuperAdminBilling = () => {
    let user = {};
    try {
        user = JSON.parse(localStorage.getItem("user") || "{}");
    } catch { }

    // employees (billing or digigold) are untouched
    if (user.user_type === "employee") return;
    // already seeded for this user
    if (localStorage.getItem("companyId")) return;

    const s = SUPER_ADMIN_BILLING;
    const values = {
        authToken: localStorage.getItem("token") || "",
        companyId: s.companyId,
        categoryType: s.categoryType,
        branchId: s.branchId,
        branchName: s.branchName,
        isMainBranch: s.isMainBranch,
        branches: JSON.stringify(s.branches),
        roleName: "SUPER ADMIN",
        userId: String(user.id ?? ""),
        username: user.name || "Admin",
        usertype: "admin",
    };
    Object.entries(values).forEach(([k, v]) => localStorage.setItem(k, v));
};



const readBillingStorage = () => {
    const payload = {};
    BILLING_STORAGE_KEYS.forEach((key) => {
        const val = localStorage.getItem(key);
        if (val !== null) payload[key] = val;
    });
    return payload;
};

const encodeSyncHash = (payload) => {
    if (!Object.keys(payload).length) return "";
    try {
        const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
        return `#billingSync=${encoded}`;
    } catch {
        return "";
    }
};

export default function BillingPanelPage() {
    const location = useLocation();
    const iframeRef = useRef(null);
    const billingPath =
        location.pathname.replace(/^\/billing-panel/, "") || "/admin";

    seedSuperAdminBilling();

    const billingPayload = readBillingStorage();
    const syncHash = encodeSyncHash(billingPayload);

    // const billingPayload = readBillingStorage();
    // const syncHash = encodeSyncHash(billingPayload);

    const syncToBillingIframe = () => {
        const payload = readBillingStorage();
        if (!Object.keys(payload).length) return;
        iframeRef.current?.contentWindow?.postMessage(
            { type: "DIGIGOLD_AUTH_SYNC", payload },
            BILLING_ORIGIN
        );
    };

    useEffect(() => {
        const handleMessage = (event) => {
            if (event.origin !== BILLING_ORIGIN) return;

            if (event.data?.type === "BILLING_REQUEST_SYNC") {
                syncToBillingIframe();
                return;
            }

            if (event.data?.type === "BILLING_AUTH_SYNC" && event.data.payload) {
                BILLING_STORAGE_KEYS.forEach((key) => {
                    const value = event.data.payload[key];
                    if (value !== undefined && value !== null) {
                        localStorage.setItem(
                            key,
                            typeof value === "string" ? value : JSON.stringify(value)
                        );
                    }
                });
            }
        };

        window.addEventListener("message", handleMessage);
        return () => window.removeEventListener("message", handleMessage);
    }, []);

    return (
        <iframe
            ref={iframeRef}
            key={billingPath}
            src={`${BILLING_ORIGIN}${billingPath}?embed=1${syncHash}`}
            title="Billing Panel"
            onLoad={syncToBillingIframe}
            style={{
                width: "100%",
                height: "100%",
                minHeight: "calc(100vh - 4rem)",
                border: 0,
            }}
        />
    );
}