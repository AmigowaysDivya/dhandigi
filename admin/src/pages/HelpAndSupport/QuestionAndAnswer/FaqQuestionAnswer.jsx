import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Edit3, Trash2, Plus } from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../../api/Urls";
import TablePagination from "../../../components/ui/TablePagination";
import TableToolbar from "../../../components/ui/TableToolbar";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";
import FaqQuestionAnswerModal from "./FaqQuestionAnswerModal";
import FaqQuestionAnswerViewModal from "./FaqQuestionAnswerViewModal";

export default function FaqQuestionAnswer() {
  const navigate = useNavigate();

  // ========================================
  // TABLE DATA
  // ========================================

  const [questions, setQuestions] = useState([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [showDetailsModal, setShowDetailsModal] = useState(false);

  const [dateRange, setDateRange] = useState({
    from: null,
    to: null,
  });

  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  const [visibleColumns, setVisibleColumns] = useState({
    categoryName: true,
    question: true,
    answer: true,
    createdAt: true,
    updatedAt: true,
  });

  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedQuestion, setSelectedQuestion] = useState(null);

  // ========================================
  // COLUMNS
  // ========================================

  const columns = [
    { key: "categoryName", label: "Category" },
    { key: "question", label: "Question" },
    { key: "answer", label: "Answer" },
    { key: "createdAt", label: "Created Date" },
    { key: "updatedAt", label: "Updated Date" },
  ];

  // ========================================
  // SORT
  // ========================================

  const handleSort = (field) => {
    if (sortField !== field) {
      setSortField(field);
      setSortOrder("asc");
      return;
    }

    if (sortOrder === "asc") {
      setSortOrder("desc");
      return;
    }

    setSortField("");
    setSortOrder("");
  };

  // ========================================
  // FETCH FAQ QUESTIONS & ANSWERS
  // ========================================

  const fetchQuestions = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("faq-question-answer/list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          page,
          limit,
          search,
          fromDate: dateRange.from
            ? dateRange.from.toISOString().slice(0, 10)
            : null,
          toDate: dateRange.to ? dateRange.to.toISOString().slice(0, 10) : null,
          sortField: sortField || "createdAt",
          sortOrder: sortOrder || "desc",
        }),
      });

      const result = await response.json();

      if (response.status === 401) {
        localStorage.clear();
        navigate("/login");
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Failed to fetch FAQ questions and answers.",
        );
      }

      setQuestions(result.data || []);
      setTotalPages(result.pagination?.totalPages || 1);
      setTotalCount(result.pagination?.totalCount || 0);
    } catch (error) {
      console.error("Fetch FAQ questions and answers error:", error);
      toast.error(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // DELETE FAQ QUESTION & ANSWER
  // ========================================

  const handleDelete = async (id) => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    const confirmed = await confirmToggle({
      title: "Delete FAQ Question & Answer?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });

    if (!confirmed) return;

    try {
      const response = await fetch(
        GetbaseUrl_Url("faq-question-answer/delete"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ id }),
        },
      );

      const result = await response.json();

      if (response.status === 401) {
        localStorage.clear();
        navigate("/login");
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Failed to delete FAQ question and answer.",
        );
      }

      toast.success(
        result.message || "FAQ question and answer deleted successfully.",
      );

      if (questions.length === 1 && page > 1) {
        setPage((previous) => previous - 1);
      } else {
        fetchQuestions();
      }
    } catch (error) {
      console.error("Delete FAQ question and answer error:", error);
      toast.error(error.message || "Something went wrong.");
    }
  };

  // ========================================
  // MODAL
  // ========================================

  const handleClose = () => {
    setShowModal(false);
    setShowDetailsModal(false);
    setIsEdit(false);
    setSelectedQuestion(null);
  };

  const handleAdd = () => {
    setIsEdit(false);
    setSelectedQuestion(null);
    setShowModal(true);
  };

  const handleEdit = (item) => {
    setSelectedQuestion(item);
    setShowDetailsModal(false);
    setIsEdit(true);
    setShowModal(true);
  };

  const handleView = (item) => {
    setSelectedQuestion(item);
    setShowDetailsModal(true);
  };

  // ========================================
  // LOAD TABLE
  // ========================================

  useEffect(() => {
    fetchQuestions();
  }, [page, limit, search, dateRange, sortField, sortOrder]);

  // ========================================
  // FORMAT DATE
  // ========================================

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  // ========================================
  // RETURN
  // ========================================

  return (
    <div className="text-gray-900 dark:text-gray-100">
      {/* HEADER */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
            FAQ Questions & Answers
          </h2>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Manage FAQ questions and answers for your customers.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAdd}
          className="flex items-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 text-white transition hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          <Plus size={18} />
          Add FAQ
        </button>
      </div>

      {/* TOOLBAR */}
      <TableToolbar
        search={search}
        setSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder="Search question, answer, or category..."
        filters={[]}
        onFilterChange={() => {}}
        dateRange={dateRange}
        setDateRange={(value) => {
          setDateRange(value);
          setPage(1);
        }}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => {
          setSearch("");
          setDateRange({ from: null, to: null });
          setSortField("");
          setSortOrder("");
          setPage(1);
        }}
      />

      {/* TABLE */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-slate-800 dark:text-slate-200">
              <tr>
                <th className="px-6 py-4 text-left">SNo</th>

                {visibleColumns.categoryName && (
                  <th className="px-6 py-4 text-left">Category</th>
                )}

                {visibleColumns.question && (
                  <th
                    onClick={() => handleSort("question")}
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Question
                      {sortField === "question" ? (
                        sortOrder === "asc" ? (
                          "▲"
                        ) : (
                          "▼"
                        )
                      ) : (
                        <span className="text-gray-400">⇅</span>
                      )}
                    </div>
                  </th>
                )}

                {visibleColumns.answer && (
                  <th
                    onClick={() => handleSort("answer")}
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Answer
                      {sortField === "answer" ? (
                        sortOrder === "asc" ? (
                          "▲"
                        ) : (
                          "▼"
                        )
                      ) : (
                        <span className="text-gray-400">⇅</span>
                      )}
                    </div>
                  </th>
                )}

                {visibleColumns.createdAt && (
                  <th
                    onClick={() => handleSort("createdAt")}
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Created Date
                      {sortField === "createdAt" ? (
                        sortOrder === "asc" ? (
                          "▲"
                        ) : (
                          "▼"
                        )
                      ) : (
                        <span className="text-gray-400">⇅</span>
                      )}
                    </div>
                  </th>
                )}

                {visibleColumns.updatedAt && (
                  <th
                    onClick={() => handleSort("updatedAt")}
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Updated Date
                      {sortField === "updatedAt" ? (
                        sortOrder === "asc" ? (
                          "▲"
                        ) : (
                          "▼"
                        )
                      ) : (
                        <span className="text-gray-400">⇅</span>
                      )}
                    </div>
                  </th>
                )}

                <th className="px-6 py-4 text-left">Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={
                      Object.values(visibleColumns).filter(Boolean).length + 2
                    }
                    className="py-10 text-center"
                  >
                    Loading...
                  </td>
                </tr>
              ) : questions.length === 0 ? (
                <tr>
                  <td
                    colSpan={
                      Object.values(visibleColumns).filter(Boolean).length + 2
                    }
                    className="py-10 text-center text-gray-500"
                  >
                    No FAQ Questions & Answers Found
                  </td>
                </tr>
              ) : (
                questions.map((item, index) => (
                  <tr
                    key={item.id}
                    className="border-t border-gray-100 dark:border-slate-700"
                  >
                    <td className="px-6 py-4">
                      {(page - 1) * limit + index + 1}
                    </td>

                    {visibleColumns.categoryName && (
                      <td className="px-6 py-4 font-medium text-gray-800 dark:text-slate-100">
                        {item.category?.name || item.categoryName || "-"}
                      </td>
                    )}

                    {visibleColumns.question && (
                      <td className="max-w-xs px-6 py-4">
                        <button
                          type="button"
                          onClick={() => handleView(item)}
                          title="Click to view full question and answer"
                          className="block w-full cursor-pointer text-left text-gray-800 hover:text-green-700 dark:text-slate-100 dark:hover:text-emerald-400"
                        >
                          <span className="line-clamp-2 break-words">
                            {item.question || "-"}
                          </span>
                          <span className="mt-1 block text-xs text-green-700 dark:text-emerald-400">
                            View details
                          </span>
                        </button>
                      </td>
                    )}

                    {visibleColumns.answer && (
                      <td className="max-w-md px-6 py-4">
                        {item.answerType === "VIDEO" && item.answerVideo ? (
                          <div className="max-w-xs space-y-2">
                            <video
                              src={item.answerVideo}
                              controls
                              preload="metadata"
                              playsInline
                              className="w-full rounded-lg bg-black"
                              style={{ maxHeight: "180px" }}
                            >
                              Your browser does not support video playback.
                            </video>

                            <button
                              type="button"
                              onClick={() => handleView(item)}
                              className="block text-xs text-green-700 hover:underline dark:text-emerald-400"
                            >
                              View FAQ details
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleView(item)}
                            title="Click to view full answer"
                            className="block w-full cursor-pointer text-left text-gray-800 hover:text-green-700 dark:text-slate-100 dark:hover:text-emerald-400"
                          >
                            <span className="line-clamp-2 break-words">
                              {item.answer || "-"}
                            </span>
                            <span className="mt-1 block text-xs text-green-700 dark:text-emerald-400">
                              View details
                            </span>
                          </button>
                        )}
                      </td>
                    )}

                    {visibleColumns.createdAt && (
                      <td className="whitespace-nowrap px-6 py-4">
                        {formatDate(item.createdAt)}
                      </td>
                    )}

                    {visibleColumns.updatedAt && (
                      <td className="whitespace-nowrap px-6 py-4">
                        {formatDate(item.updatedAt)}
                      </td>
                    )}

                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleEdit(item)}
                          className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-100 dark:hover:bg-blue-900/30"
                          title="Edit"
                        >
                          <Edit3 size={16} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="rounded-lg p-2 text-red-600 transition hover:bg-red-100 dark:hover:bg-red-900/30"
                          title="Delete"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        <TablePagination
          page={page}
          totalPages={totalPages}
          totalCount={totalCount}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(value) => {
            setLimit(value);
            setPage(1);
          }}
        />
      </div>

      {/* CREATE / UPDATE MODAL */}
      <FaqQuestionAnswerModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedQuestion}
        onSuccess={() => {
          handleClose();
          fetchQuestions();
        }}
      />

      <FaqQuestionAnswerViewModal
        open={showDetailsModal}
        onClose={() => setShowDetailsModal(false)}
        data={selectedQuestion}
        onEdit={handleEdit}
      />
    </div>
  );
}
