import { useEffect, useMemo, useState, useCallback } from "react";
import { GetbaseUrl_Url } from "../../../api/Urls";
import ChatbotQuestionModal from "./ChatbotQuestionModal";
import {
  Search,
  Plus,
  ChevronRight,
  ChevronDown,
  MessageSquare,
  FolderTree,
  Pencil,
  Trash2,
  Check,
  CircleHelp,
  Eye,
  EyeOff,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";

const EMPTY_FORM = {
  question: "",
  answer: "",
  parentQuestionId: "",
  sortOrder: 1,
  isActive: true,
  feedbackEnabled: true,
  showContactSupport: false,
  navigation: "",
};

function buildTree(questions, parentId = null) {
  return questions
    .filter((q) => q.parentQuestionId === parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
    .map((q) => ({
      ...q,
      children: buildTree(questions, q.id),
    }));
}

function filterTree(nodes, search, statusFilter) {
  return nodes.reduce((result, node) => {
    const children = filterTree(node.children || [], search, statusFilter);

    const matchesSearch = node.question
      .toLowerCase()
      .includes(search.trim().toLowerCase());

    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && node.isActive) ||
      (statusFilter === "inactive" && !node.isActive);

    // Keep ancestors visible when a child matches.
    if ((matchesSearch && matchesStatus) || children.length > 0) {
      result.push({ ...node, children });
    }

    return result;
  }, []);
}

function collectDescendantIds(questions, id) {
  const found = new Set();

  function visit(parentId) {
    questions
      .filter((q) => q.parentQuestionId === parentId)
      .forEach((q) => {
        found.add(q.id);
        visit(q.id);
      });
  }

  visit(id);
  return found;
}

function QuestionNode({
  node,
  depth = 0,
  expanded,
  toggleExpanded,
  onAdd,
  onEdit,
  onDelete,
  onToggleStatus,
}) {
  const hasChildren = node.children.length > 0;
  const isExpanded = expanded.has(node.id);

  return (
    <div>
      <div
        className={[
          "group flex items-start gap-3 rounded-xl border",
          "border-gray-200 bg-white px-3 py-3",
          "transition hover:border-green-300 hover:bg-green-50/30",
          !node.isActive ? "opacity-60" : "",
        ].join(" ")}
        style={{ marginLeft: Math.min(depth * 20, 100) }}
      >
        <button
          type="button"
          onClick={() => toggleExpanded(node.id)}
          className="mt-1 rounded p-1 text-gray-500 hover:bg-gray-100"
          aria-label={isExpanded ? "Collapse" : "Expand"}
        >
          {hasChildren ? (
            isExpanded ? (
              <ChevronDown size={17} />
            ) : (
              <ChevronRight size={17} />
            )
          ) : (
            <span className="block h-[17px] w-[17px]" />
          )}
        </button>

        <div className="mt-0.5 rounded-lg bg-green-50 p-2 text-green-700">
          {hasChildren ? <FolderTree size={19} /> : <MessageSquare size={19} />}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="break-words text-sm font-semibold text-gray-800">
              {node.question}
            </h3>

            <span
              className={[
                "rounded-full px-2 py-0.5 text-xs font-medium",
                node.isActive
                  ? "bg-green-100 text-green-700"
                  : "bg-gray-100 text-gray-500",
              ].join(" ")}
            >
              {node.isActive ? "Active" : "Inactive"}
            </span>
          </div>

          <p className="mt-1 text-xs text-gray-500">
            {hasChildren
              ? `${node.children.length} direct child question(s)`
              : "Leaf question"}
            {" · "}
            {node.feedbackEnabled ? "Feedback enabled" : "Feedback disabled"}
            {node.navigation && (
              <>
                {" · "}
                Navigation:{" "}
                <span className="font-medium text-green-700">
                  {node.navigation}
                </span>
              </>
            )}
          </p>

          <p className="mt-2 line-clamp-2 whitespace-pre-line text-sm text-gray-600">
            {node.answer || "No answer configured"}
          </p>

          {node.showContactSupport && (
            <p className="mt-1 text-xs text-gray-500">
              Contact Support enabled
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title="Add child question"
            onClick={() => onAdd(node.id)}
            className="rounded-lg p-2 text-green-700 hover:bg-green-100"
          >
            <Plus size={17} />
          </button>

          <button
            type="button"
            title="Edit question"
            onClick={() => onEdit(node)}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
          >
            <Pencil size={16} />
          </button>

          <button
            type="button"
            title={node.isActive ? "Deactivate" : "Activate"}
            onClick={() => onToggleStatus(node)}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
          >
            {node.isActive ? <Eye size={16} /> : <EyeOff size={16} />}
          </button>

          <button
            type="button"
            title="Delete question"
            onClick={() => onDelete(node)}
            className="rounded-lg p-2 text-red-500 hover:bg-red-50"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      {hasChildren && isExpanded && (
        <div className="mt-2 space-y-2 border-l-2 border-green-100 pl-2">
          {node.children.map((child) => (
            <QuestionNode
              key={child.id}
              node={child}
              depth={depth + 1}
              expanded={expanded}
              toggleExpanded={toggleExpanded}
              onAdd={onAdd}
              onEdit={onEdit}
              onDelete={onDelete}
              onToggleStatus={onToggleStatus}
            />
          ))}
        </div>
      )}
    </div>
  );
}

async function chatbotApi(endpoint, payload = {}) {
  const token = localStorage.getItem("token");

  const response = await fetch(GetbaseUrl_Url(`chatbot-question/${endpoint}`), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok || result.success === false) {
    throw new Error(result.message || "Something went wrong");
  }

  return result;
}

export default function ChatbotQuestionSettings() {
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [expanded, setExpanded] = useState(new Set());
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const loadQuestions = useCallback(async () => {
    setLoading(true);

    try {
      const result = await chatbotApi("list", {
        search: "",
        status: "",
      });

      setQuestions(Array.isArray(result.data) ? result.data : []);
    } catch (error) {
      console.error("Load chatbot questions error:", error);
      toast.error(error.message || "Failed to load chatbot questions");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  const tree = useMemo(
    () => filterTree(buildTree(questions), search, statusFilter),
    [questions, search, statusFilter],
  );

  const activeCount = questions.filter((q) => q.isActive).length;

  const rootCount = questions.filter((q) => q.parentQuestionId === null).length;

  function openAdd(parentId = null) {
    setEditingId(null);

    setForm({
      ...EMPTY_FORM,
      parentQuestionId: parentId == null ? "" : String(parentId),
      sortOrder:
        questions.filter((q) => q.parentQuestionId === parentId).length + 1,
    });

    setModalOpen(true);
  }

  async function openEdit(question) {
    try {
      const result = await chatbotApi("get", { id: question.id });
      const item = result.data;

      setEditingId(item.id);

      setForm({
        question: item.question || "",
        answer: item.answer || "",
        parentQuestionId:
          item.parentQuestionId == null ? "" : String(item.parentQuestionId),
        sortOrder: item.sortOrder ?? 0,
        isActive: item.isActive ?? true,
        feedbackEnabled: item.feedbackEnabled ?? true,
        showContactSupport: item.showContactSupport ?? false,
        navigation: item.navigation || "",
      });

      setModalOpen(true);
    } catch (error) {
      console.error("Get chatbot question error:", error);
      toast.error(error.message || "Failed to load question");
    }
  }

  async function saveQuestion(e) {
    e.preventDefault();

    if (saving) return;

    const questionText = form.question.trim();
    const answerText = form.answer.trim();

    if (!questionText) {
      toast.error("Please enter a question.");
      return;
    }

    if (!answerText) {
      toast.error("Please enter an answer.");
      return;
    }

    const parentId = form.parentQuestionId
      ? Number(form.parentQuestionId)
      : null;

    if (parentId !== null && !questions.some((q) => q.id === parentId)) {
      toast.error("The selected parent question does not exist.");
      return;
    }

    if (editingId) {
      const descendants = collectDescendantIds(questions, editingId);

      if (
        parentId === editingId ||
        (parentId !== null && descendants.has(parentId))
      ) {
        toast.error("A question cannot be its own parent or descendant.");
        return;
      }
    }

    const duplicate = questions.some(
      (q) =>
        q.id !== editingId &&
        q.parentQuestionId === parentId &&
        q.question.trim().toLowerCase() === questionText.toLowerCase(),
    );

    if (duplicate) {
      toast.error("This question already exists under the selected parent.");
      return;
    }

    const payload = {
      ...(editingId ? { id: editingId } : {}),
      question: questionText,
      answer: answerText,
      parentQuestionId: parentId,
      sortOrder: Math.max(0, Number(form.sortOrder) || 0),
      isActive: Boolean(form.isActive),
      feedbackEnabled: Boolean(form.feedbackEnabled),
      showContactSupport: Boolean(form.showContactSupport),
      navigation: parentId === null ? form.navigation || null : null,
    };

    setSaving(true);

    try {
      const result = await chatbotApi("save", payload);

      toast.success(
        result.message ||
          (editingId
            ? "Question updated successfully."
            : "Question added successfully."),
      );

      setModalOpen(false);
      setEditingId(null);
      setForm(EMPTY_FORM);

      if (parentId !== null) {
        setExpanded((prev) => new Set([...prev, parentId]));
      }

      await loadQuestions();
    } catch (error) {
      console.error("Save chatbot question error:", error);
      toast.error(error.message || "Failed to save question");
    } finally {
      setSaving(false);
    }
  }

  async function deleteQuestion(node) {
    const hasChildren = questions.some((q) => q.parentQuestionId === node.id);

    const message = hasChildren
      ? `Delete "${node.question}" and all its child questions? This cannot be undone.`
      : `Delete "${node.question}"?`;

    if (!window.confirm(message)) return;

    try {
      const result = await chatbotApi("delete", { id: node.id });

      toast.success(result.message || "Question deleted successfully.");

      setExpanded((prev) => {
        const next = new Set(prev);
        next.delete(node.id);
        return next;
      });

      await loadQuestions();
    } catch (error) {
      console.error("Delete chatbot question error:", error);
      toast.error(error.message || "Failed to delete question");
    }
  }

  async function toggleStatus(node) {
    const nextStatus = !node.isActive;

    try {
      const result = await chatbotApi("status", {
        id: node.id,
        is_active: nextStatus,
      });

      toast.success(
        result.message ||
          (nextStatus ? "Question activated." : "Question deactivated."),
      );

      await loadQuestions();
    } catch (error) {
      console.error("Update chatbot question status error:", error);
      toast.error(error.message || "Failed to update question status");
    }
  }

  function toggleExpanded(id) {
    setExpanded((prev) => {
      const next = new Set(prev);

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
  }

  function expandAll() {
    setExpanded(new Set(questions.map((q) => q.id)));
  }

  function collapseAll() {
    setExpanded(new Set());
  }

  return (
    <div className="min-h-screen">
      <div className="mx-auto space-y-6">
        {/* Page header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-green-900">
              Chatbot Question Management
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              Manage chatbot questions, answers, feedback, and support options
              from one place.
            </p>
          </div>

          <button
            type="button"
            onClick={() => openAdd(null)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-800"
          >
            <Plus size={18} />
            Add Root Question
          </button>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            {
              label: "Total Questions",
              value: questions.length,
              icon: MessageSquare,
            },
            {
              label: "Initial Questions",
              value: rootCount,
              icon: FolderTree,
            },
            {
              label: "Active Questions",
              value: activeCount,
              icon: Check,
            },
          ].map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-500">{label}</p>

                <span className="rounded-lg bg-green-50 p-2 text-green-700">
                  <Icon size={20} />
                </span>
              </div>

              <p className="mt-3 text-2xl font-bold text-gray-900">{value}</p>
            </div>
          ))}
        </div>

        {/* Question tree */}
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-200 p-4 md:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search questions..."
                  className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-green-600"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-green-600"
              >
                <option value="all">All statuses</option>
                <option value="active">Active questions</option>
                <option value="inactive">Inactive questions</option>
              </select>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={expandAll}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
                >
                  Expand All
                </button>

                <button
                  type="button"
                  onClick={collapseAll}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
                >
                  Collapse
                </button>
              </div>
            </div>
          </div>

          <div className="p-4 md:p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-gray-900">Question Tree</h2>

                <p className="mt-1 text-xs text-gray-500">
                  Add child questions at any level using the + button.
                </p>
              </div>

              <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600">
                {questions.length} total
              </span>
            </div>

            {loading ? (
              <div className="py-16 text-center text-sm text-gray-500">
                Loading chatbot questions...
              </div>
            ) : tree.length > 0 ? (
              <div className="space-y-3">
                {tree.map((node) => (
                  <QuestionNode
                    key={node.id}
                    node={node}
                    expanded={expanded}
                    toggleExpanded={toggleExpanded}
                    onAdd={openAdd}
                    onEdit={openEdit}
                    onDelete={deleteQuestion}
                    onToggleStatus={toggleStatus}
                  />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center py-16 text-center">
                <CircleHelp size={40} className="text-gray-300" />

                <h3 className="mt-3 font-semibold text-gray-800">
                  No questions found
                </h3>

                <p className="mt-1 text-sm text-gray-500">
                  Add a root question or adjust your filters.
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("all");
                  }}
                  className="mt-4 inline-flex items-center gap-2 text-sm text-green-700"
                >
                  <RotateCcw size={15} />
                  Reset Filters
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add/Edit modal */}
      {modalOpen && (
        <ChatbotQuestionModal
          open={modalOpen}
          form={form}
          setForm={setForm}
          editingId={editingId}
          questions={questions}
          saving={saving}
          onClose={() => setModalOpen(false)}
          onSave={saveQuestion}
        />
      )}
    </div>
  );
}
