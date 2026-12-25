import { useState, useEffect } from "react";
import { Save, X } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

export default function PaymentDueAlertSettings() {
  const [days, setDays] = useState([]);
  const [initialDays, setInitialDays] = useState([]);
  const [draft, setDraft] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  /* =====================================================
     GET SETTINGS
  ===================================================== */

  const getSettings = async () => {
    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      const response = await fetch(
        GetbaseUrl_Url("get-payment-due-alert-settings"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({}),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Failed to fetch payment due alert settings"
        );
      }

      const loadedDays = Array.isArray(result.data?.days)
        ? result.data.days
        : [];

      setDays(loadedDays);
      setInitialDays(JSON.parse(JSON.stringify(loadedDays)));
    } catch (error) {
      console.error("Get payment due alert settings error:", error);

      toast.error(
        error.message || "Failed to load payment due alert settings"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getSettings();
  }, []);

  /* =====================================================
     ADD DAY
  ===================================================== */

  const addDay = () => {
    const value = draft.trim();

    if (!value) {
      return;
    }

    const n = Number(value);

    if (!Number.isInteger(n) || n <= 0) {
      toast.error("Please enter a valid positive day");
      return;
    }

    if (days.includes(n)) {
      toast.info("This day has already been added");
      setDraft("");
      return;
    }

    setDays((prev) => [...prev, n].sort((a, b) => a - b));

    setDraft("");
  };

  /* =====================================================
     REMOVE DAY
  ===================================================== */

  const removeDay = (day) => {
    setDays((prev) => prev.filter((d) => d !== day));
  };

  /* =====================================================
     KEY DOWN
  ===================================================== */

  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addDay();
    }

    if (
      e.key === "Backspace" &&
      draft === "" &&
      days.length > 0
    ) {
      setDays((prev) => prev.slice(0, -1));
    }
  };

  /* =====================================================
     DIRTY CHECK
  ===================================================== */

  const isDirty =
    JSON.stringify(days) !== JSON.stringify(initialDays);

  /* =====================================================
     SAVE
  ===================================================== */

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!isDirty) {
      toast.info("No changes to save");
      return;
    }

    if (!Array.isArray(days)) {
      toast.error("Invalid days");
      return;
    }

    try {
      setSaving(true);

      const token = localStorage.getItem("token");

      const response = await fetch(
        GetbaseUrl_Url("save-payment-due-alert-settings"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            days,
          }),
        }
      );

      const result = await response.json();

      console.log(
        "Save payment due settings response:",
        result
      );

      if (!response.ok || !result.success) {
        throw new Error(
          result.message ||
            "Failed to save payment due alert settings"
        );
      }

      toast.success(
        result.message ||
          "Payment due alert settings saved successfully"
      );

      /* ================================================
         Backend response becomes new baseline
      ================================================= */

      const savedDays = Array.isArray(result.data?.days)
        ? result.data.days
        : days;

      setDays(savedDays);

      setInitialDays(
        JSON.parse(JSON.stringify(savedDays))
      );
    } catch (error) {
      console.error(
        "Save payment due alert settings error:",
        error
      );

      toast.error(
        error.message ||
          "Failed to save payment due alert settings"
      );
    } finally {
      setSaving(false);
    }
  };

  /* =====================================================
     LOADING
  ===================================================== */

  if (loading) {
    return (
      <div className="p-4 md:p-6">
        <div className="mb-5">
          <h1 className="text-[26px] font-bold text-[#086656]">
            Payment Due Alert Settings
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Configure Payment Due Alert options.
          </p>
        </div>

        <div className="rounded-2xl border border-gray-100 bg-white p-10 shadow-sm">
          <div className="flex items-center justify-center gap-3 text-sm text-gray-500">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-gray-200 border-t-[#086656]" />

            Loading payment due alert settings...
          </div>
        </div>
      </div>
    );
  }

  /* =====================================================
     UI
  ===================================================== */

  return (
    <>
      {/* PAGE HEADER */}
      <div className="mb-5">
        <h1 className="text-[26px] font-bold text-[#086656]">
          Payment Due Alert Settings
        </h1>

        <p className="mt-1 text-sm text-gray-500">
          Configure Payment Due Alert options.
        </p>
      </div>

      {/* CARD */}
      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        <form onSubmit={handleSubmit}>
          {/* BODY */}
          <div className="grid grid-cols-1 items-start gap-4 px-6 py-8 md:grid-cols-[140px_1fr]">
            <label className="mt-3 text-sm font-semibold uppercase tracking-wide text-[#086656]">
              Days
            </label>

            <div>
              {/* TAG INPUT */}
              <div
                className="
                  flex
                  min-h-11
                  w-full
                  flex-wrap
                  items-center
                  gap-2
                  rounded-lg
                  border
                  border-gray-200
                  bg-white
                  px-3
                  py-2
                  transition
                  focus-within:border-[#086656]
                  focus-within:ring-2
                  focus-within:ring-[#086656]/10
                "
              >
                {/* DAYS */}
                {days.map((day) => (
                  <span
                    key={day}
                    className="
                      flex
                      items-center
                      gap-1
                      rounded-full
                      bg-[#086656]/10
                      px-3
                      py-1
                      text-sm
                      font-medium
                      text-[#086656]
                    "
                  >
                    {day}

                    <button
                      type="button"
                      onClick={() => removeDay(day)}
                      aria-label={`Remove day ${day}`}
                      className="
                        text-[#086656]/70
                        transition
                        hover:text-red-500
                      "
                    >
                      <X size={13} />
                    </button>
                  </span>
                ))}

                {/* INPUT */}
                <input
                  type="text"
                  inputMode="numeric"
                  value={draft}
                  disabled={saving}
                  onChange={(e) => {
                    const value = e.target.value;

                    // Only allow numbers
                    if (/^\d*$/.test(value)) {
                      setDraft(value);
                    }
                  }}
                  onKeyDown={handleKeyDown}
                  onBlur={() => {
                    if (draft.trim()) {
                      addDay();
                    }
                  }}
                  placeholder={
                    days.length === 0
                      ? "Type a day and press Enter"
                      : "Add day"
                  }
                  className="
                    h-7
                    min-w-[100px]
                    flex-1
                    border-none
                    bg-transparent
                    text-sm
                    text-gray-800
                    outline-none
                    placeholder:text-gray-400
                  "
                />
              </div>

              {/* HELP TEXT */}
              <p className="mt-2 text-xs text-gray-500">
                Press{" "}
                <span className="font-medium text-gray-700">
                  Enter
                </span>{" "}
                or{" "}
                <span className="font-medium text-gray-700">
                  comma
                </span>{" "}
                to add a day. Example:{" "}
                <span className="font-semibold text-[#086656]">
                  1, 7, 15
                </span>
              </p>

              {/* DIRTY STATUS */}
              <p className="mt-1 text-xs">
                {isDirty ? (
                  <span className="font-medium text-amber-600">
                    Unsaved changes
                  </span>
                ) : (
                  <span className="text-gray-400">
                    Everything is up to date
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* FOOTER */}
          <div className="flex items-center justify-between border-t border-gray-100 bg-gray-50/50 p-5">
            <div className="text-xs text-gray-500">
              {isDirty
                ? `${days.length} day${
                    days.length !== 1 ? "s" : ""
                  } configured`
                : "No changes"}
            </div>

            <button
              type="submit"
              disabled={saving || loading || !isDirty}
              className="
                flex
                h-11
                items-center
                gap-2
                rounded-lg
                bg-[#086656]
                px-8
                text-sm
                font-semibold
                text-white
                shadow-lg
                shadow-[#086656]/20
                transition
                hover:bg-[#075747]
                disabled:cursor-not-allowed
                disabled:bg-gray-300
                disabled:text-gray-500
                disabled:shadow-none
              "
            >
              <Save size={16} />

              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}