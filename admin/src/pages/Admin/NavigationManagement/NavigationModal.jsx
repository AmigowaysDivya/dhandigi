import { useState } from "react";
import { X } from "lucide-react";

function slugify(text) {
  return String(text || "").trim().toLowerCase().replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");
}

export default function NavigationModal({ form, setForm, onClose, onSubmit, saving }) {
  const [slugTouched, setSlugTouched] = useState(Boolean(form.id));

  const handleNameChange = (event) => {
    const name = event.target.value;
    setForm((previous) => ({ ...previous, name, slug: slugTouched ? previous.slug : slugify(name) }));
  };

  const handleSlugChange = (event) => {
    setSlugTouched(true);
    setForm((previous) => ({ ...previous, slug: event.target.value }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm" onClick={onClose}>
      <div className="relative w-full max-w-lg rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-5 dark:border-gray-700">
          <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">{form.id ? "Edit Navigation Item" : "Add Navigation Item"}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200" title="Close"><X className="h-5 w-5" /></button>
        </div>

        <form onSubmit={onSubmit} className="space-y-5 p-6">
          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-700 dark:text-gray-200">Name <span className="text-red-500">*</span></label>
            <input type="text" value={form.name} onChange={handleNameChange} placeholder="e.g. Home Page" required className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-700/10 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:placeholder:text-gray-500" />
          </div>
          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-700 dark:text-gray-200">Slug</label>
            <input type="text" value={form.slug} onChange={handleSlugChange} placeholder="auto-generated from name" className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-700/10 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:placeholder:text-gray-500" />
          </div>
          <div className="flex justify-end gap-3 border-t border-gray-200 pt-5 dark:border-gray-700">
            <button type="button" onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-green-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-50">{saving ? "Saving..." : "Save Navigation"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
