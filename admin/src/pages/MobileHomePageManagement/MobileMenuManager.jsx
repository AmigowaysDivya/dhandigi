import React, { useState } from "react";
import SidebarMenuManager from "./MobileSidebarManagement";
import FooterMenuManagement from "./MobileFooterManager"
 
export default function MobileMenuManager() {
  const [activeTab, setActiveTab] = useState("sidebar"); // "sidebar" | "footer"

  const tabs = [
    { id: "sidebar", label: "Sidebar Menu" },
    { id: "footer", label: "Footer Menu" },
  ];

  return (
    <>
     <h1 className="text-3xl font-bold text-teal-700 pb-4">
        App Menu Management
      </h1>
    <div className=" font-sans">
       
      <div className="flex gap-1 mb-5 border-b border-gray-200">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-sm font-medium -mb-px border-b-2 transition-colors ${
              activeTab === tab.id
                ? "border-gray-900 text-gray-900"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab=== "sidebar" ? <SidebarMenuManager  className="max-w-2xl "/> :
      <FooterMenuManagement />}
    </div>
    </>
  );
}