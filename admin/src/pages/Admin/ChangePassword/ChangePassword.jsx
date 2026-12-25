import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { LockKeyhole, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

export default function ChangePassword() {
  const navigate = useNavigate();

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm();

  const newPassword = watch("new_password", "");

  // ----------------------------------------
  // Password validation
  // ----------------------------------------
  const validatePassword = (password) => {
    if (password.length < 8) {
      return "Password must be at least 8 characters.";
    }

    if (!/[A-Z]/.test(password)) {
      return "Password must contain at least 1 uppercase letter.";
    }

    if (!/[a-z]/.test(password)) {
      return "Password must contain at least 1 lowercase letter.";
    }

    if (!/[0-9]/.test(password)) {
      return "Password must contain at least 1 number.";
    }

    if (!/[!@#$%^&*(),.?":{}|<>_\-+=/\\[\]`~;'']/.test(password)) {
      return "Password must contain at least 1 special character.";
    }

    if (password.trim() !== password) {
      return "Password must not start or end with spaces.";
    }

    return true;
  };

  // ----------------------------------------
  // Submit
  // ----------------------------------------
  const onSubmit = async (data) => {
    console.log("Change password entered");
    const token = localStorage.getItem("token");
    console.log("Token: ", token);
    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login"); 
      return;
    }

    try {
      const res = await fetch(
        GetbaseUrl_Url("change-password"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            current_password: data.current_password,
            new_password: data.new_password,
            confirm_password: data.confirm_password,
          }),
        }
      );

      const result = await res.json();

      if (!res.ok) {
        throw new Error(
          result.message || "Failed to change password."
        );
      }

      toast.success(
        result.message || "Password changed successfully."
      );

      reset();

      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
    } catch (err) {
      console.error("Change password error:", err);

      toast.error(
        err.message || "Something went wrong."
      );
    }
  };

  return (
    <div className="w-full rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-[#151722] md:p-8">
      <h2 className="mb-6 text-3xl font-bold text-[#086656] dark:text-emerald-400">
        Change Password
      </h2>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-6"
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
          }
        }}
      >
        {/* -------------------------------- */}
        {/* Current Password */}
        {/* -------------------------------- */}
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[220px_1fr]">
          <label className="pt-3 font-medium text-slate-700 dark:text-slate-200">
            Current Password{" "}
            <span className="text-red-500">*</span>
          </label>

          <div>
            <div className="relative w-1/2">
              <input
                type={showCurrentPassword ? "text" : "password"}
                autoComplete="current-password"
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 pr-11 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/20 dark:border-slate-600 dark:bg-[#1c1f2b] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-400 dark:focus:ring-emerald-400/20"
                placeholder="Enter current password"
                {...register("current_password", {
                  required: "Current password is required",
                  validate: (value) =>
                    value.trim() !== "" ||
                    "Current password cannot be empty.",
                })}
              />

              <button
                type="button"
                onClick={() =>
                  setShowCurrentPassword((prev) => !prev)
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 transition hover:text-[#086656] dark:text-slate-400 dark:hover:text-emerald-400"
              >
                {showCurrentPassword ? (
                  <EyeOff size={19} />
                ) : (
                  <Eye size={19} />
                )}
              </button>
            </div>

            {errors.current_password && (
              <p className="mt-1.5 text-xs text-red-500">
                {errors.current_password.message}
              </p>
            )}
          </div>
        </div>

        {/* -------------------------------- */}
        {/* New Password */}
        {/* -------------------------------- */}
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[220px_1fr]">
          <label className="pt-3 font-medium text-slate-700 dark:text-slate-200">
            New Password{" "}
            <span className="text-red-500">*</span>
          </label>

          <div>
            <div className="relative w-1/2">
              <input
                type={
                  showNewPassword
                    ? "text"
                    : "password"
                }
                autoComplete="new-password"
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 pr-11 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/20 dark:border-slate-600 dark:bg-[#1c1f2b] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-400 dark:focus:ring-emerald-400/20"
                placeholder="Enter new password"
                {...register("new_password", {
                  required: "New password is required",
                  validate: validatePassword,
                })}
              />

              <button
                type="button"
                onClick={() =>
                  setShowNewPassword(
                    (prev) => !prev
                  )
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 transition hover:text-[#086656]"
                aria-label={
                  showNewPassword
                    ? "Hide new password"
                    : "Show new password"
                }
              >
                {showNewPassword ? (
                  <EyeOff size={19} />
                ) : (
                  <Eye size={19} />
                )}
              </button>
            </div>

            {errors.new_password && (
              <p className="mt-1.5 text-xs text-red-500">
                {errors.new_password.message}
              </p>
            )}

            {/* Password Instructions */}
            <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              <p className="mb-1 font-medium text-slate-600 dark:text-slate-300">
                Password must contain:
              </p>

              <ul className="ml-4 list-disc space-y-1">
                <li>At least 8 characters</li>
                <li>At least 1 uppercase letter (A-Z)</li>
                <li>At least 1 lowercase letter (a-z)</li>
                <li>At least 1 number (0-9)</li>
                <li>
                  At least 1 special character (!@#$%^&*)
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* -------------------------------- */}
        {/* Confirm Password */}
        {/* -------------------------------- */}
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[220px_1fr]">
          <label className="pt-3 font-medium text-slate-700 dark:text-slate-200">
            Retype Password{" "}
            <span className="text-red-500">*</span>
          </label>

          <div>
            <div className="relative w-1/2">
              <input
                type={
                  showConfirmPassword
                    ? "text"
                    : "password"
                }
                autoComplete="new-password"
                placeholder="Retype new password"
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 pr-11 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/20 dark:border-slate-600 dark:bg-[#1c1f2b] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-400 dark:focus:ring-emerald-400/20"
                {...register("confirm_password", {
                  required:
                    "Please retype password",
                  validate: (value) =>
                    value === newPassword ||
                    "Passwords do not match",
                })}
              />

              <button
                type="button"
                onClick={() =>
                  setShowConfirmPassword(
                    (prev) => !prev
                  )
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 transition hover:text-[#086656] dark:text-slate-400 dark:hover:text-emerald-400"
                aria-label={
                  showConfirmPassword
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
              >
                {showConfirmPassword ? (
                  <EyeOff size={19} />
                ) : (
                  <Eye size={19} />
                )}
              </button>
            </div>

            {errors.confirm_password && (
              <p className="mt-1.5 text-xs text-red-500">
                {errors.confirm_password.message}
              </p>
            )}
          </div>
        </div>

        {/* -------------------------------- */}
        {/* Button */}
        {/* -------------------------------- */}
        <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-[220px_1fr]">
          <div></div>

          <div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#086656] px-7 text-sm font-medium text-white transition hover:bg-[#0a7a67] dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <LockKeyhole size={18} />

              {isSubmitting
                ? "Changing..."
                : "Change Password"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}