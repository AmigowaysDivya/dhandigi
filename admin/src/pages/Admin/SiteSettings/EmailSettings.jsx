import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

export default function EmailSettings({
  settings,
  refreshSettings,
}) {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    emailMode: "",
    mailerType: "",

    smtpHost: "",
    smtpPort: "",
    smtpEncryption: "STARTTLS",
    smtpUname: "",
    smtpPassword: "",

    fromName: "",
    fromEmail: "",

    domainSmtpPort: "",
    domainIncomingServer: "",
    domainOutgoingServer: "",
    domainSmtpUname: "",
    domainSmtpPassword: "",
  });

  const [initialData, setInitialData] = useState({
    emailMode: "",
    mailerType: "",

    smtpHost: "",
    smtpPort: "",
    smtpEncryption: "STARTTLS",
    smtpUname: "",
    smtpPassword: "",

    fromName: "",
    fromEmail: "",

    domainSmtpPort: "",
    domainIncomingServer: "",
    domainOutgoingServer: "",
    domainSmtpUname: "",
    domainSmtpPassword: "",
  });

  // ----------------------------------------
  // Load existing settings
  // ----------------------------------------

  useEffect(() => {
    if (!settings) return;

    const data = {
      emailMode: settings.emailMode || "",
      mailerType: settings.mailerType || "",

      smtpHost: settings.smtpHost || "",
      smtpPort: settings.smtpPort || "",
      smtpEncryption: settings.smtpEncryption || "STARTTLS",
      smtpUname: settings.smtpUname || "",
      smtpPassword: settings.smtpPassword || "",

      fromName: settings.fromName || "",
      fromEmail: settings.fromEmail || "",

      domainSmtpPort: settings.domainSmtpPort || "",
      domainIncomingServer:
        settings.domainIncomingServer || "",
      domainOutgoingServer:
        settings.domainOutgoingServer || "",
      domainSmtpUname:
        settings.domainSmtpUname || "",
      domainSmtpPassword:
        settings.domainSmtpPassword || "",
    };

    setFormData(data);
    setInitialData(data);
  }, [settings]);

  // ----------------------------------------
  // Handle input change
  // ----------------------------------------

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // ----------------------------------------
  // Check changes
  // ----------------------------------------

  const hasChanges =
    JSON.stringify(formData) !==
    JSON.stringify(initialData);

  // ----------------------------------------
  // Submit
  // ----------------------------------------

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

    if (!hasChanges) {
      return;
    }

    if(!formData.smtpHost) {
      toast("SMTP Host is required")
      return
    }

    if(!formData.smtpPort) {
      toast("SMTP Port is required")
      return
    }

    if(!formData.smtpUname) {
      toast("SMTP Username is required")
      return
    }

    if(!formData.smtpPassword) {
      toast("SMTP Password is required")
      return
    }

    if(!formData.fromName) {
      toast("From name is required")
      return
    }

    if(!formData.fromEmail) {
      toast("From email is required")
      return
    }

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "email-settings"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            emailMode: formData.emailMode,
            mailerType: formData.mailerType,

            smtpHost: formData.smtpHost,
            smtpPort: formData.smtpPort
              ? Number(formData.smtpPort)
              : null,

            smtpEncryption:
              formData.smtpEncryption,

            smtpUname: formData.smtpUname,
            smtpPassword:
              formData.smtpPassword,

            fromName: formData.fromName,
            fromEmail: formData.fromEmail,

            domainSmtpPort:
              formData.domainSmtpPort
                ? Number(formData.domainSmtpPort)
                : null,

            domainIncomingServer:
              formData.domainIncomingServer,

            domainOutgoingServer:
              formData.domainOutgoingServer,

            domainSmtpUname:
              formData.domainSmtpUname,

            domainSmtpPassword:
              formData.domainSmtpPassword,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to update email settings."
        );
      }

      toast.success(
        result.message ||
        "Email settings updated successfully."
      );

      refreshSettings();

    } catch (error) {
      console.error(
        "Failed to update email settings:",
        error
      );

      toast.error(
        error.message ||
        "Failed to update email settings."
      );

    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>

      {/* -------------------------------- */}
      {/* Header */}
      {/* -------------------------------- */}

      <div>
        <h2 className="text-xl font-semibold text-slate-800">
          Email Settings
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Configure your application's email and SMTP settings.
        </p>
      </div>


      {/* -------------------------------- */}
      {/* GENERAL SETTINGS */}
      {/* -------------------------------- */}

      <div className="mt-6">

        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          General Settings
        </h3>

        <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">

          {/* Email Mode */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Email Mode
            </label>

            <select
              name="emailMode"
              value={formData.emailMode}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="">
                Select Email Mode
              </option>

              <option value="smtp">
                SMTP
              </option>

              <option value="domain">
                Domain Mail
              </option>
            </select>
          </div>


          {/* Mailer Type */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Mailer Type
            </label>

            <select
              name="mailerType"
              value={formData.mailerType}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="">
                Select Mailer Type
              </option>

              <option value="smtp">
                SMTP
              </option>

              <option value="mail">
                Mail
              </option>
            </select>
          </div>

        </div>
      </div>


      {/* Divider */}

      <div className="my-8 border-t border-slate-200" />


      {/* -------------------------------- */}
      {/* SMTP SETTINGS */}
      {/* -------------------------------- */}

      <div>

        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-blue-500" />

          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Server Connection
          </h3>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">

          {/* SMTP Host */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              SMTP Host
              <span className="ml-1 text-red-500">*</span>
            </label>

            <input
              type="text"
              name="smtpHost"
              value={formData.smtpHost}
              onChange={handleChange}
              placeholder="smtp.hostinger.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>


          {/* SMTP Port */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Port
              <span className="ml-1 text-red-500">*</span>
            </label>

            <select
              name="smtpPort"
              value={formData.smtpPort}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="">
                Select Port
              </option>

              <option value="465">
                465 — SSL/TLS
              </option>

              <option value="587">
                587 — TLS
              </option>

              <option value="25">
                25 — SMTP
              </option>
            </select>
          </div>


          {/* Encryption */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Encryption
            </label>

            <select
              name="smtpEncryption"
              value={formData.smtpEncryption}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="STARTTLS">
                STARTTLS
              </option>

              <option value="SSL/TLS">
                SSL/TLS
              </option>

              <option value="NONE">
                None
              </option>
            </select>
          </div>


          {/* Username */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Username
              <span className="ml-1 text-red-500">*</span>
            </label>

            <input
              type="text"
              name="smtpUname"
              value={formData.smtpUname}
              onChange={handleChange}
              placeholder="noreply@example.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>


          {/* Password */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Password / App Password
              <span className="ml-1 text-red-500">*</span>
            </label>

            <input
              type="password"
              name="smtpPassword"
              value={formData.smtpPassword}
              onChange={handleChange}
              placeholder="Enter SMTP password"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

        </div>

      </div>


      {/* -------------------------------- */}
      {/* SENDER IDENTITY */}
      {/* -------------------------------- */}

      <div className="mt-10">

        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-blue-500" />

          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Sender Identity
          </h3>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">

          {/* From Name */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              From Name
            </label>

            <input
              type="text"
              name="fromName"
              value={formData.fromName}
              onChange={handleChange}
              placeholder="AKR Lottery"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />

            <p className="mt-1 text-xs text-slate-400">
              Shows in the user's inbox as the sender name.
            </p>
          </div>


          {/* From Email */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              From Email
              <span className="ml-1 text-red-500">*</span>
            </label>

            <input
              type="email"
              name="fromEmail"
              value={formData.fromEmail}
              onChange={handleChange}
              placeholder="noreply@example.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

        </div>

      </div>


      {/* -------------------------------- */}
      {/* DOMAIN SETTINGS */}
      {/* -------------------------------- */}

      <div className="mt-10">

        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-slate-400" />

          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Domain Mail Settings
          </h3>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">

          {/* Domain SMTP Port */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Domain SMTP Port
            </label>

            <input
              type="number"
              name="domainSmtpPort"
              value={formData.domainSmtpPort}
              onChange={handleChange}
              placeholder="465"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>


          {/* Incoming Server */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Incoming Server
            </label>

            <input
              type="text"
              name="domainIncomingServer"
              value={formData.domainIncomingServer}
              onChange={handleChange}
              placeholder="imap.example.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>


          {/* Outgoing Server */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Outgoing Server
            </label>

            <input
              type="text"
              name="domainOutgoingServer"
              value={formData.domainOutgoingServer}
              onChange={handleChange}
              placeholder="smtp.example.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>


          {/* Domain Username */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Domain Username
            </label>

            <input
              type="text"
              name="domainSmtpUname"
              value={formData.domainSmtpUname}
              onChange={handleChange}
              placeholder="noreply@example.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>


          {/* Domain Password */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Domain Password
            </label>

            <input
              type="password"
              name="domainSmtpPassword"
              value={formData.domainSmtpPassword}
              onChange={handleChange}
              placeholder="Enter domain password"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

        </div>

      </div>


      {/* -------------------------------- */}
      {/* DIVIDER */}
      {/* -------------------------------- */}

      <div className="my-8 border-t border-slate-200" />


      {/* -------------------------------- */}
      {/* ACTION BUTTON */}
      {/* -------------------------------- */}

      <div className="flex justify-end pt-2">

        <button
          type="submit"
          disabled={!hasChanges || loading}
          className="rounded-lg bg-green-600 px-8 py-2.5 text-sm font-medium text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading
            ? "Updating..."
            : "Update"}
        </button>

      </div>

    </form>
  );
}