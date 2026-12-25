import React, { useEffect, useRef, useState } from "react";
import { GetbaseUrl_Url } from "../../api/Urls";

const API_BASE = `${GetbaseUrl_Url("")}`;

/**
 * Drag-and-drop manager for mobile-sidebar-menu / mobile-footer-menu.
 * Pass menuType="sidebar" or menuType="footer".
 *
 * Wires up to (all POST):
 *   POST /mobile-{type}-menu/list
 *   POST /mobile-{type}-menu/toggle   { id }
 *   POST /mobile-{type}-menu/reorder  { items: [{id}, ...] }
 *   POST /mobile-{type}-menu/update   { id, iconName, label, navigation }
 */
export default function SidebarMenuManager({ menuType = "footer" }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState("");
  const [editingItem, setEditingItem] = useState(null);

  const dragIndex = useRef(null);
  const base = `${API_BASE}mobile-${menuType}-menu`;

  useEffect(() => {
    fetchItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuType]);

  async function post(path, body) {
    const token = localStorage.getItem("token");
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json",
         Authorization: `Bearer ${token}`,
       },
      body: JSON.stringify(body || {}),
    });
    return res.json();
  }

  async function fetchItems() {
    setLoading(true);
    setError("");
    try {
      const json = await post("/list");
      if (!json.success) throw new Error(json.message || "Failed to load");
      setItems(json.data);
    } catch (err) {
      setError(err.message || "Failed to load menu");
    } finally {
      setLoading(false);
    }
  }

  async function loadDefaults() {
    setSeeding(true);
    setError("");
    try {
      const json = await post("/seed-defaults");
      if (!json.success) throw new Error(json.message || "Failed to load defaults");
      setItems(json.data);
    } catch (err) {
      setError(err.message || "Failed to load default menu");
    } finally {
      setSeeding(false);
    }
  }

  async function persistOrder(nextItems) {
    setSaving(true);
    try {
      const json = await post("/reorder", {
        items: nextItems.map((item) => ({ id: item.id })),
      });
      if (!json.success) throw new Error(json.message || "Failed to save order");
      setItems(json.data);
    } catch (err) {
      setError(err.message || "Failed to save order");
      fetchItems(); // revert to server truth on failure
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(id) {
    // optimistic update
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, status: item.status === "1" ? "0" : "1" }
          : item
      )
    );
    try {
      const json = await post("/toggle", { id });
      if (!json.success) throw new Error(json.message || "Failed to toggle");
    } catch (err) {
      setError(err.message || "Failed to toggle status");
      fetchItems();
    }
  }

  async function saveEdit(updated) {
    try {
      const json = await post("/update", updated);
      if (!json.success) throw new Error(json.message || "Failed to update");
      setItems((prev) =>
        prev.map((item) => (item.id === updated.id ? json.data : item))
      );
      setEditingItem(null);
    } catch (err) {
      setError(err.message || "Failed to update item");
    }
  }

  // ---- drag handlers ----
  function handleDragStart(index) {
    dragIndex.current = index;
  }

  function handleDragOver(e, index) {
    e.preventDefault();
    if (dragIndex.current === null || dragIndex.current === index) return;

    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragIndex.current, 1);
      next.splice(index, 0, moved);
      dragIndex.current = index;
      return next;
    });
  }

  function handleDragEnd() {
    if (dragIndex.current === null) return;
    dragIndex.current = null;
    persistOrder(items);
  }

  return (
    <div className="max-w-xl mx-auto font-sans">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-semibold text-gray-900">
          {menuType === "sidebar" ? "Sidebar Menu" : "Footer Menu"}
        </h2>
        {saving && (
          <span className="text-xs text-gray-500">Saving order…</span>
        )}
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 text-sm px-3 py-2 rounded-lg mb-3">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-gray-500 text-sm py-6 text-center">
          Loading…
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-10 px-4 border border-dashed border-gray-300 rounded-xl">
          <div className="text-sm font-medium text-gray-900 mb-1">
            No menu items yet
          </div>
          <div className="text-xs text-gray-500 mb-4">
            Load the default {menuType === "sidebar" ? "sidebar" : "footer"} menu to get started, or add items manually.
          </div>
          <button
            className="text-sm px-4 py-2 rounded-lg bg-gray-900 text-white hover:bg-gray-800 disabled:opacity-50"
            onClick={loadDefaults}
            disabled={seeding}
          >
            {seeding ? "Loading defaults…" : "Load default menu"}
          </button>
        </div>
      ) : (
        <ul className="list-none m-0 p-0">
          {items.map((item, index) => (
            <li
              key={item.id}
              draggable
              onDragStart={() => handleDragStart(index)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDragEnd={handleDragEnd}
              className="flex items-center gap-2.5 px-3 py-2.5 mb-2 bg-white border border-gray-200 rounded-xl cursor-grab active:cursor-grabbing"
            >
              <span
                className="text-gray-400 text-base cursor-grab select-none"
                title="Drag to reorder"
              >
                ⠿
              </span>

              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-gray-900 truncate">
                  {item.label}
                </div>
                {item.testAccountEnabled === true && (
                  <span className="inline-flex rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                    Test Account
                  </span>
                )}
                <div className="text-xs text-gray-500 truncate">
                  {item.menuKey ? `${item.menuKey} · ` : ""}
                  {item.navigation || "no route set"}
                </div>
              </div>

              <button
                className="text-xs px-2.5 py-1.5 border border-gray-300 rounded-md bg-white hover:bg-gray-50"
                onClick={() => setEditingItem(item)}
              >
                Edit
              </button>

              <label className="inline-block">
                <input
                  type="checkbox"
                  checked={item.status === "1"}
                  onChange={() => toggleStatus(item.id)}
                  className="hidden"
                />
                <span
                  className={`inline-flex w-[38px] h-5 rounded-full relative transition-colors duration-150 ${
                    item.status === "1" ? "bg-green-600" : "bg-gray-300"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-150 ${
                      item.status === "1" ? "translate-x-[18px]" : "translate-x-0"
                    }`}
                  />
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}

      {editingItem && (
        <EditModal
          item={editingItem}
          onCancel={() => setEditingItem(null)}
          onSave={saveEdit}
        />
      )}
    </div>
  );
}

function EditModal({ item, onCancel, onSave }) {
  const [label, setLabel] = useState(item.label || "");
  const [iconName, setIconName] = useState(item.iconName || "");
  const [navigation, setNavigation] = useState(item.navigation || "");
  const [testAccountEnabled, setTestAccountEnabled] = useState(
    item.testAccountEnabled === true,
  );

  return (
    <div
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
      onClick={onCancel}
    >
      <div
        className="bg-white rounded-xl p-5 w-80"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold text-gray-900 mb-3">
          Edit menu item
        </h3>

        <label className="text-xs text-gray-500 mt-2 block">Label</label>
        <input
          className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />

        <label className="text-xs text-gray-500 mt-2 block">Icon name</label>
        <input
          className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
          value={iconName}
          onChange={(e) => setIconName(e.target.value)}
          placeholder="e.g. user, gift, shopping-bag"
        />

        <label className="text-xs text-gray-500 mt-2 block">
          Navigation route
        </label>
        <input
          className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
          value={navigation}
          onChange={(e) => setNavigation(e.target.value)}
          placeholder="e.g. /account"
        />

        <div className="mt-4 flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
          <div>
            <p className="text-xs font-semibold text-amber-950">Test Account</p>
            <p className="text-[11px] text-amber-800">Show only to test accounts</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={testAccountEnabled}
            onClick={() => setTestAccountEnabled((value) => !value)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              testAccountEnabled ? "bg-amber-500" : "bg-gray-300"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                testAccountEnabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        <div className="flex justify-end gap-2 mt-4">
          <button
            className="px-3.5 py-2 border border-gray-300 rounded-lg bg-white hover:bg-gray-50"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            className="px-3.5 py-2 border-none rounded-lg bg-gray-900 text-white hover:bg-gray-800"
            onClick={() =>
              onSave({
                id: item.id,
                menuKey: item.menuKey,
                iconImage: item.iconImage,
                label,
                iconName,
                navigation,
                status: item.status,
                testAccountEnabled,
              })
            }
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
