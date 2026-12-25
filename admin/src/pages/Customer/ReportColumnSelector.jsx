
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import {
  GripVertical,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";

import { postReportApi } from "./SaveReportShared";

// --------------------------------------------------
// DEFAULT COLUMN PREFERENCES
// --------------------------------------------------

const defaultPrefs = (columns) =>
  columns.map((c) => ({
    id: c.id,
    visible: true,
  }));

// --------------------------------------------------
// MERGE SAVED PREFERENCES
// --------------------------------------------------

const resolvePrefs = (columns, saved) => {
  const known = new Map(columns.map((c) => [c.id, c]));
  const seen = new Set();
  const out = [];

  (Array.isArray(saved) ? saved : []).forEach((p) => {
    const col = known.get(p?.id);

    if (!col || seen.has(p.id)) return;

    seen.add(p.id);

    out.push({
      id: p.id,
      visible: p.visible !== false,
    });
  });

  columns.forEach((c) => {
    if (!seen.has(c.id)) {
      out.push({
        id: c.id,
        visible: true,
      });
    }
  });

  return out;
};

// --------------------------------------------------
// COLUMN PREFERENCES HOOK
// --------------------------------------------------

export function useColumnPrefs(reportKey, columns, navigate) {
  const [prefs, setPrefs] = useState(() =>
    defaultPrefs(columns)
  );

  const [saving, setSaving] = useState("");
  const [canSaveAll, setCanSaveAll] = useState(true);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const res = await postReportApi(
          "report-columns/get",
          { reportKey },
          navigate
        );

        if (!alive || !res?.success) return;

        setPrefs(resolvePrefs(columns, res.columns));
        setCanSaveAll(res.canSaveAll !== false);
      } catch (err) {
        console.error("Column preferences load failed:", err);
      }
    })();

    return () => {
      alive = false;
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportKey]);

  // SAVE COLUMNS
  const saveColumns = async (next, applyToAll = false) => {
    setSaving(applyToAll ? "all" : "me");

    try {
      const res = await postReportApi(
        "report-columns/save",
        {
          reportKey,
          columns: next,
          applyToAll,
        },
        navigate
      );

      if (!res) return false;

      setPrefs(resolvePrefs(columns, res.columns || next));

      toast.success(
        applyToAll
          ? "Columns saved for all users"
          : "Column settings saved"
      );

      return true;
    } catch (err) {
      toast.error(err.message || "Unable to save columns");
      return false;
    } finally {
      setSaving("");
    }
  };

  // RESET COLUMNS
  const resetColumns = async () => {
    setSaving("reset");

    try {
      const res = await postReportApi(
        "report-columns/reset",
        { reportKey },
        navigate
      );

      if (!res) return false;

      setPrefs(resolvePrefs(columns, res.columns));

      toast.success("Columns reset");

      return true;
    } catch (err) {
      toast.error(err.message || "Unable to reset columns");
      return false;
    } finally {
      setSaving("");
    }
  };

  // VISIBLE COLUMNS
  const visibleColumns = useMemo(() => {
    const byId = new Map(columns.map((c) => [c.id, c]));

    return prefs
      .filter((p) => p.visible && byId.has(p.id))
      .map((p) => byId.get(p.id));
  }, [prefs, columns]);

  return {
    prefs,
    visibleColumns,
    saveColumns,
    resetColumns,
    saving,
    canSaveAll,
  };
}

// --------------------------------------------------
// EXPORT BUILDER
// --------------------------------------------------

export function buildExport(visibleColumns, list) {
  const parts = visibleColumns.flatMap((c) => c.export || []);

  return {
    head: parts.map((p) => p.label),
    colWidths: parts.map((p) => p.width || 16),

    moneyCols: parts.reduce(
      (acc, p, i) => (p.money ? [...acc, i] : acc),
      []
    ),

    rows: list.map((row, index) =>
      parts.map((p) => p.value(row, index))
    ),
  };
}

// --------------------------------------------------
// COLUMN SELECTOR MODAL
// --------------------------------------------------

export function ColumnSelector({
  title = "Report",
  columns,
  prefs,
  onSave,
  onReset,
  saving = "",
  canSaveAll = true,
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(prefs);
  const [query, setQuery] = useState("");

  // false = Drag & Drop enabled
  // true  = Drag & Drop disabled
  const [dragDisabled, setDragDisabled] = useState(false);

  const [dragId, setDragId] = useState(null);

  const byId = useMemo(
    () => new Map(columns.map((c) => [c.id, c])),
    [columns]
  );

  const busy = Boolean(saving);

  // OPEN MODAL
  const openModal = () => {
    setDraft(prefs);
    setQuery("");
    setDragDisabled(false);
    setDragId(null);
    setOpen(true);
  };

  // CLOSE MODAL
  const closeModal = () => {
    if (busy) return;
    setOpen(false);
  };

  // ESCAPE KEY
  useEffect(() => {
    if (!open) return;

    const onKey = (e) => {
      if (e.key === "Escape" && !busy) {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [open, busy]);

  // ALL COLUMNS CAN BE HIDDEN
  const isLocked = () => false;

  const total = draft.length;

  const selected = draft.filter((p) => p.visible).length;

  const q = query.trim().toLowerCase();

  const rows = draft
    .map((p, i) => ({
      ...p,
      pos: i + 1,
      col: byId.get(p.id),
    }))
    .filter(
      (r) =>
        r.col &&
        (!q || r.col.label.toLowerCase().includes(q))
    );

  // DRAG IS ALLOWED ONLY WHEN:
  // 1. Disable Drag/Drop is OFF
  // 2. Search is empty
  // 3. No save operation is running

  const canDrag = !dragDisabled && !q && !busy;

  // TOGGLE COLUMN VISIBILITY
  const toggle = (id) => {
    if (isLocked(id)) return;

    setDraft((d) =>
      d.map((p) =>
        p.id === id
          ? { ...p, visible: !p.visible }
          : p
      )
    );
  };

  // SELECT / UNSELECT ALL SHOWN COLUMNS
  const toggleShown = () => {
    const shownIds = new Set(rows.map((r) => r.id));

    const allShownOn = rows.every((r) => r.visible);

    setDraft((d) =>
      d.map((p) =>
        shownIds.has(p.id)
          ? {
              ...p,
              visible: allShownOn
                ? isLocked(p.id)
                : true,
            }
          : p
      )
    );
  };

  // DRAG AND DROP REORDER
  const handleDragOver = (e, targetId) => {
    e.preventDefault();

    if (!canDrag || !dragId || dragId === targetId) {
      return;
    }

    setDraft((d) => {
      const from = d.findIndex((p) => p.id === dragId);
      const to = d.findIndex((p) => p.id === targetId);

      if (from < 0 || to < 0) return d;

      const next = [...d];

      const [moved] = next.splice(from, 1);

      next.splice(to, 0, moved);

      return next;
    });
  };

  // SAVE
  const submit = async (applyToAll) => {
    if (!selected) {
      toast.error("Select at least one column");
      return;
    }

    const ok = await onSave(draft, applyToAll);

    if (ok) {
      setOpen(false);
    }
  };

  // RESET
  const handleReset = async () => {
    const ok = await onReset();

    if (ok) {
      setOpen(false);
    }
  };

  return (
    <>
      {/* OPEN BUTTON */}

      <button
        type="button"
        onClick={openModal}
        className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
      >
        <SlidersHorizontal size={15} />
        Columns
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                closeModal();
              }
            }}
          >
            <div className="flex max-h-[90vh] w-full max-w-md flex-col rounded-2xl bg-white shadow-2xl dark:bg-[#1c1f2b]">

              {/* HEADER */}

              <div className="flex items-start justify-between gap-4 px-6 pb-3 pt-6">
                <h3 className="text-xl font-bold leading-snug text-slate-800 dark:text-slate-100">
                  Customize {title} Columns
                </h3>

                <div className="flex shrink-0 items-start gap-3">
                  <p className="pt-1 text-right text-sm leading-tight text-slate-400">
                    {selected} of {total}
                    <br />
                    Selected
                  </p>

                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700"
                    aria-label="Close"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              {/* SEARCH + SELECT ALL */}

              <div className="flex items-center gap-3 px-6 pb-3">
                <div className="relative flex-1">
                  <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search"
                    className="h-10 w-full rounded-xl border-0 bg-slate-100 pl-9 pr-3 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-green-400/40 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <button
                  type="button"
                  onClick={toggleShown}
                  title="Select / unselect all shown columns"
                  className="flex h-10 w-12 items-center justify-center rounded-xl bg-green-600 text-white transition hover:bg-green-700"
                >
                  <Plus size={20} />
                </button>
              </div>

              {/* DISABLE DRAG / DROP SWITCH */}

              <div className="flex items-center gap-3 px-6 pb-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={dragDisabled}
                  onClick={() => {
                    setDragDisabled((v) => !v);
                    setDragId(null);
                  }}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                    dragDisabled
                      ? "bg-green-600"
                      : "bg-slate-300 dark:bg-slate-600"
                  }`}
                >
                  <span
                    className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      dragDisabled ? "translate-x-5" : ""
                    }`}
                  />
                </button>

                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Disable Drag/Drop
                </span>
              </div>

              {/* COLUMN LIST */}

              <ul className="min-h-[120px] flex-1 overflow-y-auto px-3 py-1">
                {rows.length === 0 ? (
                  <li className="py-8 text-center text-sm text-slate-400">
                    No columns found
                  </li>
                ) : (
                  rows.map((r) => (
                    <li
                      key={r.id}
                      draggable={canDrag}
                      onDragStart={(e) => {
                        if (!canDrag) {
                          e.preventDefault();
                          return;
                        }

                        setDragId(r.id);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onDragOver={(e) => {
                        if (canDrag) {
                          handleDragOver(e, r.id);
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                      }}
                      onDragEnd={() => setDragId(null)}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 transition ${
                        dragId === r.id
                          ? "bg-green-50 opacity-70 dark:bg-green-950/30"
                          : "hover:bg-slate-50 dark:hover:bg-[#252836]"
                      }`}
                    >

                      {/* DRAG ICON
                          HIDDEN WHEN DISABLE DRAG/DROP IS ON */}

                      {!dragDisabled && (
                        <GripVertical
                          size={18}
                          className={`shrink-0 ${
                            canDrag
                              ? "cursor-grab text-slate-300 active:cursor-grabbing"
                              : "cursor-not-allowed text-slate-200 dark:text-slate-700"
                          }`}
                        />
                      )}

                      {/* SERIAL NUMBER - ALWAYS VISIBLE */}

                      <span className="w-5 shrink-0 text-center text-xs text-slate-400">
                        {r.pos}
                      </span>

                      {/* COLUMN CHECKBOX */}

                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm text-slate-700 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={r.visible}
                          disabled={isLocked(r.id)}
                          onChange={() => toggle(r.id)}
                          className="h-4 w-4 shrink-0 rounded accent-green-600"
                        />

                        <span className="truncate">
                          {r.col.label}
                        </span>
                      </label>
                    </li>
                  ))
                )}
              </ul>

              {/* FOOTER */}

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 dark:border-slate-700">

                <div className="flex items-center gap-5 text-sm font-semibold">

                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={busy}
                    className="text-slate-500 transition hover:text-slate-700 disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  {/* SAVE ALL USERS */}

                  {/* {canSaveAll && (
                    <button
                      type="button"
                      onClick={() => submit(true)}
                      disabled={busy}
                      className="flex items-center gap-1.5 text-green-600 transition hover:text-green-800 disabled:opacity-50"
                    >
                      {saving === "all" && (
                        <Loader2
                          size={14}
                          className="animate-spin"
                        />
                      )}

                      Save All Users
                    </button>
                  )} */}

                  {/* SAVE CURRENT USER */}

                  <button
                    type="button"
                    onClick={() => submit(false)}
                    disabled={busy}
                    className="flex items-center gap-1.5 text-green-600 transition hover:text-green-800 disabled:opacity-50"
                  >
                    {saving === "me" && (
                      <Loader2
                        size={14}
                        className="animate-spin"
                      />
                    )}

                    Save
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
