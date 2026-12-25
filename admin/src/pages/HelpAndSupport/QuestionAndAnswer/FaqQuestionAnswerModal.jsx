import { useEffect, useState } from "react";
import { X, Upload, Video, Trash2, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

const FaqQuestionAnswerModal = ({ open, onClose, isEdit, data, onSuccess }) => {
  const [categories, setCategories] = useState([]);
  const [categoryId, setCategoryId] = useState("");
  const [question, setQuestion] = useState("");
  const [answerType, setAnswerType] = useState("TEXT");
  const [answer, setAnswer] = useState("");
  const [answerVideo, setAnswerVideo] = useState(null);
  const [existingVideo, setExistingVideo] = useState("");
  const [removeExistingVideo, setRemoveExistingVideo] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;

    setCategoryId(data?.categoryId ? String(data.categoryId) : "");
    setQuestion(data?.question || "");
    setAnswer(data?.answer || "");
    setAnswerType(data?.answerType || "TEXT");
    setAnswerVideo(null);
    setExistingVideo(data?.answerVideo || "");
    setRemoveExistingVideo(false);

    const fetchCategories = async () => {
      try {
        const response = await fetch(GetbaseUrl_Url("faq-category/list"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
          body: JSON.stringify({
            page: 1,
            limit: 100,
            sortField: "name",
            sortOrder: "asc",
          }),
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          toast.error(result.message || "Failed to load categories");
          return;
        }

        setCategories(result.data || []);
      } catch (error) {
        console.error("Fetch FAQ categories:", error);
        toast.error("Failed to load FAQ categories");
      }
    };

    fetchCategories();
  }, [open, data]);

  useEffect(() => {
    return () => {
      if (answerVideo?.previewUrl) {
        URL.revokeObjectURL(answerVideo.previewUrl);
      }
    };
  }, [answerVideo]);

  if (!open) return null;

  const handleVideoChange = (event) => {
    const file = event.target.files?.[0];

    // Allow selecting the same file again later.
    event.target.value = "";

    if (!file) return;

    const allowedTypes = [
      "video/mp4",
      "video/webm",
      "video/ogg",
      "video/quicktime",
    ];

    if (!allowedTypes.includes(file.type)) {
      toast.error("Please select an MP4, WebM, OGG, or MOV video");
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      toast.error("Video size must not exceed 100 MB");
      return;
    }

    setAnswerVideo({
      file,
      previewUrl: URL.createObjectURL(file),
    });
    setRemoveExistingVideo(false);
  };

  const handleAnswerTypeChange = (type) => {
    setAnswerType(type);

    if (type === "TEXT") {
      setAnswerVideo(null);
      setRemoveExistingVideo(false);
    } else {
      setAnswer("");
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!categoryId) {
      toast.error("Please select a category");
      return;
    }

    if (!question.trim()) {
      toast.error("Question is required");
      return;
    }

    if (answerType === "TEXT" && !answer.trim()) {
      toast.error("Answer text is required");
      return;
    }

    if (
      answerType === "VIDEO" &&
      !answerVideo &&
      (!existingVideo || removeExistingVideo)
    ) {
      toast.error("Please upload an answer video");
      return;
    }

    setLoading(true);

    try {
      const formData = new FormData();

      if (isEdit && data?.id) {
        formData.append("id", String(data.id));
      }

      formData.append("categoryId", categoryId);
      formData.append("question", question.trim());
      formData.append("answerType", answerType);
      formData.append("answer", answerType === "TEXT" ? answer.trim() : "");

      if (answerVideo?.file) {
        formData.append("answerVideo", answerVideo.file);
      }

      const response = await fetch(GetbaseUrl_Url("faq-question-answer/save"), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: formData,
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        toast.error(result.message || "Failed to save FAQ");
        return;
      }

      toast.success(
        isEdit ? "FAQ updated successfully" : "FAQ created successfully",
      );

      onSuccess?.();
    } catch (error) {
      console.error("Save FAQ:", error);
      toast.error("Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 dark:border-gray-700 dark:bg-gray-800 dark:text-white";

  const currentVideo =
    answerVideo?.previewUrl || (!removeExistingVideo ? existingVideo : "");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl dark:bg-gray-900">
        <div className="flex items-center justify-between border-b px-6 py-4 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
            {isEdit ? "Edit FAQ" : "Add FAQ"}
          </h2>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-5 px-6 py-5">
            {/* Category */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Category <span className="text-red-500">*</span>
              </label>

              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                required
                className={inputClass}
              >
                <option value="">Select category</option>

                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Question */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Question <span className="text-red-500">*</span>
              </label>

              <textarea
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                rows={3}
                maxLength={10000}
                required
                placeholder="Enter FAQ question"
                className={inputClass}
              />
            </div>

            {/* Answer Type */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Answer Type <span className="text-red-500">*</span>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleAnswerTypeChange("TEXT")}
                  disabled={loading}
                  className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium transition ${
                    answerType === "TEXT"
                      ? "border-green-700 bg-green-50 text-green-800 dark:bg-green-900/30 dark:text-green-300"
                      : "border-gray-300 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                  }`}
                >
                  <span className="font-bold">T</span>
                  Text Answer
                </button>

                <button
                  type="button"
                  onClick={() => handleAnswerTypeChange("VIDEO")}
                  disabled={loading}
                  className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium transition ${
                    answerType === "VIDEO"
                      ? "border-green-700 bg-green-50 text-green-800 dark:bg-green-900/30 dark:text-green-300"
                      : "border-gray-300 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                  }`}
                >
                  <Video size={18} />
                  Video Answer
                </button>
              </div>
            </div>

            {/* Text Answer */}
            {answerType === "TEXT" && (
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Answer <span className="text-red-500">*</span>
                </label>

                <textarea
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  rows={6}
                  maxLength={50000}
                  required
                  placeholder="Enter FAQ answer"
                  className={inputClass}
                />
              </div>
            )}

            {/* Video Answer */}
            {answerType === "VIDEO" && (
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Answer Video <span className="text-red-500">*</span>
                </label>

                {currentVideo ? (
                  <div className="space-y-3">
                    <video
                      key={currentVideo}
                      src={currentVideo}
                      controls
                      playsInline
                      className="max-h-72 w-full rounded-lg bg-black"
                    >
                      Your browser does not support video playback.
                    </video>

                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-green-700 px-4 py-2 text-sm font-medium text-green-700 hover:bg-green-50 dark:hover:bg-green-900/20">
                        <Upload size={16} />
                        Replace Video
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/ogg,video/quicktime"
                          onChange={handleVideoChange}
                          disabled={loading}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => {
                          setAnswerVideo(null);
                          setExistingVideo("");
                          setRemoveExistingVideo(true);
                        }}
                        disabled={loading}
                        className="inline-flex items-center gap-2 rounded-lg border border-red-300 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                      >
                        <Trash2 size={16} />
                        Remove Video
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 px-6 py-8 text-center transition hover:border-green-600 hover:bg-green-50/50 dark:border-gray-700 dark:hover:bg-green-900/10">
                    <div className="mb-3 rounded-full bg-green-100 p-3 text-green-700 dark:bg-green-900/40 dark:text-green-300">
                      <PlayCircle size={28} />
                    </div>

                    <span className="text-sm font-medium text-gray-800 dark:text-white">
                      {answerVideo
                        ? answerVideo.file.name
                        : "Click to upload answer video"}
                    </span>

                    <span className="mt-1 text-xs text-gray-500">
                      MP4, WebM, OGG or MOV · Maximum 100 MB
                    </span>

                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/ogg,video/quicktime"
                      onChange={handleVideoChange}
                      disabled={loading}
                      className="hidden"
                    />
                  </label>
                )}

                {answerVideo && !currentVideo && (
                  <div className="mt-3 flex items-center justify-between rounded-lg bg-gray-50 p-3 dark:bg-gray-800">
                    <span className="truncate text-sm text-gray-700 dark:text-gray-200">
                      {answerVideo.file.name}
                    </span>

                    <button
                      type="button"
                      onClick={() => setAnswerVideo(null)}
                      disabled={loading}
                      className="ml-3 text-red-500 hover:text-red-700"
                      aria-label="Remove selected video"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                )}

                {answerVideo && currentVideo && (
                  <p className="mt-2 truncate text-xs text-gray-500">
                    Selected replacement: {answerVideo.file.name}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-3 border-t px-6 py-4 dark:border-gray-700">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-green-700 px-5 py-2 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-50"
            >
              {loading ? "Saving..." : isEdit ? "Update FAQ" : "Save FAQ"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default FaqQuestionAnswerModal;
