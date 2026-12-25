import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

export default function FirebaseSettings({
  settings,
  refreshSettings,
}) {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    firebaseProjectId: "",
    firebaseJson: "",
  });

  const [initialData, setInitialData] = useState({
    firebaseProjectId: "",
    firebaseJson: "",
  });

  // ========================================
  // LOAD SETTINGS
  // ========================================

  useEffect(() => {
    if (!settings) return;

    const firebaseJson =
      settings.firebaseJson || {};

    const data = {
      firebaseProjectId:
        settings.firebaseProjectId || "",

      firebaseJson:
        typeof firebaseJson === "string"
          ? firebaseJson
          : JSON.stringify(
            firebaseJson,
            null,
            2
          ),
    };

    setFormData(data);
    setInitialData(data);
  }, [settings]);

  // ========================================
  // HANDLE CHANGE
  // ========================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // ========================================
  // CHECK CHANGES
  // ========================================

  const hasChanges =
    JSON.stringify(formData) !==
    JSON.stringify(initialData);

  // ========================================
  // SUBMIT
  // ========================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");

      return;
    }

    // ----------------------------------------
    // Project ID validation
    // ----------------------------------------

    if (!formData.firebaseProjectId.trim()) {
      toast.error(
        "Firebase Project ID is required."
      );

      return;
    }

    // ----------------------------------------
    // JSON validation
    // ----------------------------------------

    if (!formData.firebaseJson.trim()) {
      toast.error(
        "Firebase JSON is required."
      );

      return;
    }

    let parsedFirebaseJson;

    try {
      parsedFirebaseJson = JSON.parse(
        formData.firebaseJson
      );
    } catch (error) {
      toast.error(
        "Invalid Firebase JSON. Please enter valid JSON."
      );

      return;
    }

    // ----------------------------------------
    // JSON object validation
    // ----------------------------------------

    if (
      typeof parsedFirebaseJson !== "object" ||
      parsedFirebaseJson === null ||
      Array.isArray(parsedFirebaseJson)
    ) {
      toast.error(
        "Firebase JSON must be a valid JSON object."
      );

      return;
    }

    if (!hasChanges) {
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "firebase-settings"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            firebaseProjectId:
              formData.firebaseProjectId.trim(),

            firebaseJson:
              parsedFirebaseJson,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to update Firebase settings."
        );
      }

      toast.success(
        result.message ||
        "Firebase settings updated successfully."
      );

      // Refresh common site settings
      refreshSettings();
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to update Firebase settings."
      );
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // UI
  // ========================================

  return (
    <form onSubmit={handleSubmit}>

      {/* =====================================
          HEADER
      ====================================== */}

      <div className="mb-6">
        <h2 className="text-xl font-semibold text-slate-800">
          Firebase Settings
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Configure Firebase project and service
          account settings.
        </p>
      </div>

      {/* =====================================
          FIREBASE SETTINGS
      ====================================== */}

      <div className="rounded-xl border border-slate-200 bg-white">

        {/* Firebase Project ID */}

        <div className="border-b border-slate-100 px-6 py-5">
          <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">

            <div>
              <label className="text-sm font-medium text-slate-700">
                Firebase Project ID
                <span className="ml-1 text-red-500">
                  *
                </span>
              </label>

              <p className="mt-1 text-xs text-slate-400">
                Enter your Firebase project ID.
              </p>
            </div>

            <div className="md:col-span-2">
              <input
                type="text"
                name="firebaseProjectId"
                value={
                  formData.firebaseProjectId
                }
                onChange={handleChange}
                placeholder="Enter Firebase Project ID"
                className="
                  w-full
                  rounded-lg
                  border
                  border-slate-300
                  px-3
                  py-2.5
                  text-sm
                  outline-none
                  transition
                  focus:border-blue-500
                  focus:ring-2
                  focus:ring-blue-100
                "
              />
            </div>

          </div>
        </div>

        {/* Firebase JSON */}

        <div className="px-6 py-5">
          <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-3">

            <div>
              <label className="text-sm font-medium text-slate-700">
                Firebase JSON
                <span className="ml-1 text-red-500">
                  *
                </span>
              </label>

              <p className="mt-1 text-xs text-slate-400">
                Paste your Firebase service account
                JSON configuration.
              </p>
            </div>

            <div className="md:col-span-2">
              <textarea
                rows={15}
                name="firebaseJson"
                value={formData.firebaseJson}
                onChange={handleChange}
                placeholder={`{
  "type": "service_account",
  "project_id": "your-project-id",
  "private_key_id": "...",
  "private_key": "...",
  "client_email": "...",
  "client_id": "...",
  "auth_uri": "...",
  "token_uri": "..."
}`}
                spellCheck={false}
                className="
                  w-full
                  resize-y
                  rounded-lg
                  border
                  border-slate-300
                  bg-slate-50
                  px-3
                  py-2.5
                  font-mono
                  text-sm
                  leading-6
                  outline-none
                  transition
                  focus:border-blue-500
                  focus:bg-white
                  focus:ring-2
                  focus:ring-blue-100
                "
              />

              <p className="mt-1.5 text-xs text-slate-400">
                Enter valid JSON format.
              </p>
            </div>

          </div>
        </div>

      </div>

      {/* =====================================
          UPDATE BUTTON
      ====================================== */}

      <div className="mt-8 flex justify-end border-t border-slate-200 pt-6">
        <button
          type="submit"
          disabled={
            !hasChanges || loading
          }
          className="
            rounded-lg
            bg-green-600
            px-8
            py-2.5
            text-sm
            font-medium
            text-white
            transition
            hover:bg-green-700
            disabled:cursor-not-allowed
            disabled:opacity-50
          "
        >
          {loading
            ? "Updating..."
            : "Update"}
        </button>
      </div>

    </form>
  );
}