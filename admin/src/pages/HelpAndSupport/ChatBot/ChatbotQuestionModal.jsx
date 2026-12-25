import { useEffect, useState } from "react";
import { GetbaseUrl_Url } from "../../../api/Urls";
import { Check, X, LoaderCircle } from "lucide-react";
import { toast } from "sonner";

const ChatbotQuestionModal = ({
  open,
  form,
  setForm,
  editingId,
  questions,
  saving = false,
  onClose,
  onSave,
}) => {
  const [navigationOptions, setNavigationOptions] = useState([]);
  const [navigationLoading, setNavigationLoading] = useState(false);

  useEffect(() => {
    if (!open) return;

    const fetchNavigations = async () => {
      setNavigationLoading(true);

      try {
        const token = localStorage.getItem("token");

        const response = await fetch(GetbaseUrl_Url("list-navigation"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            page: 1,
            limit: 100,
          }),
        });

        const result = await response.json();

        if (!response.ok || result.success === false) {
          throw new Error(
            result.message || "Failed to fetch navigation options",
          );
        }

        setNavigationOptions(Array.isArray(result.data) ? result.data : []);
      } catch (error) {
        console.error("Navigation fetch error:", error);
        toast.error(error.message || "Failed to load navigations");
        setNavigationOptions([]);
      } finally {
        setNavigationLoading(false);
      }
    };

    fetchNavigations();
  }, [open]);
  // Get all descendants so a question cannot be moved
  // beneath itself or one of its descendants.
  const getDescendants = (id) => {
    const result = new Set();

    const visit = (parentId) => {
      questions
        .filter((q) => q.parentQuestionId === parentId)
        .forEach((q) => {
          result.add(q.id);
          visit(q.id);
        });
    };

    visit(id);
    return result;
  };

  const descendants = editingId ? getDescendants(editingId) : new Set();

  const flattenQuestions = (parentId = null, depth = 0) => {
    return questions
      .filter((q) => q.parentQuestionId === parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
      .flatMap((q) => [{ ...q, depth }, ...flattenQuestions(q.id, depth + 1)]);
  };

  const parentOptions = flattenQuestions().filter(
    (q) => q.id !== editingId && !descendants.has(q.id),
  );

  const updateField = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
      ...(field === "parentQuestionId" && value !== ""
        ? { navigation: "" }
        : {}),
    }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              {editingId ? "Edit Chatbot Question" : "Add Chatbot Question"}
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Configure the answer and the next steps for customers.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onClose?.()}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={onSave} className="space-y-5 p-6">
          {/* Question */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              Question <span className="text-red-500">*</span>
            </label>

            <input
              required
              maxLength={500}
              value={form.question}
              onChange={(e) => updateField("question", e.target.value)}
              placeholder="Enter the question"
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
            />
          </div>

          {/* Parent Question */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              Parent Question
            </label>

            <select
              value={form.parentQuestionId}
              onChange={(e) => updateField("parentQuestionId", e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-green-600"
            >
              <option value="">Initial Question (Root)</option>

              {parentOptions.map((q) => (
                <option key={q.id} value={String(q.id)}>
                  {"— ".repeat(Math.min(q.depth, 6))}
                  {q.question}
                </option>
              ))}
            </select>

            <p className="mt-1 text-xs text-gray-500">
              Select Root for an initial question, or select a parent to create
              a related question.
            </p>
          </div>

          {/* Navigation — available for parent/root questions */}
          {!form.parentQuestionId && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700">
                Navigation
              </label>

              <select
                value={form.navigation || ""}
                onChange={(e) => updateField("navigation", e.target.value)}
                disabled={navigationLoading || saving}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 disabled:cursor-not-allowed disabled:bg-gray-100"
              >
                <option value="">
                  {navigationLoading
                    ? "Loading navigations..."
                    : "No navigation"}
                </option>

                {navigationOptions.map((item) => (
                  <option key={item.id} value={item.slug}>
                    {item.name} ({item.slug})
                  </option>
                ))}
              </select>

              <p className="mt-1 text-xs text-gray-500">
                Select a navigation managed in Navigation Management. Its slug
                will be returned to the mobile app.
              </p>
            </div>
          )}

          {/* Answer */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              Answer <span className="text-red-500">*</span>
            </label>

            <textarea
              required
              rows={5}
              maxLength={10000}
              value={form.answer}
              onChange={(e) => updateField("answer", e.target.value)}
              placeholder="Enter the answer displayed when a customer selects this question"
              className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
            />

            <p className="mt-1 text-xs text-gray-500">
              The answer appears before the related questions. You can configure
              both an answer and child questions.
            </p>
          </div>

          {/* Display order */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              Display Order
            </label>

            <input
              type="number"
              min="0"
              step="1"
              value={form.sortOrder}
              onChange={(e) => updateField("sortOrder", e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-green-600"
            />
          </div>

          {/* Feedback settings */}
          <div className="rounded-xl border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-gray-800">
              Answer Feedback
            </h3>

            <p className="mt-1 text-xs text-gray-500">
              Let customers tell you whether this answer helped them.
            </p>

            <label className="mt-4 flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={form.feedbackEnabled}
                onChange={(e) =>
                  updateField("feedbackEnabled", e.target.checked)
                }
                className="mt-0.5 h-4 w-4 accent-green-600"
              />

              <span>
                <span className="block text-sm font-medium text-gray-700">
                  Show Helpful / Not Helpful buttons
                </span>
                <span className="mt-1 block text-xs text-gray-500">
                  Helpful ends the conversation. Not Helpful offers further help
                  or related questions.
                </span>
              </span>
            </label>
          </div>

          {/* Support settings */}
          {/* <div className="rounded-xl border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-gray-800">
              Support Options
            </h3>

            <label className="mt-3 flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={form.showContactSupport}
                onChange={(e) =>
                  updateField("showContactSupport", e.target.checked)
                }
                className="mt-0.5 h-4 w-4 accent-green-600"
              />

              <span>
                <span className="block text-sm font-medium text-gray-700">
                  Show Contact Support option
                </span>
                <span className="mt-1 block text-xs text-gray-500">
                  Allow customers to request human assistance.
                </span>
              </span>
            </label>
          </div> */}

          {/* Active */}
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-200 p-4">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => updateField("isActive", e.target.checked)}
              className="h-4 w-4 accent-green-600"
            />

            <span>
              <span className="block text-sm font-medium text-gray-700">
                Active
              </span>
              <span className="mt-1 block text-xs text-gray-500">
                Only active questions should be available to customers.
              </span>
            </span>
          </label>

          {/* Footer */}
          <div className="flex justify-end gap-3 border-t pt-4">
            <button
              type="button"
              onClick={() => onClose?.()}
              disabled={saving}
              className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-green-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Check size={17} />
              {saving
                ? "Saving..."
                : editingId
                  ? "Update Question"
                  : "Save Question"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ChatbotQuestionModal;
