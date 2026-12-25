import React, {
  useEffect,
  useRef,
  useState,
  useMemo,
  forwardRef,
  useImperativeHandle,
} from "react";
import { GetbaseUrl_Url } from "../../api/Urls";
import {
  confirmToggle,
  confirmUnsavedChanges,
} from "@/components/ui/ConfirmToggle";
import { toast } from "sonner";
import { Pencil, Plus, PlusCircle, PlusIcon, Trash2 } from "lucide-react";

const API_BASE = `${GetbaseUrl_Url("")}`;
const UNASSIGNED_ID = "__unassigned__";

const SidebarMenuManager = forwardRef(function SidebarMenuManager(
  { menuType = "sidebar" },
  ref
) {
  const [columns, setColumns] = useState([]);
  const [originalColumns, setOriginalColumns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState("");
  const [editingItem, setEditingItem] = useState(null);
  const [addingSection, setAddingSection] = useState(false);
  const [newSectionName, setNewSectionName] = useState("");
  const [renamingSectionId, setRenamingSectionId] = useState(null);
  const [renameValue, setRenameValue] = useState("");

  // Item drag: { id, columnId }
  const dragItem = useRef(null);
  // Section drag: source column index
  const dragSection = useRef(null);
  // "item" | "section"
  const dragType = useRef(null);

  const [dragOverItem, setDragOverItem] = useState(null);
  // { columnId, index }
  const [dragOverSection, setDragOverSection] = useState(null);

  const base = `${API_BASE}web-${menuType}-menu`;

  useEffect(() => {
    fetchItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuType]);

  function toColumns(sections, unassigned) {
    return [
      {
        id: UNASSIGNED_ID,
        name: null,
        items: unassigned || [],
      },
      ...(sections || []).map((section) => ({
        id: section.id,
        name: section.name,
        items: section.items || [],
      })),
    ];
  }

  const isDirty = useMemo(
    () => JSON.stringify(columns) !== JSON.stringify(originalColumns),
    [columns, originalColumns]
  );

  const isEmpty = useMemo(
    () =>
      columns.length <= 1 &&
      columns.every((column) => column.items.length === 0),
    [columns]
  );

  useEffect(() => {
    function handleBeforeUnload(e) {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = "";
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  useImperativeHandle(ref, () => ({
    isDirty,
    confirmLeave: async () => {
      if (!isDirty) return true;
      const choice = await confirmUnsavedChanges();
      if (choice === "save") return persistChanges();
      if (choice === "discard") {
        discardChanges();
        return true;
      }
      return false;
    },
  }));

  async function post(path, body) {
    const token = localStorage.getItem("token");
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body || {}),
    });

    let json;
    try {
      json = await res.json();
    } catch {
      throw new Error(`Request failed with status ${res.status}`);
    }

    if (!res.ok) {
      throw new Error(json?.message || `Request failed with status ${res.status}`);
    }

    return json;
  }

  async function fetchItems() {
    setLoading(true);
    setError("");

    try {
      const json = await post("/list");
      if (!json.success) throw new Error(json.message || "Failed to load");

      const next = toColumns(json.data?.sections, json.data?.unassigned);
      setColumns(next);
      setOriginalColumns(next);
    } catch (err) {
      const msg = err.message || "Failed to load menu";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  async function loadDefaults() {
  setSeeding(true);
  setError("");

  try {
    const json = await post("/seed-defaults");

    if (!json.success) {
      throw new Error(
        json.message || "Failed to load defaults"
      );
    }

    const sections = Array.isArray(json.data)
      ? json.data
      : [];

    const nextColumns = [
      {
        id: UNASSIGNED_ID,
        name: null,
        items: [],
      },

      ...sections.map((section) => ({
        id: section.id,
        name: section.name,
        items: Array.isArray(section.items)
          ? section.items
          : [],
      })),
    ];

    setColumns(nextColumns);
    setOriginalColumns(nextColumns);

    toast.success(
      "Default sidebar menu loaded"
    );
  } catch (err) {
    const msg =
      err.message ||
      "Failed to load default menu";

    setError(msg);
    toast.error(msg);
  } finally {
    setSeeding(false);
  }
}

  async function createSection() {
    const name = newSectionName.trim();
    if (!name) return;

    try {
      const json = await post("/section/create", { name });
      if (!json.success) throw new Error(json.message || "Failed to create section");

      const newSection = {
        id: json.data.id,
        name: json.data.name,
        items: [],
      };

      setColumns((prev) => [...prev, newSection]);
      setOriginalColumns((prev) => [...prev, newSection]);
      setNewSectionName("");
      setAddingSection(false);
      toast.success("Section created");
    } catch (err) {
      toast.error(err.message || "Failed to create section");
    }
  }

  async function renameSection(id) {
    const name = renameValue.trim();
    if (!name) return;

    try {
      const json = await post("/section/rename", { id, name });
      if (!json.success) throw new Error(json.message || "Failed to rename section");

      const apply = (cols) =>
        cols.map((column) => (column.id === id ? { ...column, name } : column));

      setColumns(apply);
      setOriginalColumns(apply);
      setRenamingSectionId(null);
      setRenameValue("");
      toast.success("Section renamed");
    } catch (err) {
      toast.error(err.message || "Failed to rename section");
    }
  }

  async function deleteSection(id) {
    try {
      const json = await post("/section/delete", { id });
      if (!json.success) throw new Error(json.message || "Failed to delete section");

      const moveOut = (cols) => {
        const target = cols.find((column) => column.id === id);
        const rest = cols.filter((column) => column.id !== id);

        return rest.map((column) =>
          column.id === UNASSIGNED_ID
            ? {
                ...column,
                items: [...column.items, ...(target?.items || [])],
              }
            : column
        );
      };

      setColumns(moveOut);
      setOriginalColumns(moveOut);
      if (renamingSectionId === id) {
        setRenamingSectionId(null);
        setRenameValue("");
      }
      toast.success("Section deleted");
    } catch (err) {
      toast.error(err.message || "Failed to delete section");
    }
  }

  async function persistChanges() {
    if (!isDirty) return true;

    setSaving(true);
    setError("");

    try {
      const items = columns.flatMap((column) =>
        column.items.map((item, index) => ({
          id: item.id,
          sectionId: column.id === UNASSIGNED_ID ? null : column.id,
          sortOrder: index,
        }))
      );

      const sections = columns
        .filter((column) => column.id !== UNASSIGNED_ID)
        .map((column) => ({ id: column.id }));

      const flatOriginal = originalColumns.flatMap((column) => column.items);
      const flatCurrent = columns.flatMap((column) => column.items);

      const fieldChanges = flatCurrent.filter((item) => {
        const original = flatOriginal.find((entry) => entry.id === item.id);
        return (
          original &&
          (original.label !== item.label ||
            original.iconName !== item.iconName ||
            original.navigation !== item.navigation)
        );
      });

      const statusChanges = flatCurrent.filter((item) => {
        const original = flatOriginal.find((entry) => entry.id === item.id);
        return original && original.status !== item.status;
      });

      const calls = [
        post("/reorder", { items }),
        post("/section/reorder", { sections }),
        ...statusChanges.map((item) => post("/toggle", { id: item.id })),
        ...fieldChanges.map((item) =>
          post("/update", {
            id: item.id,
            label: item.label,
            iconName: item.iconName,
            navigation: item.navigation,
          })
        ),
      ];

      const results = await Promise.all(calls);
      const failed = results.find((result) => !result.success);
      if (failed) throw new Error(failed.message || "Some changes failed to save");

      await fetchItems();
      toast.success("Menu updated successfully");
      return true;
    } catch (err) {
      const msg = err.message || "Failed to save changes";
      setError(msg);
      toast.error(msg);
      return false;
    } finally {
      setSaving(false);
    }
  }

  function discardChanges() {
    setColumns(originalColumns);
    setEditingItem(null);
    setAddingSection(false);
    setRenamingSectionId(null);
    setRenameValue("");
    toast.info("Changes discarded");
  }

  async function toggleStatus(columnId, item) {
    const turningOff = item.status === "1";
    const confirmed = await confirmToggle({
      title: turningOff ? "Disable this item?" : "Enable this item?",
      text: `"${item.label}" will be ${turningOff ? "hidden from" : "shown in"} the menu once you click Update.`,
      confirmText: turningOff ? "Disable" : "Enable",
    });

    if (!confirmed) return;

    setColumns((prev) =>
      prev.map((column) =>
        column.id !== columnId
          ? column
          : {
              ...column,
              items: column.items.map((entry) =>
                entry.id === item.id
                  ? { ...entry, status: entry.status === "1" ? "0" : "1" }
                  : entry
              ),
            }
      )
    );

    toast.info("Status changed — click Update to save");
  }

  async function deleteMenuItem(columnId, item) {
  const confirmed = await confirmToggle({
    title: "Delete this menu item?",
    text: `"${item.label}" will be permanently removed from the menu.`,
    confirmText: "Delete",
  });

  if (!confirmed) return;

  try {
    setSaving(true);
    setError("");

    const json = await post("/delete", {
      id: item.id,
    });

    if (!json.success) {
      throw new Error(
        json.message || "Failed to delete menu item"
      );
    }

    // Remove from current UI
    setColumns((prev) =>
      prev.map((column) =>
        column.id !== columnId
          ? column
          : {
              ...column,
              items: column.items.filter(
                (entry) => entry.id !== item.id
              ),
            }
      )
    );

    // Also remove from original state
    // because deletion is already saved in DB
    setOriginalColumns((prev) =>
      prev.map((column) =>
        column.id !== columnId
          ? column
          : {
              ...column,
              items: column.items.filter(
                (entry) => entry.id !== item.id
              ),
            }
      )
    );

    toast.success("Menu deleted successfully");
  } catch (err) {
    const msg =
      err.message || "Failed to delete menu item";

    setError(msg);
    toast.error(msg);
  } finally {
    setSaving(false);
  }
}

  function saveEdit(updated) {
    setColumns((prev) =>
      prev.map((column) => ({
        ...column,
        items: column.items.map((item) =>
          item.id === updated.id ? { ...item, ...updated } : item
        ),
      }))
    );

    setEditingItem(null);
    toast.info("Item updated — click Update to save");
  }

  // ------------------------------------------------------------------
  // ITEM DRAG + DROP
  // ------------------------------------------------------------------

  function handleItemDragStart(e, columnId, id) {
    e.stopPropagation();
    dragType.current = "item";
    dragItem.current = { id, columnId };
    setDragOverSection(null);
    setDragOverItem(null);

    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(id));
    }
  }

  function handleItemDragOver(e, columnId, index) {
    if (dragType.current !== "item") return;
    e.preventDefault();
    e.stopPropagation();

    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";

    const rect = e.currentTarget.getBoundingClientRect();
    const targetIndex = e.clientY < rect.top + rect.height / 2 ? index : index + 1;

    setDragOverItem({ columnId, index: targetIndex });
  }

  function handleItemDrop(e, targetColumnId, targetIndex) {
    if (dragType.current !== "item") return;

    e.preventDefault();
    e.stopPropagation();

    const source = dragItem.current;
    if (!source) return;

    setColumns((prev) => {
      const next = prev.map((column) => ({
        ...column,
        items: [...column.items],
      }));

      const fromColumn = next.find((column) => column.id === source.columnId);
      const toColumn = next.find((column) => column.id === targetColumnId);
      if (!fromColumn || !toColumn) return prev;

      const sourceIndex = fromColumn.items.findIndex((item) => item.id === source.id);
      if (sourceIndex === -1) return prev;

      const [moved] = fromColumn.items.splice(sourceIndex, 1);
      let insertIndex = targetIndex;

      if (fromColumn.id === toColumn.id && sourceIndex < insertIndex) {
        insertIndex -= 1;
      }

      insertIndex = Math.max(0, Math.min(insertIndex, toColumn.items.length));
      toColumn.items.splice(insertIndex, 0, moved);

      return next;
    });

    clearDragState();
    toast.info("Order changed — click Update to save");
  }

  function handleEmptySectionDragOver(e, columnId) {
    if (dragType.current !== "item") return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    setDragOverItem({ columnId, index: 0 });
  }

  function handleSectionItemsDragOver(e, columnId, itemCount) {
    if (dragType.current !== "item") return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    setDragOverItem({ columnId, index: itemCount });
  }

  function handleItemDragEnd() {
    clearDragState();
  }

  async function createMenu(sectionId) {
  setEditingItem({
    id: null,
    menuKey: "",
    iconName: "",
    iconImage: "",
    label: "",
    navigation: "",
    status: "1",

    // THIS IS YOUR EXISTING SECTION ID
    sectionId,

    // tells modal this is a new menu
    isNew: true,
  });
}


async function createMenuItem(newMenu) {
  try {
    setSaving(true);
    setError("");

    const json = await post("/create", {
      menuKey: newMenu.menuKey,
      iconName: newMenu.iconName,
      iconImage: newMenu.iconImage || null,
      label: newMenu.label,
      navigation: newMenu.navigation,
      status: newMenu.status,

      // EXISTING SECTION ID
      sectionId: newMenu.sectionId,
    });

    if (!json.success) {
      throw new Error(
        json.message || "Failed to create menu"
      );
    }

    const createdItem = json.data;

    // Add the newly created menu
    // into the correct existing section
    setColumns((prev) =>
      prev.map((column) =>
        column.id === newMenu.sectionId
          ? {
              ...column,
              items: [
                ...column.items,
                createdItem,
              ],
            }
          : column
      )
    );

    setOriginalColumns((prev) =>
      prev.map((column) =>
        column.id === newMenu.sectionId
          ? {
              ...column,
              items: [
                ...column.items,
                createdItem,
              ],
            }
          : column
      )
    );

    setEditingItem(null);

    toast.success("Menu created successfully");

    return true;
  } catch (err) {
    const msg =
      err.message || "Failed to create menu";

    setError(msg);
    toast.error(msg);

    return false;
  } finally {
    setSaving(false);
  }
}

  // ------------------------------------------------------------------
  // SECTION DRAG + DROP
  // ------------------------------------------------------------------

  function handleSectionDragStart(e, index) {
    e.stopPropagation();
    if (index === 0) return;

    dragType.current = "section";
    dragSection.current = index;
    setDragOverItem(null);
    setDragOverSection(null);

    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", `section-${index}`);
    }
  }

  function handleSectionDragOver(e, index) {
    if (dragType.current !== "section") return;
    if (index === 0) return;

    const sourceIndex = dragSection.current;
    if (sourceIndex === null || sourceIndex === index) return;

    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    setDragOverSection(index);
  }

  function handleSectionDrop(e, targetIndex) {
    if (dragType.current !== "section") return;

    e.preventDefault();
    e.stopPropagation();

    const sourceIndex = dragSection.current;

    if (sourceIndex === null || targetIndex === 0 || sourceIndex === targetIndex) {
      clearDragState();
      return;
    }

    setColumns((prev) => {
      const next = [...prev];
      const [moved] = next.splice(sourceIndex, 1);
      let insertIndex = targetIndex;

      if (sourceIndex < targetIndex) insertIndex -= 1;
      insertIndex = Math.max(1, Math.min(insertIndex, next.length));
      next.splice(insertIndex, 0, moved);

      return next;
    });

    clearDragState();
    toast.info("Section order changed — click Update to save");
  }

  function handleSectionDragEnd() {
    clearDragState();
  }

  function clearDragState() {
    dragItem.current = null;
    dragSection.current = null;
    dragType.current = null;
    setDragOverItem(null);
    setDragOverSection(null);
  }

  return (
    <div className="w-full min-w-0 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="text-lg font-semibold text-gray-900">
          {menuType === "sidebar" ? "Sidebar Menu" : "Footer Menu"}
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          {!isEmpty &&
            (addingSection ? (
              <div className="flex items-center gap-1.5">
                <input
                  autoFocus
                  className="text-xs px-2 py-1.5 border border-gray-300 rounded-lg w-36"
                  placeholder="Section name"
                  value={newSectionName}
                  onChange={(e) => setNewSectionName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") createSection();
                    if (e.key === "Escape") {
                      setAddingSection(false);
                      setNewSectionName("");
                    }
                  }}
                />
                <button
                  type="button"
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-gray-900 text-white hover:bg-gray-800"
                  onClick={createSection}
                >
                  Add
                </button>
                <button
                  type="button"
                  className="text-xs px-2 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50"
                  onClick={() => {
                    setAddingSection(false);
                    setNewSectionName("");
                  }}
                >
                  ✕
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="text-xs px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50"
                onClick={() => setAddingSection(true)}
              >
                + Add Section
              </button>
            ))}

          {isDirty && (
            <button
              type="button"
              className="text-xs px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-50"
              onClick={discardChanges}
              disabled={saving}
            >
              Discard
            </button>
          )}

          {!isEmpty && (
            <button
              type="button"
              className="text-xs px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white disabled:bg-slate-300 disabled:cursor-not-allowed"
              onClick={persistChanges}
              disabled={!isDirty || saving}
            >
              {saving ? "Updating…" : "Update"}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 text-sm px-3 py-2 rounded-lg mb-3">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-gray-500 text-sm py-6 text-center">Loading…</div>
      ) : isEmpty ? (
        <div className="text-center py-10 px-4 border border-dashed border-gray-300 rounded-xl">
          <div className="text-sm font-medium text-gray-900 mb-1">No menu items yet</div>
          <div className="text-xs text-gray-500 mb-4">
            Load the default {menuType === "sidebar" ? "sidebar" : "footer"} menu to get started.
          </div>
          <button
            type="button"
            className="text-sm px-4 py-2 rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50"
            onClick={loadDefaults}
            disabled={seeding}
          >
            {seeding ? "Loading defaults…" : "Load default menu"}
          </button>
        </div>
      ) : (
        <div className="w-full min-w-0">
          <div className="flex gap-3 w-full min-w-0 overflow-x-auto overflow-y-visible pb-2">
            {columns.map((col, colIndex) => (
              <div
                key={col.id}
                className={`flex-none w-[260px] sm:w-[280px] md:w-[300px] max-w-[calc(100vw-2rem)] border border-gray-200 rounded-xl bg-white overflow-hidden transition-all ${
                  dragOverSection === colIndex ? "ring-2 ring-emerald-400" : ""
                }`}
                onDragOver={(e) => handleSectionDragOver(e, colIndex)}
                onDrop={(e) => handleSectionDrop(e, colIndex)}
              >
                {/* SECTION HEADER */}
                <div
                  className={`sticky top-0 z-20 flex items-center justify-between gap-2 px-3 py-2 shadow-sm ${
                    col.id === UNASSIGNED_ID ? "bg-gray-50" : "bg-gray-100"
                  }`}
                >
                  {col.id !== UNASSIGNED_ID && (
                    <span
                      draggable
                      onDragStart={(e) => handleSectionDragStart(e, colIndex)}
                      onDragEnd={handleSectionDragEnd}
                      className="text-gray-400 text-sm mr-1 cursor-grab active:cursor-grabbing select-none flex-shrink-0"
                      title="Drag section"
                    >
                      ⠿
                    </span>
                  )}

                  {renamingSectionId === col.id ? (
                    <input
                      autoFocus
                      className="min-w-0 flex-1 text-sm px-2 py-1 border border-gray-300 rounded-md"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") renameSection(col.id);
                        if (e.key === "Escape") {
                          setRenamingSectionId(null);
                          setRenameValue("");
                        }
                      }}
                      onBlur={() => renameSection(col.id)}
                    />
                  ) : (
                    <span
                      className={`min-w-0 flex-1 text-sm font-medium truncate ${
                        col.id === UNASSIGNED_ID
                          ? "text-gray-500 italic"
                          : "text-gray-900"
                      }`}
                      title={col.id === UNASSIGNED_ID ? "Unassigned" : col.name}
                      onDoubleClick={() => {
                        if (col.id === UNASSIGNED_ID) return;
                        setRenamingSectionId(col.id);
                        setRenameValue(col.name || "");
                      }}
                    >
                      
                      {col.id === UNASSIGNED_ID ? "Unassigned" : col.name}
                      
                    </span>
                  )}

                  {col.id !== UNASSIGNED_ID && (
                    <button
                      type="button"
                      onClick={() => createMenu(col.id)}
                      className="flex-shrink-0 text-xs px-2 py-2 rounded-md border border-gray-300 bg-white hover:bg-gray-50"
                    >
                      <Plus size={15} className="text-green-500 font-extrabold"/>
                    </button>
                  )}

                  {col.id !== UNASSIGNED_ID && (
                    <button
                      type="button"
                      className="text-xs text-red-600 hover:text-red-700 ml-2 flex-shrink-0"
                      onClick={() => deleteSection(col.id)}
                    >
                      <Trash2 size={15}/>
                    </button>
                  )}
                </div>

                {/* ITEMS */}
                {col.items.length === 0 ? (
                  <div
                    className={`text-xs text-center py-8 px-2 transition-all ${
                      dragOverItem?.columnId === col.id && dragOverItem?.index === 0
                        ? "bg-emerald-50 text-emerald-600 ring-2 ring-inset ring-emerald-300"
                        : "text-gray-400"
                    }`}
                    onDragOver={(e) => handleEmptySectionDragOver(e, col.id)}
                    onDrop={(e) => handleItemDrop(e, col.id, 0)}
                  >
                    {dragType.current === "item" ? "Drop item here" : "Drag items here"}
                  </div>
                ) : (
                  <>
                    <ul className="list-none m-0 p-2">
                      {col.items.map((item, index) => {
                        const isDropBefore =
                          dragOverItem?.columnId === col.id &&
                          dragOverItem?.index === index;
                        const isDropAfterLast =
                          dragOverItem?.columnId === col.id &&
                          dragOverItem?.index === index + 1 &&
                          index === col.items.length - 1;

                        return (
                          <React.Fragment key={item.id}>
                            {isDropBefore && (
                              <div className="h-1 mx-2 mb-1 rounded-full bg-emerald-400" />
                            )}

                            <li
                              onDragOver={(e) => handleItemDragOver(e, col.id, index)}
                              onDrop={(e) => {
                                const rect = e.currentTarget.getBoundingClientRect();
                                const targetIndex =
                                  e.clientY < rect.top + rect.height / 2
                                    ? index
                                    : index + 1;
                                handleItemDrop(e, col.id, targetIndex);
                              }}
                              className="flex items-center gap-2 w-full min-w-0 px-2.5 py-2.5 mb-2 bg-white border border-gray-200 rounded-xl transition-all"
                            >
                              {/* ITEM DRAG HANDLE ONLY */}
                              <span
                                draggable
                                onDragStart={(e) => handleItemDragStart(e, col.id, item.id)}
                                onDragEnd={handleItemDragEnd}
                                className="text-gray-400 text-base cursor-grab active:cursor-grabbing select-none flex-shrink-0"
                                title="Drag to reorder or move"
                              >
                                ⠿
                              </span>

                              <div className="flex-1 min-w-0">
                                <div
                                  className="text-sm font-medium text-gray-900 truncate"
                                  title={item.label}
                                >
                                  {item.label}
                                </div>
                                <div
                                  className="text-xs text-gray-500 truncate"
                                  title={item.navigation || "no route set"}
                                >
                                  {item.menuKey ? `${item.menuKey} · ` : ""}
                                  {item.navigation || "no route set"}
                                </div>
                              </div>

                              <button
                                type="button"
                                className="flex-shrink-0 text-xs px-2.5 py-1.5 border border-gray-300 rounded-md bg-white hover:bg-gray-50"
                                onClick={() => setEditingItem(item)}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                className="flex-shrink-0 text-xs px-2.5 py-1.5 border border-gray-300 rounded-md bg-white hover:bg-gray-50"
                                onClick={() => deleteMenuItem( col.id, item)}
                              >
                               <Trash2  size={15} />
                              </button>

                              <label className="inline-block flex-shrink-0">
                                <input
                                  type="checkbox"
                                  checked={item.status === "1"}
                                  onChange={() => toggleStatus(col.id, item)}
                                  className="hidden"
                                />
                                <span
                                  className={`inline-flex w-[38px] h-5 rounded-full relative transition-colors duration-150 ${
                                    item.status === "1" ? "bg-green-600" : "bg-gray-300"
                                  }`}
                                >
                                  <span
                                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-150 ${
                                      item.status === "1"
                                        ? "translate-x-[18px]"
                                        : "translate-x-0"
                                    }`}
                                  />
                                </span>
                              </label>
                            </li>

                            {isDropAfterLast && (
                              <div className="h-1 mx-2 mb-1 rounded-full bg-emerald-400" />
                            )}
                          </React.Fragment>
                        );
                      })}
                    </ul>

                    {/* DROP AT END */}
                    <div
                      className={`h-6 mx-2 mb-2 rounded-md transition-all ${
                        dragOverItem?.columnId === col.id &&
                        dragOverItem?.index === col.items.length
                          ? "bg-emerald-100 ring-2 ring-emerald-300"
                          : ""
                      }`}
                      onDragOver={(e) =>
                        handleSectionItemsDragOver(e, col.id, col.items.length)
                      }
                      onDrop={(e) =>
                        handleItemDrop(e, col.id, col.items.length)
                      }
                    >
                      {dragType.current === "item" &&
                      dragOverItem?.columnId === col.id &&
                      dragOverItem?.index === col.items.length ? (
                        <div className="text-[11px] text-center leading-6 text-emerald-700">
                          Drop here
                        </div>
                      ) : null}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {editingItem && (
        <EditModal
          item={editingItem}
          onCancel={() => setEditingItem(null)}
          onSave={editingItem.isNew ? createMenuItem : saveEdit}
        />
      )}
    </div>
  );
});

export default SidebarMenuManager;


function EditModal({ item, onCancel, onSave }) {
  const [menuKey, setMenuKey] = useState(item.menuKey || "");
  const [iconName, setIconName] = useState(item.iconName || "");
  const [iconImage, setIconImage] = useState(item.iconImage || "");
  const [iconFile, setIconFile] = useState(null);
  const [uploadingIcon, setUploadingIcon] = useState(false);  
  const [label, setLabel] = useState(item.label || "");
  const [navigation, setNavigation] = useState(item.navigation || "");
  const [status, setStatus] = useState(item.status || "1");

  const [saving, setSaving] = useState(false);

  async function uploadIcon() {
  if (!iconFile) {
    return iconImage;
  }

  setUploadingIcon(true);

  try {
    const token = localStorage.getItem("token");

    const formData = new FormData();
    formData.append("icon", iconFile);

    const res = await fetch(
      `${GetbaseUrl_Url("")}web-footer-menu/upload-icon`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      }
    );

    const json = await res.json();

    if (!json.success) {
      throw new Error(
        json.message || "Failed to upload icon"
      );
    }

    return json.data.url;
  } catch (error) {
    alert(error.message || "Icon upload failed");
    throw error;
  } finally {
    setUploadingIcon(false);
  }
}

  async function handleSave() {
    if (!menuKey.trim()) {
      alert("Menu key is required");
      return;
    }

    if (!label.trim()) {
      alert("Label is required");
      return;
    }

    if (!iconName.trim()) {
      alert("Icon name is required");
      return;
    }

    if (!navigation.trim()) {
      alert("Navigation route is required");
      return;
    }

    setSaving(true);
    
    try {
      let uploadedIconImage = iconImage;

    if (iconFile) {
      uploadedIconImage = await uploadIcon();
    }

      await onSave({
        
        id: item.id,

        menuKey: menuKey.trim(),
        iconName: iconName.trim(),
        iconImage: iconImage.trim(),
        label: label.trim(),
        navigation: navigation.trim(),
        status,

        sectionId: item.sectionId,
        isNew: item.isNew || false,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
      onClick={onCancel}
    >
      <div
        className="bg-white rounded-xl p-5 w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold text-gray-900 mb-4">
          Edit Menu Item
        </h3>

        {/* Menu Key */}
        <label className="text-xs text-gray-500 mt-2 block">
          Menu Key
        </label>

        <input
          className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
          value={menuKey}
          onChange={(e) => setMenuKey(e.target.value)}
          placeholder="e.g. my-orders"
        />

        {/* Icon Name */}
        <label className="text-xs text-gray-500 mt-3 block">
          Icon Name
        </label>

        <input
          className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
          value={iconName}
          onChange={(e) => setIconName(e.target.value)}
          placeholder="e.g. user, gift, shopping-bag"
        />

        {/* Icon Image */}
        <label className="text-xs text-gray-500 mt-3 block">
          Icon Image
        </label>

        <input
          type="file"
          accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
          className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
          onChange={(e) => {
            setIconFile(e.target.files?.[0] || null);
          }}
        />
        {iconImage && (
          <div className="mt-2 flex items-center gap-3">
            <img
              src={iconImage}
              alt="Current icon"
              className="w-10 h-10 object-contain border border-gray-200 rounded-lg p-1"
            />

            <span className="text-xs text-gray-500">
              Current icon
            </span>
          </div>
        )}

        {/* Label */}
        <label className="text-xs text-gray-500 mt-3 block">
          Label
        </label>

        <input
          className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="e.g. My Orders"
        />

        {/* Navigation */}
        <label className="text-xs text-gray-500 mt-3 block">
          Navigation Route
        </label>

        <input
          className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
          value={navigation}
          onChange={(e) => setNavigation(e.target.value)}
          placeholder="e.g. /account"
        />

        {/* Buttons */}
        <div className="flex justify-end gap-2 mt-5">
          <button
            type="button"
            className="px-3.5 py-2 border border-gray-300 rounded-lg bg-white hover:bg-gray-50 text-sm"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </button>

          <button
            type="button"
            className="px-3.5 py-2 rounded-lg bg-gray-900 text-white hover:bg-gray-800 text-sm disabled:opacity-50"
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}