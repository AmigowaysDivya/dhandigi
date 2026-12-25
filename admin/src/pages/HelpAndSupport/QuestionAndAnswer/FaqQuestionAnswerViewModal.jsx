import { useEffect } from "react";
import { X, Edit3, Video } from "lucide-react";

const FaqQuestionAnswerViewModal = ({ open, onClose, data, onEdit }) => {
  useEffect(() => {
    if (!open) return;

    const handleEscape = (event) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [open, onClose]);

  if (!open || !data) return null;

  const answerType = data.answerType || "TEXT";
  const videoUrl = data.answerVideo;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 dark:border-gray-700">
          <div>
            <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
              FAQ Details
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              View the complete question and answer.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800 dark:hover:bg-gray-800 dark:hover:text-white"
            title="Close"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="space-y-6 overflow-y-auto px-6 py-5">
          {/* Category */}
          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-700 dark:text-gray-300">
              Category
            </label>

            <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200">
              {data.category?.name || data.categoryName || "-"}
            </div>
          </div>

          {/* Question */}
          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-700 dark:text-gray-300">
              Question
            </label>

            <div className="whitespace-pre-wrap break-words rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm leading-7 text-gray-800 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200">
              {data.question || "-"}
            </div>
          </div>

          {/* Answer Type */}
          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-700 dark:text-gray-300">
              Answer Type
            </label>

            <div className="inline-flex items-center gap-2 rounded-full bg-green-50 px-3 py-1.5 text-sm font-medium text-green-800 dark:bg-emerald-900/30 dark:text-emerald-400">
              {answerType === "VIDEO" && <Video size={16} />}
              {answerType === "VIDEO" ? "Video Answer" : "Text Answer"}
            </div>
          </div>

          {/* Answer Content */}
          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-700 dark:text-gray-300">
              Answer
            </label>

            {answerType === "VIDEO" ? (
              videoUrl ? (
                <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800">
                  <video
                    key={videoUrl}
                    src={videoUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="max-h-[400px] w-full rounded-lg bg-black"
                  >
                    Your browser does not support video playback.
                  </video>

                  <p className="mt-2 break-all text-xs text-gray-500 dark:text-gray-400">
                    {videoUrl}
                  </p>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
                  <Video size={28} className="mx-auto mb-2" />
                  No video available.
                </div>
              )
            ) : (
              <div className="whitespace-pre-wrap break-words rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm leading-7 text-gray-800 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200">
                {data.answer || "-"}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 border-t border-gray-200 px-6 py-4 dark:border-gray-700">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            Close
          </button>

          <button
            type="button"
            onClick={() => onEdit(data)}
            className="flex items-center gap-2 rounded-lg bg-green-800 px-5 py-2 text-sm font-medium text-white hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            <Edit3 size={16} />
            Edit FAQ
          </button>
        </div>
      </div>
    </div>
  );
};

export default FaqQuestionAnswerViewModal;
