import { useEffect, useState } from "react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";
import RichTextEditor from "../../../components/ui/RichTextEditor";

const defaultFormData = {
  purchaseGoldContent: "",
  sellGoldContent: "",
  buyGoldOfferLabel: "",
  purchaseGoldContentAlt: "",
  savingsCalculatorContent: "",
  deleteAccountContent: "",
  deleteAccountAlertContent: "",
  inviteContent: "",
  shareInviteContent: "",
};

export default function MobileContentManagement() {
  const [formData, setFormData] = useState(defaultFormData);
  const [initialData, setInitialData] = useState(defaultFormData);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const getSettings = async () => {
    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      const response = await fetch(
        GetbaseUrl_Url("get-mobile-content-settings"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({}),
        },
      );

      const data = await response.json();

      if (data.success && data.data) {
        const settings = data.data;

        const loadedData = {
          purchaseGoldContent: settings.purchaseGoldContent || "",
          sellGoldContent: settings.sellGoldContent || "",
          buyGoldOfferLabel: settings.buyGoldOfferLabel || "",
          purchaseGoldContentAlt: settings.purchaseGoldContentAlt || "",
          savingsCalculatorContent: settings.savingsCalculatorContent || "",
          deleteAccountContent: settings.deleteAccountContent || "",
          deleteAccountAlertContent: settings.deleteAccountAlertContent || "",
          inviteContent: settings.inviteContent || "",
          shareInviteContent: settings.shareInviteContent || "",
        };

        setFormData(loadedData);
        setInitialData(loadedData);
      }
    } catch (error) {
      console.error("Failed to fetch mobile content settings:", error);
      toast.error("Failed to load content settings");
    } finally {
      setLoading(false);
    }
  };

  const handleEditorChange = (field) => (value) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  useEffect(() => {
    getSettings();
  }, []);

  const handleChange = (field) => (e) => {
    setFormData((prev) => ({
      ...prev,
      [field]: e.target.value,
    }));
  };

  const getDirtyPayload = () => {
    const dirty = {};

    Object.keys(defaultFormData).forEach((key) => {
      if (formData[key] !== initialData[key]) {
        dirty[key] = formData[key];
      }
    });

    return dirty;
  };

  const isDirty = Object.keys(getDirtyPayload()).length > 0;

  const handleSave = async (e) => {
    e.preventDefault();

    try {
      setSaving(true);

      const dirtyPayload = getDirtyPayload();

      if (Object.keys(dirtyPayload).length === 0) {
        toast.info("No changes to save");
        setSaving(false);
        return;
      }

      const token = localStorage.getItem("token");

      const response = await fetch(
        GetbaseUrl_Url("save-mobile-content-settings"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(dirtyPayload),
        },
      );

      const data = await response.json();

      if (data.success) {
        toast.success("Settings saved successfully");
        setInitialData(formData);
      } else {
        toast.error(data.message || "Failed to save settings");
      }
    } catch (error) {
      console.error("Failed to save mobile content settings:", error);
      toast.error("Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  const fields = [
    {
      key: "purchaseGoldContent",
      label: "Purchase Gold Content",
      description: "Shown to customers on the purchase gold screen.",
      rows: 3,
    },
    {
      key: "sellGoldContent",
      label: "Sell Gold Content",
      description: "Shown to customers on the sell gold screen.",
      rows: 3,
    },
    {
      key: "buyGoldOfferLabel",
      label: "Buy Gold Offer Label",
      description: "Short label shown next to buy gold offers.",
      isInput: true,
    },
    {
      key: "purchaseGoldContentAlt",
      label: "Purchase Gold Content",
      description: "Additional purchase gold content.",
      rows: 3,
    },
    {
      key: "savingsCalculatorContent",
      label: "Savings Calculator Content",
      description: "Note shown alongside the savings calculator.",
      rows: 3,
    },
    {
      key: "deleteAccountContent",
      label: "Delete Account Content",
      description: "Explains what happens when a user deletes their account.",
      rows: 5,
    },
    {
      key: "deleteAccountAlertContent",
      label: "Delete Account Alert Content",
      description: "Confirmation message shown before account deletion.",
      rows: 2,
    },
    {
      key: "inviteContent",
      label: "Referral Invite Content",
      description:
        "Message template shared when users invite friends via referral link.",
      // isEditor: true,
      rows: 4,
    },
    {
      key: "shareInviteContent",
      label: "Share Invite Content",
      description: "Rich text content shown for sharing invite details.",
      isEditor: true,
    },
  ];

  return (
    <div className="w-full">
      <div className="mb-5">
        <h1 className="text-[26px] font-bold text-green-700">Mobile Content</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage the content shown across the mobile app.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <form onSubmit={handleSave}>
          {fields.map((field, index) => (
            <div
              key={`${field.key}-${index}`}
              className={`px-6 py-5 border-b border-gray-100 
              }`}
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                <div>
                  <label className="text-sm font-semibold text-gray-800">
                    {field.label}
                  </label>
                  <p className="text-xs text-gray-500 mt-1">
                    {field.description}
                  </p>
                </div>

                <div className="md:col-span-2">
                  {field.isEditor ? (
                    <div className="w-full xl:max-w-[700px]">
                      <RichTextEditor
                        value={formData[field.key] || ""}
                        onChange={handleEditorChange(field.key)}
                        placeholder={`Enter ${field.label}...`}
                      />
                    </div>
                  ) : field.isInput ? (
                    <input
                      type="text"
                      value={formData[field.key]}
                      onChange={handleChange(field.key)}
                      maxLength={50}
                      className="
                        w-full
                        max-w-sm
                        h-10
                        rounded-lg
                        border
                        border-gray-300
                        bg-white
                        px-3
                        text-sm
                        text-gray-700
                        outline-none
                        transition
                        focus:border-green-600
                        focus:ring-2
                        focus:ring-green-600/10
                      "
                    />
                  ) : (
                    <textarea
                      value={formData[field.key]}
                      onChange={handleChange(field.key)}
                      rows={field.rows}
                      className="
                        xl:min-w-[600px]
                        w-full
                        xl:w-[600px]
                        h-auto
                        rounded-lg
                        border
                        border-gray-300
                        bg-white
                        px-3
                        py-2
                        text-sm
                        text-gray-700
                        outline-none
                        transition
                        resize-y
                        focus:border-green-600
                        focus:ring-2
                        focus:ring-green-600/10
                      "
                    />
                  )}
                </div>
              </div>
            </div>
          ))}

          <div className="px-6 py-4 flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={saving || loading || !isDirty}
              className="
                px-6
                h-10
                rounded-lg
                bg-green-700
                hover:bg-green-800
                disabled:bg-gray-300
                disabled:cursor-not-allowed
                text-white
                text-sm
                font-semibold
                shadow-sm
                transition-colors
              "
            >
              {saving ? "Saving..." : "Update Settings"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
