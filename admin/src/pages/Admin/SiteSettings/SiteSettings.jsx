import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";
import { X } from "lucide-react";
import AdminSettings from "./AdminSettings";
import SiteMode from "./SiteMode";
import AppWorkingTime from "./AppWorkingTime";
import SocialMediaSettings from "./SocialMediaSettings";
import SequelSettings from "./sequelSettings";
import SmsSettings from "./SmsSettings";
import FooterWidget from "./FooterWidget";
import AdminWhatsappNotification from "./AdminWhatsappNotification";
import ApplicationLinks from "./ApplicationLinks";
import SEOSettings from "./SEOSettings";
import FirebaseSettings from "./FirebaseSettings";
import WhatsappSettings from "./whatsappSettings";
import EmailSettings from "./EmailSettings";
import ApiKeySettings from "./APIKeySettings";
import DefaultCurrencySettings from "./DefaultCurrencySettings";
import "./SiteSettings.css";
import AppThemes from "./AppThemes";
import WebThemes from "./WebThemes";
export default function SiteSettings() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("admin");
  const [settings, setSettings] = useState(null);
  const [SocialMediaSetting, setSocialSetting] = useState(null);
  const [sequleSetting, setSequelSetting] = useState(null);
  const [smsSettings, setSmsSettings] = useState(null);
  const [footerSettings, setFooterSettings] = useState(null);
  const [whatsappSettings, setWhatsappSettings] = useState(null);
  const [whatsappNotificationSettings, setWhatsappNotificationSettings] = useState(null);
  const [applicationSettings, setApplicationSettings] = useState(null);
  const [seoSettings, setSeoSettings] = useState(null);
  const [fireBase, setFireBase] = useState(null);
  const [emailSettings, setEmailSettings] = useState(null);
  const [apiKey, setApiKeySettings] = useState(null);

  const fetchSettings = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(GetbaseUrl_Url("site-settings/admin-settings/view"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const result = await response.json();

      console.log("Resulttt: ", result);

      if (!response.ok) {
        throw new Error(result.message || "Failed to fetch settings.");
      }

      if (result.success) {
        setSettings(result.data);
      }
    } catch (error) {
      console.error(error);
      toast.error(error.message || "Failed to fetch settings.");
    } finally {
      setLoading(false);
    }
  };

  const fetchSocialSettings = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "site-settings/social-media-settings/view"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      console.log(
        "Social Media Settings:",
        result
      );

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to fetch social media settings."
        );
      }

      if (result.success) {
        setSocialSetting(result.data);
      }
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to fetch social media settings."
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchSequelSettings = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "site-settings/sequel-settings/view"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      console.log(
        "Sequel Settings:",
        result
      );

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to fetch sequel settings."
        );
      }

      if (result.success) {
        setSequelSetting(result.data);
      }
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to fetch sequel settings."
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchSmsSettings = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "site-settings/sms-settings/view"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      console.log(
        "SMS Settings:",
        result
      );

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to fetch SMS settings."
        );
      }

      if (result.success) {
        setSmsSettings(result.data);
      }
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to fetch SMS settings."
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchFooterSettings = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");
      return;
    }

    try {
      const response = await fetch(
        GetbaseUrl_Url(
          "site-settings/footer-widget/view"
        ),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to fetch footer widget settings."
        );
      }

      if (result.success) {
        setFooterSettings(result.data);
      }
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to fetch footer widget settings."
      );
    }
  };

  const fetchWhatsappSettings = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");
      return;
    }

    try {
      const response = await fetch(
        GetbaseUrl_Url(
          "site-settings/admin-whatsapp-notification/view"
        ),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to fetch WhatsApp notification settings."
        );
      }

      if (result.success) {
        setWhatsappSettings(result.data);
      }
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to fetch WhatsApp notification settings."
      );
    }
  };

  const fetchApplicationSettings = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");

      return;
    }

    try {
      const response = await fetch(
        GetbaseUrl_Url(
          "site-settings/application-link/view"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to fetch application links."
        );
      }

      if (result.success) {
        setApplicationSettings(result.data);
      }
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to fetch application links."
      );
    }
  };

  const fetchSEOSettings = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");

      return;
    }

    try {
      const response = await fetch(
        GetbaseUrl_Url("site-settings/seo/view"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to fetch SEO settings."
        );
      }

      if (result.success) {
        setSeoSettings(result.data);
      }
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to fetch SEO settings."
      );
    }
  };

  const fetchFirebaseSettings = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "firebase-settings/view"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      console.log(
        "Sequel Settings:",
        result
      );

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to fetch firebase settings."
        );
      }

      if (result.success) {
        setFireBase(result.data);
      }
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to fetch firebase settings."
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchWhatsappNotificationSettings = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "whatsapp-settings/list"
        ),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      console.log(
        "Whatsapp Settings:",
        result
      );

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to fetch Whatsapp settings."
        );
      }

      if (result.success) {
        setWhatsappNotificationSettings(result.data);
      }
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to fetch whatsapp settings."
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchEmailNotificationSettings = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "email-settings/list"
        ),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      console.log(
        "Email Settings:",
        result
      );

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to fetch email settings."
        );
      }

      if (result.success) {
        setEmailSettings(result.data);
      }
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to fetch email settings."
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchApiKeySettings = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "apiKey-settings/list"
        ),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      console.log(
        "API Key Settings:",
        result
      );

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to fetch API Key settings."
        );
      }

      if (result.success) {
        setApiKeySettings(result.data);
      }
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to fetch API Key settings."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
    fetchSocialSettings();
    fetchSequelSettings();
    fetchSmsSettings();
    fetchFooterSettings();
    fetchWhatsappSettings();
    fetchWhatsappNotificationSettings();
    fetchApplicationSettings();
    fetchSEOSettings();
    fetchFirebaseSettings();
    fetchEmailNotificationSettings();
    fetchApiKeySettings()
  }, []);

  return (
    <div className="site-settings rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
      {/* <div className="flex flex-col gap-4 border-b border-slate-200 p-6 md:flex-row md:items-center md:justify-between"> */}

      <div className=" p-4">
        <h1 className="text-2xl font-bold text-green-800 dark:text-green-300">
          Global Company Configuration
        </h1>
      </div>

      <div className="w-full overflow-x-auto scrollbar-thin">
        <div className="mx-2 flex min-w-max items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">

          <button
            type="button"
            onClick={() => setActiveTab("admin")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "admin"
              ? "bg-slate-900 text-green-300 shadow dark:bg-slate-700"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
          >
            Admin
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("site")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "site"
              ? "bg-slate-900 text-green-300 shadow dark:bg-slate-700"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
          >
            Site Mode
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("working")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "working"
              ? "bg-slate-900 text-green-300 shadow dark:bg-slate-700"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
          >
            App Working Time
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("theme")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "theme"
              ? "bg-slate-900 text-green-300 shadow dark:bg-slate-700"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
          >
            App Theme
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("webTheme")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "webTheme"
              ? "bg-slate-900 text-green-300 shadow dark:bg-slate-700"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
          >
            Web Theme
          </button>

           <button
            type="button"
            onClick={() => setActiveTab("currency")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "currency"
                ? "bg-slate-900 text-green-300 shadow dark:bg-slate-700"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
          >
            Default Currency
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("seo")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "seo"
              ? "bg-slate-900 text-green-300 shadow dark:bg-slate-700"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
          >
            Google Webmaster & SEO
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("social")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "social"
              ? "bg-slate-900 text-green-300 shadow dark:bg-slate-700"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
          >
            Social Media
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("sequel")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "sequel"
              ? "bg-slate-900 text-green-300 shadow dark:bg-slate-700"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
          >
            Sequel
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("sms")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "sms"
              ? "bg-slate-900 text-green-300 shadow dark:bg-slate-700"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
          >
            SMS
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("whatsappNotify")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "whatsappNotify"
              ? "bg-slate-900 text-green-300 shadow dark:bg-slate-700"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
          >
            Whatsapp
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("email")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "email"
              ? "bg-slate-900 text-green-300 shadow dark:bg-slate-700"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
          >
            Email
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("whatsapp")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "whatsapp"
              ? "bg-slate-900 text-green-300 shadow dark:bg-slate-700"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
          >
            Admin
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("firebase")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "firebase"
              ? "bg-slate-900 text-green-300 shadow dark:bg-slate-700"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
          >
            Firebase
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("footer")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "footer"
              ? "bg-slate-900 text-green-300 shadow dark:bg-slate-700"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
          >
            Footer Widget
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("application")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "application"
              ? "bg-white text-green-800 shadow"
              : "text-slate-600 hover:text-slate-900"
              }`}
          >
            Application Links
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("application")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "application"
              ? "bg-white text-green-800 shadow"
              : "text-slate-600 hover:text-slate-900"
              }`}
          >
            Application Links
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("apiKey")}
            className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-all ${activeTab === "apiKey"
              ? "bg-white text-green-800 shadow"
              : "text-slate-600 hover:text-slate-900"
              }`}
          >
            API Key
          </button>

        </div>
      </div>
      {/* </div> */}

      <div className="p-6">
        {activeTab === "admin" && (
          <AdminSettings
            settings={settings}
            refreshSettings={fetchSettings}
          />
        )}

        {activeTab === "site" && (
          <SiteMode
            settings={settings}
            refreshSettings={fetchSettings}
          />
        )}
        {activeTab === "theme" && <AppThemes />}
        {activeTab === "webTheme" && <WebThemes />}
         {activeTab === "currency" && <DefaultCurrencySettings />}


        {activeTab === "working" && (
          <AppWorkingTime
            settings={settings}
            refreshSettings={fetchSettings}
          />
        )}

        {activeTab === "social" && (
          <SocialMediaSettings
            settings={SocialMediaSetting}
            refreshSettings={fetchSocialSettings}
          />
        )}

        {activeTab === "sequel" && (
          <SequelSettings
            settings={sequleSetting}
            refreshSettings={fetchSequelSettings}
          />
        )}

        {activeTab === "sms" && (
          <SmsSettings
            settings={smsSettings}
            refreshSettings={fetchSmsSettings}
          />
        )}

        {activeTab === "firebase" && (
          <FirebaseSettings
            settings={fireBase}
            refreshSettings={fetchFirebaseSettings}
          />
        )}

        {activeTab === "seo" && (
          <SEOSettings
            settings={seoSettings}
            refreshSettings={fetchSEOSettings}
          />
        )}

        {activeTab === "footer" && (
          <FooterWidget
            settings={footerSettings}
            refreshSettings={fetchFooterSettings}
          />
        )}

        {activeTab === "whatsapp" && (
          <AdminWhatsappNotification
            settings={whatsappSettings}
            refreshSettings={fetchWhatsappSettings}
          />
        )}

        {activeTab === "whatsappNotify" && (
          <WhatsappSettings
            settings={whatsappNotificationSettings}
            refreshSettings={fetchWhatsappNotificationSettings}
          />
        )}

        {activeTab === "email" && (
          <EmailSettings
            settings={emailSettings}
            refreshSettings={fetchEmailNotificationSettings}
          />
        )}

        {activeTab === "application" && (
          <ApplicationLinks
            settings={applicationSettings}
            refreshSettings={fetchApplicationSettings}
          />
        )}

        {activeTab === "apiKey" && (
          <ApiKeySettings
            settings={apiKey}
            refreshSettings={fetchApiKeySettings}
          />
        )}
      </div>
    </div>
  );
}