import { useState } from "react";
import { X, Copy } from "lucide-react";
import { toast } from "sonner";

function slugify(text) {
    return String(text || "")
        .trim()
        .toLowerCase()
        .replace(/[^\w\s-]/g, "")
        .replace(/[\s_-]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

export default function DeepLinkModal({
    form,
    setForm,
    onClose,
    onSubmit,
    saving,
}) {
    const [slugTouched, setSlugTouched] = useState(Boolean(form.id));
    const generatedUrl = `${window.location.origin}/deeplink/${form.slug}`;

    const handleTitleChange = (event) => {
        const title = event.target.value;

        setForm((previous) => ({
            ...previous,
            title,
            slug: slugTouched ? previous.slug : slugify(title),
        }));
    };

    const handleSlugChange = (event) => {
        setSlugTouched(true);

        setForm((previous) => ({
            ...previous,
            slug: event.target.value,
        }));
    };

    const handleDescriptionChange = (event) => {
        setForm((previous) => ({
            ...previous,
            description: event.target.value,
        }));
    };

    const handleStatusChange = (event) => {
        setForm((previous) => ({
            ...previous,
            status: Number(event.target.value),
        }));
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm"
            onClick={onClose}
        >
            <div
                className="relative w-full max-w-lg rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900"
                onClick={(event) => event.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between border-b border-gray-200 px-6 py-5 dark:border-gray-700">
                    <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                        {form.id ? "Edit Deep Link" : "Add Deep Link"}
                    </h2>

                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                        title="Close"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={onSubmit} className="space-y-5 p-6">

                    {/* Title */}
                    <div>
                        <label className="mb-2 block text-sm font-semibold text-gray-700 dark:text-gray-200">
                            Title <span className="text-red-500">*</span>
                        </label>

                        <input
                            type="text"
                            value={form.title}
                            onChange={handleTitleChange}
                            placeholder="e.g. Buy Gold"
                            maxLength={100}
                            required
                            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-700/10 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:placeholder:text-gray-500"
                        />
                    </div>

                    {/* Slug */}
                    <div>
                        <label className="mb-2 block text-sm font-semibold text-gray-700 dark:text-gray-200">
                            Slug <span className="text-red-500">*</span>
                        </label>

                        <div className="flex w-full overflow-hidden rounded-lg border border-gray-300 dark:border-gray-600">
                            <span className="flex items-center bg-gray-100 px-3 text-sm text-gray-500 dark:bg-gray-700 dark:text-gray-300">
                                /deeplink/
                            </span>

                            <input
                                type="text"
                                value={form.slug}
                                onChange={handleSlugChange}
                                placeholder="buy-gold"
                                maxLength={100}
                                required
                                className="min-w-0 flex-1 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none focus:ring-2 focus:ring-green-700/10 dark:bg-gray-800 dark:text-gray-100"
                            />
                        </div>

                        <div className="mt-2 rounded-lg bg-gray-50 p-3 dark:bg-gray-800">
                            <label className="mb-1 block text-xs font-semibold text-gray-500 dark:text-gray-400">
                                Generated URL
                            </label>

                            <div className="flex items-center gap-2">
                                <input
                                    type="text"
                                    readOnly
                                    value={generatedUrl}
                                    className="min-w-0 flex-1 bg-transparent text-sm text-green-700 outline-none dark:text-green-400"
                                />

                                <button
                                    type="button"
                                    onClick={async () => {
                                        try {
                                            await navigator.clipboard.writeText(generatedUrl);
                                            toast.success("URL copied successfully");
                                        } catch (error) {
                                            toast.error("Failed to copy URL");
                                        }
                                    }}
                                    title="Copy URL"
                                    className="rounded-md bg-green-800 p-2 text-white transition hover:bg-green-900"
                                >
                                    <Copy className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Description */}
                    <div>
                        <label className="mb-2 block text-sm font-semibold text-gray-700 dark:text-gray-200">
                            Description <span className="text-red-500">*</span>
                        </label>

                        <textarea
                            value={form.description}
                            onChange={handleDescriptionChange}
                            placeholder="e.g. Buy gold online with Sona Sanchay."
                            rows={4}
                            required
                            className="w-full resize-none rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-700/10 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:placeholder:text-gray-500"
                        />
                    </div>

                    {/* Footer Content */}
                    <div>
                        <label className="mb-2 block text-sm font-semibold text-gray-700 dark:text-gray-200">
                            Footer Content
                        </label>

                        <textarea
                            value={form.footerContent || ""}
                            onChange={(event) =>
                                setForm((previous) => ({
                                    ...previous,
                                    footerContent: event.target.value,
                                }))
                            }
                            placeholder="If you don't have the app installed, download it to continue."
                            rows={3}
                            className="w-full resize-none rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-700/10 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
                        />
                    </div>
                    {/* Status */}
                    <div>
                        <label className="mb-2 block text-sm font-semibold text-gray-700 dark:text-gray-200">
                            Status
                        </label>

                        <select
                            value={form.status}
                            onChange={handleStatusChange}
                            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-700/10 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
                        >
                            <option value={1}>Active</option>
                            <option value={0}>Inactive</option>
                        </select>
                    </div>

                    {/* Footer */}
                    <div className="flex justify-end gap-3 border-t border-gray-200 pt-5 dark:border-gray-700">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800"
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            disabled={saving}
                            className="rounded-lg bg-green-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {saving
                                ? "Saving..."
                                : form.id
                                    ? "Update Deep Link"
                                    : "Save Deep Link"}
                        </button>
                    </div>

                </form>
            </div>
        </div>
    );
}
