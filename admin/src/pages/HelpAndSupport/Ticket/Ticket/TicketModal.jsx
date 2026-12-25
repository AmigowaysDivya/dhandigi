import { useEffect, useState } from "react";
import { X, LoaderCircle, Ticket } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../../api/Urls";

const getToken = () => localStorage.getItem("token");

const TicketModal = ({ open, data, onClose, onSaved }) => {
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [ticketCategoryId, setTicketCategoryId] = useState("");
  const [status, setStatus] = useState("1");
  const [categories, setCategories] = useState([]);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    setSubject(data?.subject || "");
    setDescription(data?.description || "");
    setTicketCategoryId(
      String(data?.ticket_category_id ?? data?.ticketCategoryId ?? ""),
    );
    setStatus(String(data?.status ?? 1));
  }, [open, data]);

  useEffect(() => {
    if (!open) return;

    const fetchCategories = async () => {
      setLoadingCategories(true);

      try {
        const response = await fetch(GetbaseUrl_Url("ticket-category/list"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`,
          },
          body: JSON.stringify({
            page: 1,
            limit: 100,
            search: "",
            sortField: "createdAt",
            sortOrder: "desc",
            status: 1,
          }),
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Failed to load ticket categories");
        }

        const activeCategories = result.data || [];
        // Keep the currently assigned category visible while editing, even if it was deactivated.
        if (
          data?.ticketCategory &&
          !activeCategories.some((item) => item.id === data.ticketCategory.id)
        ) {
          activeCategories.push(data.ticketCategory);
        }
        setCategories(activeCategories);
      } catch (error) {
        console.error("Fetch ticket categories error:", error);
        toast.error(error.message || "Failed to load ticket categories");
        setCategories([]);
      } finally {
        setLoadingCategories(false);
      }
    };

    fetchCategories();
  }, [open, data]);

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!subject.trim()) {
      toast.error("Please enter the ticket subject");
      return;
    }

    if (!description.trim()) {
      toast.error("Please enter the ticket description");
      return;
    }

    if (!ticketCategoryId) {
      toast.error("Please select a ticket category");
      return;
    }

    if (!["0", "1"].includes(status)) {
      toast.error("Please select a valid ticket status");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        subject: subject.trim(),
        description: description.trim(),
        ticket_category_id: Number(ticketCategoryId),
        status: Number(status),
      };

      if (data?.id) payload.id = data.id;

      const response = await fetch(GetbaseUrl_Url("ticket/save"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to save ticket");
      }

      toast.success(
        result.message ||
          (data?.id
            ? "Ticket updated successfully"
            : "Ticket created successfully"),
      );

      onSaved();
    } catch (error) {
      console.error("Save ticket error:", error);
      toast.error(error.message || "Failed to save ticket");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
      <div className="my-auto w-full max-w-2xl overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-900">
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-green-100 p-2 text-green-700 dark:bg-green-900/40 dark:text-green-400">
              <Ticket size={22} />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                {data?.id ? "Edit Ticket" : "Add Ticket"}
              </h2>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Enter the ticket details below.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50 dark:hover:bg-gray-800"
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-5 px-6 py-5">
            <div>
              <label
                htmlFor="ticket-subject"
                className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Subject <span className="text-red-500">*</span>
              </label>
              <input
                id="ticket-subject"
                type="text"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder="Enter ticket subject"
                maxLength={255}
                required
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="ticket-category"
                className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Ticket Category <span className="text-red-500">*</span>
              </label>
              <select
                id="ticket-category"
                value={ticketCategoryId}
                onChange={(event) => setTicketCategoryId(event.target.value)}
                required
                disabled={loadingCategories}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              >
                <option value="">
                  {loadingCategories
                    ? "Loading categories..."
                    : "Select ticket category"}
                </option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.title}
                    {Number(category.status) === 0 ? " (Inactive)" : ""}
                  </option>
                ))}
              </select>
              {!loadingCategories && categories.length === 0 && (
                <p className="mt-1 text-xs text-amber-600">
                  No active categories found. Please create or activate a ticket
                  category first.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="ticket-status"
                className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Status <span className="text-red-500">*</span>
              </label>
              <select
                id="ticket-status"
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              >
                <option value="1">Active</option>
                <option value="0">Inactive</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="ticket-description"
                className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Description <span className="text-red-500">*</span>
              </label>
              <textarea
                id="ticket-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Enter ticket description"
                rows={5}
                required
                className="w-full resize-y rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-gray-200 px-6 py-4 dark:border-gray-700">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || loadingCategories || categories.length === 0}
              className="inline-flex items-center gap-2 rounded-lg bg-green-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving && <LoaderCircle size={17} className="animate-spin" />}
              {saving
                ? "Saving..."
                : data?.id
                  ? "Update Ticket"
                  : "Save Ticket"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default TicketModal;
