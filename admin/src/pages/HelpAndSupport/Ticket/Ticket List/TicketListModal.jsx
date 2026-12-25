import { useEffect, useState } from "react";
import { X, Ticket, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../../api/Urls";
import CustomerSearchDropdown from "../../../../pages/TestAccount/CustomerSearchDropdown";

const STATUS_OPTIONS = [
  { value: "AWAITING_AGENT", label: "Awaiting Agent" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "RESOLVED", label: "Resolved" },
  { value: "CANCELLED", label: "Cancelled" },
];

const initialForm = {
  user_id: "",
  ticket_category_id: "",
  subject: "",
  description: "",
  status: "AWAITING_AGENT",
  estimated_review: "",
};

export default function TicketListModal({
  open,
  onClose,
  isEdit = false,
  data = null,
  onSuccess,
}) {
  const [form, setForm] = useState(initialForm);
  const [categories, setCategories] = useState([]);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [saving, setSaving] = useState(false);

  const token = localStorage.getItem("token");

  useEffect(() => {
    if (!open) return;

    if (isEdit && data) {
      setForm({
        user_id: data.userId ? String(data.userId) : "",
        ticket_category_id: data.ticket?.ticketCategoryId
          ? String(data.ticket.ticketCategoryId)
          : data.ticketCategoryId
            ? String(data.ticketCategoryId)
            : "",
        subject: data.subject || data.ticket?.subject || "",
        description: data.ticket?.description || data.description || "",
        status: data.status || "AWAITING_AGENT",
        estimated_review: data.estimatedReview || "",
      });
    } else {
      setForm(initialForm);
    }

    fetchCategories();
  }, [open, isEdit, data]);

  const fetchCategories = async () => {
    try {
      setLoadingCategories(true);

      const response = await fetch(GetbaseUrl_Url("ticket-category/list"), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          page: 1,
          limit: 1000,
          search: "",
          sortField: "title",
          sortOrder: "asc",
        }),
      });

      if (response.status === 401) {
        toast.error("Session expired. Please log in again.");
        localStorage.clear();
        window.location.href = "/login";
        return;
      }

      const result = await response.json();

      if (result.success) {
        const categoryData =
          result.data?.categories ||
          result.data?.list ||
          result.data?.items ||
          (Array.isArray(result.data) ? result.data : []);

        setCategories(categoryData);
      } else {
        setCategories([]);
        toast.error(result.message || "Failed to load ticket categories.");
      }
    } catch (error) {
      console.error("Fetch ticket categories error:", error);
      toast.error("Failed to load ticket categories.");
      setCategories([]);
    } finally {
      setLoadingCategories(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleClose = () => {
    if (saving) return;
    setForm(initialForm);
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!isEdit && !form.user_id) {
      toast.error("Please select a customer.");
      return;
    }

    if (!form.ticket_category_id) {
      toast.error("Please select a ticket category.");
      return;
    }

    if (!form.subject.trim()) {
      toast.error("Please enter the ticket subject.");
      return;
    }

    if (form.subject.trim().length > 255) {
      toast.error("Subject cannot exceed 255 characters.");
      return;
    }

    if (!form.description.trim()) {
      toast.error("Please enter the ticket description.");
      return;
    }

    if (form.estimated_review.trim().length > 100) {
      toast.error("Estimated review cannot exceed 100 characters.");
      return;
    }

    try {
      setSaving(true);

      const isCreating = !isEdit;
      const endpoint = isCreating
        ? "admin-ticket-create"
        : "admin-ticket-update";

      const payload = isCreating
        ? {
            user_id: Number(form.user_id),
            ticket_category_id: Number(form.ticket_category_id),
            subject: form.subject.trim(),
            description: form.description.trim(),
            status: form.status,
            estimated_review: form.estimated_review.trim() || null,
          }
        : {
            id: Number(data.id),
            status: form.status,
            estimated_review: form.estimated_review.trim() || null,
          };

      const response = await fetch(GetbaseUrl_Url(endpoint), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (response.status === 401) {
        toast.error("Session expired. Please log in again.");
        localStorage.clear();
        window.location.href = "/login";
        return;
      }

      const result = await response.json();

      if (!response.ok || !result.success) {
        toast.error(result.message || "Failed to save ticket.");
        return;
      }

      toast.success(
        result.message ||
          (isCreating
            ? "Ticket created successfully."
            : "Ticket updated successfully."),
      );

      onSuccess?.();
      handleClose();
    } catch (error) {
      console.error("Save ticket error:", error);
      toast.error("Something went wrong while saving the ticket.");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-green-100 p-2 dark:bg-green-900/40">
              <Ticket className="h-5 w-5 text-green-700 dark:text-emerald-400" />
            </div>

            <div>
              <h2 className="text-xl font-bold text-green-800 dark:text-emerald-400">
                {isEdit ? "Update Ticket" : "Create Ticket"}
              </h2>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {isEdit
                  ? "Update ticket status and review details."
                  : "Create a new support ticket for a customer."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={saving}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50 dark:hover:bg-gray-800 dark:hover:text-gray-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-5 overflow-y-auto p-6">
          {!isEdit && (
            <>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Customer <span className="text-red-500">*</span>
                </label>

                <CustomerSearchDropdown
                  value={form.user_id}
                  onChange={(value) =>
                    setForm((prev) => ({
                      ...prev,
                      user_id:
                        typeof value === "object"
                          ? String(value?.id || value?.userId || "")
                          : String(value || ""),
                    }))
                  }
                  placeholder="Search and select customer..."
                />
              </div>

              <div>
                <label
                  htmlFor="ticket_category_id"
                  className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
                >
                  Ticket Category <span className="text-red-500">*</span>
                </label>

                <select
                  id="ticket_category_id"
                  name="ticket_category_id"
                  value={form.ticket_category_id}
                  onChange={handleChange}
                  disabled={loadingCategories || saving}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                >
                  <option value="">
                    {loadingCategories
                      ? "Loading categories..."
                      : "Select ticket category"}
                  </option>

                  {categories.map((category) => (
                    <option key={category.id} value={String(category.id)}>
                      {category.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="subject"
                  className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
                >
                  Subject <span className="text-red-500">*</span>
                </label>

                <input
                  id="subject"
                  name="subject"
                  type="text"
                  maxLength={255}
                  value={form.subject}
                  onChange={handleChange}
                  placeholder="Enter ticket subject"
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                />
              </div>

              <div>
                <label
                  htmlFor="description"
                  className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
                >
                  Description <span className="text-red-500">*</span>
                </label>

                <textarea
                  id="description"
                  name="description"
                  rows={4}
                  value={form.description}
                  onChange={handleChange}
                  placeholder="Enter the ticket description"
                  className="w-full resize-y rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                />
              </div>
            </>
          )}

          {isEdit && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Reference Number
                </label>
                <input
                  value={data?.referenceNo || ""}
                  readOnly
                  className="w-full rounded-lg border border-gray-200 bg-gray-100 px-3 py-2.5 text-sm text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Customer ID
                </label>
                <input
                  value={data?.userId ?? ""}
                  readOnly
                  className="w-full rounded-lg border border-gray-200 bg-gray-100 px-3 py-2.5 text-sm text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Subject
                </label>
                <input
                  value={form.subject}
                  readOnly
                  className="w-full rounded-lg border border-gray-200 bg-gray-100 px-3 py-2.5 text-sm text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="status"
                className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Status <span className="text-red-500">*</span>
              </label>

              <select
                id="status"
                name="status"
                value={form.status}
                onChange={handleChange}
                disabled={saving}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
              >
                {STATUS_OPTIONS.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="estimated_review"
                className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Estimated Review
              </label>

              <input
                id="estimated_review"
                name="estimated_review"
                type="text"
                maxLength={100}
                value={form.estimated_review}
                onChange={handleChange}
                disabled={saving}
                placeholder="e.g. Within 24 hours"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-3 border-t border-gray-200 pt-4 dark:border-gray-700">
            <button
              type="button"
              onClick={handleClose}
              disabled={saving}
              className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-100 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving || loadingCategories}
              className="inline-flex items-center gap-2 rounded-lg bg-green-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving
                ? "Saving..."
                : isEdit
                  ? "Update Ticket"
                  : "Create Ticket"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
