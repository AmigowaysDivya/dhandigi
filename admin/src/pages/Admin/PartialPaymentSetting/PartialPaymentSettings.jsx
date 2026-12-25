import { useEffect, useState } from "react";
import { Save, FileText } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

const defaultFormData = {
  partialPaymentTitle: "",
  partialPaymentContent: "",
  partialPaymentMaxAmount: "",
};

export default function PartialPaymentSettings() {
  const [formData, setFormData] =
    useState(defaultFormData);

  const [initialData, setInitialData] =
    useState(defaultFormData);

  const [loading, setLoading] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  /* =====================================================
     GET SETTINGS
  ===================================================== */

  const getSettings = async () => {
    try {
      setLoading(true);

      const token =
        localStorage.getItem("token");

      const response = await fetch(
        GetbaseUrl_Url(
          "get-partial-payment-settings"
        ),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({}),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            "Failed to load settings"
        );
      }

      if (data.success && data.data) {
        const settings = data.data;

        const loadedData = {
          partialPaymentTitle:
            settings.partialPaymentTitle || "",

          partialPaymentContent:
            settings.partialPaymentContent || "",

          partialPaymentMaxAmount:
            settings.partialPaymentMaxAmount !==
              null &&
            settings.partialPaymentMaxAmount !==
              undefined
              ? String(
                  settings.partialPaymentMaxAmount
                )
              : "",
        };

        setFormData(loadedData);

        /*
         * This is the original fetched data.
         * Dirty checking is done against this.
         */
        setInitialData(loadedData);
      }
    } catch (error) {
      console.error(
        "Failed to fetch partial payment settings:",
        error
      );

      toast.error(
        error.message ||
          "Failed to load partial payment settings"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getSettings();
  }, []);

  /* =====================================================
     HANDLE CHANGE
  ===================================================== */

  const handleChange = (field) => (e) => {
    setFormData((prev) => ({
      ...prev,
      [field]: e.target.value,
    }));
  };

  /* =====================================================
     DIRTY PAYLOAD
  ===================================================== */

  const getDirtyPayload = () => {
    const dirty = {};

    Object.keys(defaultFormData).forEach(
      (key) => {
        if (
          formData[key] !== initialData[key]
        ) {
          dirty[key] = formData[key];
        }
      }
    );

    return dirty;
  };

  const dirtyPayload = getDirtyPayload();

  const isDirty =
    Object.keys(dirtyPayload).length > 0;

  /* =====================================================
     SAVE
  ===================================================== */

  const handleSave = async (e) => {
    e.preventDefault();

    try {
      setSaving(true);

      const dirtyPayload =
        getDirtyPayload();

      /*
       * No changes
       */
      if (
        Object.keys(dirtyPayload).length === 0
      ) {
        toast.info("No changes to save");
        setSaving(false);
        return;
      }

      /*
       * Validation
       */

      if (
        formData.partialPaymentTitle.trim() ===
        ""
      ) {
        toast.error(
          "Partial payment title is required"
        );
        setSaving(false);
        return;
      }

      if (
        formData.partialPaymentContent.trim() ===
        ""
      ) {
        toast.error(
          "Partial payment content is required"
        );
        setSaving(false);
        return;
      }

      if (
        formData.partialPaymentMaxAmount ===
          "" ||
        Number(
          formData.partialPaymentMaxAmount
        ) <= 0
      ) {
        toast.error(
          "Please enter a valid maximum amount"
        );
        setSaving(false);
        return;
      }

      const token =
        localStorage.getItem("token");

      const response = await fetch(
        GetbaseUrl_Url(
          "save-partial-payment-settings"
        ),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(
            dirtyPayload
          ),
        }
      );

      const data = await response.json();

      if (data.success) {
        toast.success(
          "Settings saved successfully"
        );

        /*
         * The current form becomes
         * the new clean/original state.
         */
        setInitialData({
          ...formData,
        });
      } else {
        toast.error(
          data.message ||
            "Failed to save settings"
        );
      }
    } catch (error) {
      console.error(
        "Failed to save partial payment settings:",
        error
      );

      toast.error(
        "Something went wrong"
      );
    } finally {
      setSaving(false);
    }
  };

  /* =====================================================
     UI
  ===================================================== */

  return (
    <div className=" ">
      <div className="">

        {/* Page heading */}

        <div className="mb-5">
          <h1 className="text-[26px] font-bold text-green-700">
            Partial Payment Settings
          </h1>
          <p className="mt-1 text-sm text-gray-500">
             Manage the content and maximum amount
            allowed for partial payments.
          </p>
        </div>

        
        

        {/* Main card */}
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">

          {/* Green Header */}
         
           

            
          {/* Form */}
          <form onSubmit={handleSave}>

            {/* Title */}
            <div className="border-b border-gray-100 px-6 py-5">
              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-3">

                <div>
                  <label className="text-sm font-semibold text-gray-800">
                    Title
                    <span className="ml-1 text-red-500">
                      *
                    </span>
                  </label>

                  <p className="mt-1 text-xs text-gray-500">
                    Title displayed for partial payment.
                  </p>
                </div>

                <div className="md:col-span-2">
                  <input
                    type="text"
                    value={
                      formData.partialPaymentTitle
                    }
                    onChange={handleChange(
                      "partialPaymentTitle"
                    )}
                    placeholder="Enter title"
                    className="
                      h-11
                      w-full
                      max-w-md
                      rounded-lg
                      border
                      border-gray-300
                      bg-white
                      px-3
                      text-sm
                      text-gray-700
                      outline-none
                      transition
                      focus:border-[#086656]
                      focus:ring-2
                      focus:ring-[#086656]/10
                    "
                  />
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="border-b border-gray-100 px-6 py-5">
              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-3">

                <div>
                  <label className="text-sm font-semibold text-gray-800">
                    Content
                    <span className="ml-1 text-red-500">
                      *
                    </span>
                  </label>

                  <p className="mt-1 text-xs text-gray-500">
                    Content shown to customers
                    regarding partial payment.
                  </p>
                </div>

                <div className="md:col-span-2">
                  <textarea
                    value={
                      formData.partialPaymentContent
                    }
                    onChange={handleChange(
                      "partialPaymentContent"
                    )}
                    rows={8}
                    placeholder="Enter partial payment content..."
                    className="
                      xl:min-w-[600px]
                      w-full
                      xl:w-[600px]
                      rounded-lg
                      border
                      border-gray-300
                      bg-white
                      px-3
                      py-3
                      text-sm
                      leading-6
                      text-gray-700
                      outline-none
                      transition
                      resize-y
                      focus:border-[#086656]
                      focus:ring-2
                      focus:ring-[#086656]/10
                    "
                  />
                </div>
              </div>
            </div>

            {/* Maximum Amount */}
            <div className="border-b border-gray-100 px-6 py-5">
              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-3">

                <div>
                  <label className="text-sm font-semibold text-gray-800">
                    Max Amount
                    <span className="ml-1 text-red-500">
                      *
                    </span>
                  </label>

                  <p className="mt-1 text-xs text-gray-500">
                    Maximum amount allowed for
                    partial payment.
                  </p>
                </div>

                <div className="md:col-span-2">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={
                      formData.partialPaymentMaxAmount
                    }
                    onChange={handleChange(
                      "partialPaymentMaxAmount"
                    )}
                    placeholder="Enter maximum amount"
                    onWheel={(e) => e.currentTarget.blur()}
                    className="
                      h-11
                      w-full
                      max-w-md
                      rounded-lg
                      border
                      border-gray-300
                      bg-white
                      px-3
                      text-sm
                      text-gray-700
                      outline-none
                      transition
                      focus:border-[#086656]
                      focus:ring-2
                      focus:ring-[#086656]/10
                    "
                  />
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-6 py-4">

              <div className="text-xs text-gray-500">
                {isDirty ? (
                  <span className="font-medium text-amber-600">
                    You have unsaved changes
                  </span>
                ) : (
                  <span>
                    No unsaved changes
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={
                  saving ||
                  loading ||
                  !isDirty
                }
                className="
                  inline-flex
                  h-10
                  items-center
                  gap-2
                  rounded-lg
                  bg-[#086656]
                  px-6
                  text-sm
                  font-semibold
                  text-white
                  shadow-sm
                  transition-colors
                  hover:bg-[#075748]
                  disabled:cursor-not-allowed
                  disabled:bg-gray-300
                  disabled:text-gray-500
                "
              >
                <Save size={16} />

                {saving
                  ? "Saving..."
                  : "Update Settings"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}