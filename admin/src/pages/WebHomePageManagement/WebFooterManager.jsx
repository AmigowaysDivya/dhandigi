// import React, { useEffect, useRef, useState } from "react";
// import { GetbaseUrl_Url } from "../../api/Urls";
// import { Pencil, Trash2 } from "lucide-react";

// const API_BASE = `${GetbaseUrl_Url("")}`;

// /**
//  * Drag-and-drop manager for mobile-sidebar-menu / mobile-footer-menu.
//  * Pass menuType="sidebar" or menuType="footer".
//  *
//  * Wires up to (all POST):
//  *   POST /mobile-{type}-menu/list
//  *   POST /mobile-{type}-menu/toggle   { id }
//  *   POST /mobile-{type}-menu/reorder  { items: [{id}, ...] }
//  *   POST /mobile-{type}-menu/update   { id, iconName, label, navigation }
//  */
// export default function FooterMenuManager({ menuType = "footer" }) {
//   const [items, setItems] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [saving, setSaving] = useState(false);
//   const [seeding, setSeeding] = useState(false);
//   const [error, setError] = useState("");
//   const [editingItem, setEditingItem] = useState(null);

//   const dragIndex = useRef(null);
//   const base = `${API_BASE}web-footer-menu`;

//   useEffect(() => {
//     fetchItems();
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [menuType]);

//   async function post(path, body) {
//     const token = localStorage.getItem("token");
//     const res = await fetch(`${base}${path}`, {
//       method: "POST",
//       headers: { "Content-Type": "application/json",
//          Authorization: `Bearer ${token}`,
//        },
//       body: JSON.stringify(body || {}),
//     });
//     return res.json();
//   }

//   async function fetchItems() {
//     setLoading(true);
//     setError("");
//     try {
//       const json = await post("/list");
//       if (!json.success) throw new Error(json.message || "Failed to load");
//       setItems(json.data);
//     } catch (err) {
//       setError(err.message || "Failed to load menu");
//     } finally {
//       setLoading(false);
//     }
//   }

//   async function loadDefaults() {
//     setSeeding(true);
//     setError("");
//     try {
//       const json = await post("/seed-defaults");
//       if (!json.success) throw new Error(json.message || "Failed to load defaults");
//       setItems(json.data);
//     } catch (err) {
//       setError(err.message || "Failed to load default menu");
//     } finally {
//       setSeeding(false);
//     }
//   }

//   async function persistOrder(nextItems) {
//     setSaving(true);
//     try {
//       const json = await post("/reorder", {
//         items: nextItems.map((item) => ({ id: item.id })),
//       });
//       if (!json.success) throw new Error(json.message || "Failed to save order");
//       setItems(json.data);
//     } catch (err) {
//       setError(err.message || "Failed to save order");
//       fetchItems(); // revert to server truth on failure
//     } finally {
//       setSaving(false);
//     }
//   }

//   async function toggleStatus(id) {
//     // optimistic update
//     setItems((prev) =>
//       prev.map((item) =>
//         item.id === id
//           ? { ...item, status: item.status === "1" ? "0" : "1" }
//           : item
//       )
//     );
//     try {
//       const json = await post("/toggle", { id });
//       if (!json.success) throw new Error(json.message || "Failed to toggle");
//     } catch (err) {
//       setError(err.message || "Failed to toggle status");
//       fetchItems();
//     }
//   }

//   async function saveEdit(updated) {
//     try {
//       const json = await post("/update", updated);
//       if (!json.success) throw new Error(json.message || "Failed to update");
//       setItems((prev) =>
//         prev.map((item) => (item.id === updated.id ? json.data : item))
//       );
//       setEditingItem(null);
//     } catch (err) {
//       setError(err.message || "Failed to update item");
//     }
//   }

//   async function createMenu(newMenu) {
//   try {
//     setSaving(true);
//     setError("");

//     const json = await post("/create", newMenu);

//     if (!json.success) {
//       throw new Error(
//         json.message || "Failed to create menu"
//       );
//     }

//     setItems((prev) => [...prev, json.data]);

//     setEditingItem(null);

//     return true;
//   } catch (err) {
//     setError(
//       err.message || "Failed to create menu"
//     );

//     return false;
//   } finally {
//     setSaving(false);
//   }
// }

//   // ---- drag handlers ----
//   function handleDragStart(index) {
//     dragIndex.current = index;
//   }

//   function handleDragOver(e, index) {
//     e.preventDefault();
//     if (dragIndex.current === null || dragIndex.current === index) return;

//     setItems((prev) => {
//       const next = [...prev];
//       const [moved] = next.splice(dragIndex.current, 1);
//       next.splice(index, 0, moved);
//       dragIndex.current = index;
//       return next;
//     });
//   }

//   function handleDragEnd() {
//     if (dragIndex.current === null) return;
//     dragIndex.current = null;
//     persistOrder(items);
//   }

//   return (
//     <div className="max-w-xl mx-auto font-sans">
//       <div className="flex items-center justify-between mb-3">
//         <div>
//           <h2 className="text-lg font-semibold text-gray-900">
//             Footer Menu
//           </h2>

//           {saving && (
//             <span className="text-xs text-gray-500">
//               Saving…
//             </span>
//           )}
//         </div>

//         <button
//           type="button"
//           onClick={() =>
//             setEditingItem({
//               id: null,
//               menuKey: "",
//               label: "",
//               iconName: "",
//               navigation: "",
//               status: "1",
//               isNew: true,
//             })
//           }
//           className="px-3 py-2 rounded-lg bg-gray-900 text-white text-sm hover:bg-gray-800"
//         >
//           + Add Menu
//         </button>
//       </div>

//       {error && (
//         <div className="bg-red-50 text-red-700 text-sm px-3 py-2 rounded-lg mb-3">
//           {error}
//         </div>
//       )}

//       {loading ? (
//         <div className="text-gray-500 text-sm py-6 text-center">
//           Loading…
//         </div>
//       ) : items.length === 0 ? (
//         <div className="text-center py-10 px-4 border border-dashed border-gray-300 rounded-xl">
//           <div className="text-sm font-medium text-gray-900 mb-1">
//             No menu items yet
//           </div>
//           <div className="text-xs text-gray-500 mb-4">
//             Load the default {menuType === "sidebar" ? "sidebar" : "footer"} menu to get started, or add items manually.
//           </div>
//           <button
//             className="text-sm px-4 py-2 rounded-lg bg-gray-900 text-white hover:bg-gray-800 disabled:opacity-50"
//             onClick={loadDefaults}
//             disabled={seeding}
//           >
//             {seeding ? "Loading defaults…" : "Load default menu"}
//           </button>
//         </div>
//       ) : (
//         <ul className="list-none m-0 p-0">
//           {items.map((item, index) => (
//             <li
//               key={item.id}
//               draggable
//               onDragStart={() => handleDragStart(index)}
//               onDragOver={(e) => handleDragOver(e, index)}
//               onDragEnd={handleDragEnd}
//               className="flex items-center gap-2.5 px-3 py-2.5 mb-2 bg-white border border-gray-200 rounded-xl cursor-grab active:cursor-grabbing"
//             >
//               <span
//                 className="text-gray-400 text-base cursor-grab select-none"
//                 title="Drag to reorder"
//               >
//                 ⠿
//               </span>

//               <div className="flex-1 min-w-0">
//                 <div className="text-sm font-medium text-gray-900 truncate">
//                   {item.label}
//                 </div>
//                 <div className="text-xs text-gray-500 truncate">
//                   {item.menuKey ? `${item.menuKey} · ` : ""}
//                   {item.navigation || "no route set"}
//                 </div>
//               </div>

//               <div className="flex items-center gap-2">
//                 <button
//                   type="button"
//                   className="p-1.5 border border-gray-300 rounded-md bg-white hover:bg-gray-50 text-gray-600"
//                   onClick={() => setEditingItem(item)}
//                   title="Edit"
//                 >
//                   <Pencil size={15} />
//                 </button>

//                 <button
//                   type="button"
//                   className="p-1.5 border border-red-200 rounded-md bg-white hover:bg-red-50 text-red-600"
//                   onClick={() => deleteMenu(item.id)}
//                   title="Delete"
//                 >
//                   <Trash2 size={15} />
//                 </button>
//               </div>

//               <label className="inline-block">
//                 <input
//                   type="checkbox"
//                   checked={item.status === "1"}
//                   onChange={() => toggleStatus(item.id)}
//                   className="hidden"
//                 />
//                 <span
//                   className={`inline-flex w-[38px] h-5 rounded-full relative transition-colors duration-150 ${
//                     item.status === "1" ? "bg-green-600" : "bg-gray-300"
//                   }`}
//                 >
//                   <span
//                     className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-150 ${
//                       item.status === "1" ? "translate-x-[18px]" : "translate-x-0"
//                     }`}
//                   />
//                 </span>
//               </label>
//             </li>
//           ))}
//         </ul>
//       )}

//       {editingItem && (
//         <EditModal
//           item={editingItem}
//           onCancel={() => setEditingItem(null)}
//           onSave={editingItem.isNew ? createMenu : saveEdit}
//         />
//       )}
//     </div>
//   );
// }

// function EditModal({ item, onCancel, onSave }) {
//   const [menuKey, setMenuKey] = useState(item.menuKey || "");
//   const [iconName, setIconName] = useState(item.iconName || "");
//   const [iconImage, setIconImage] = useState(item.iconImage || "");
//   const [iconFile, setIconFile] = useState(null);
//   const [uploadingIcon, setUploadingIcon] = useState(false);
//   const [label, setLabel] = useState(item.label || "");
//   const [navigation, setNavigation] = useState(item.navigation || "");
//   const [status, setStatus] = useState(item.status || "1");

//   const [saving, setSaving] = useState(false);

//   async function uploadIcon() {
//   if (!iconFile) {
//     return iconImage;
//   }

//   setUploadingIcon(true);

//   try {
//     const token = localStorage.getItem("token");

//     const formData = new FormData();
//     formData.append("icon", iconFile);

//     const res = await fetch(
//       `${GetbaseUrl_Url("")}web-footer-menu/upload-icon`,
//       {
//         method: "POST",
//         headers: {
//           Authorization: `Bearer ${token}`,
//         },
//         body: formData,
//       }
//     );

//     const json = await res.json();

//     if (!json.success) {
//       throw new Error(
//         json.message || "Failed to upload icon"
//       );
//     }

//     return json.data.url;
//   } catch (error) {
//     alert(error.message || "Icon upload failed");
//     throw error;
//   } finally {
//     setUploadingIcon(false);
//   }
// }

//   async function handleSave() {
//     if (!menuKey.trim()) {
//       alert("Menu key is required");
//       return;
//     }

//     if (!label.trim()) {
//       alert("Label is required");
//       return;
//     }

//     if (!iconName.trim()) {
//       alert("Icon name is required");
//       return;
//     }

//     if (!navigation.trim()) {
//       alert("Navigation route is required");
//       return;
//     }

//     setSaving(true);

//     try {
//       await onSave({
//         id: item.id,

//         menuKey: menuKey.trim(),
//         iconName: iconName.trim(),
//         iconImage: iconImage.trim(),
//         label: label.trim(),
//         navigation: navigation.trim(),
//         status,
//       });
//     } finally {
//       setSaving(false);
//     }
//   }

//   return (
//     <div
//       className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
//       onClick={onCancel}
//     >
//       <div
//         className="bg-white rounded-xl p-5 w-full max-w-md"
//         onClick={(e) => e.stopPropagation()}
//       >
//         <h3 className="text-base font-semibold text-gray-900 mb-4">
//           Edit Menu Item
//         </h3>

//         {/* Menu Key */}
//         <label className="text-xs text-gray-500 mt-2 block">
//           Menu Key
//         </label>

//         <input
//           className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
//           value={menuKey}
//           onChange={(e) => setMenuKey(e.target.value)}
//           placeholder="e.g. my-orders"
//         />

//         {/* Icon Name */}
//         <label className="text-xs text-gray-500 mt-3 block">
//           Icon Name
//         </label>

//         <input
//           className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
//           value={iconName}
//           onChange={(e) => setIconName(e.target.value)}
//           placeholder="e.g. user, gift, shopping-bag"
//         />

//         {/* Icon Image */}
//         <label className="text-xs text-gray-500 mt-3 block">
//           Icon Image
//         </label>

//         <input
//           type="file"
//           accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
//           className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
//           onChange={(e) => {
//             setIconFile(e.target.files?.[0] || null);
//           }}
//         />
//         {iconImage && (
//           <div className="mt-2 flex items-center gap-3">
//             <img
//               src={iconImage}
//               alt="Current icon"
//               className="w-10 h-10 object-contain border border-gray-200 rounded-lg p-1"
//             />

//             <span className="text-xs text-gray-500">
//               Current icon
//             </span>
//           </div>
//         )}

//         {/* Label */}
//         <label className="text-xs text-gray-500 mt-3 block">
//           Label
//         </label>

//         <input
//           className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
//           value={label}
//           onChange={(e) => setLabel(e.target.value)}
//           placeholder="e.g. My Orders"
//         />

//         {/* Navigation */}
//         <label className="text-xs text-gray-500 mt-3 block">
//           Navigation Route
//         </label>

//         <input
//           className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
//           value={navigation}
//           onChange={(e) => setNavigation(e.target.value)}
//           placeholder="e.g. /account"
//         />

//         {/* Buttons */}
//         <div className="flex justify-end gap-2 mt-5">
//           <button
//             type="button"
//             className="px-3.5 py-2 border border-gray-300 rounded-lg bg-white hover:bg-gray-50 text-sm"
//             onClick={onCancel}
//             disabled={saving}
//           >
//             Cancel
//           </button>

//           <button
//             type="button"
//             className="px-3.5 py-2 rounded-lg bg-gray-900 text-white hover:bg-gray-800 text-sm disabled:opacity-50"
//             onClick={handleSave}
//             disabled={saving}
//           >
//             {saving ? "Saving..." : "Save"}
//           </button>
//         </div>
//       </div>
//     </div>
//   );
// }

import React, { useEffect, useRef, useState } from "react";
import { GetbaseUrl_Url } from "../../api/Urls";
import { Pencil, Trash2 } from "lucide-react";
import { confirmToggle, showToast } from "../../components/ui/ConfirmToggle";
// Adjust this path to wherever your confirmToggle/showToast helper file lives.

const API_BASE = `${GetbaseUrl_Url("")}`;
const UNASSIGNED = "unassigned";

/**
 * Section-based drag-and-drop manager for the footer menu.
 * Columns = sections (+ a permanent "Unassigned" column).
 *
 * IMPORTANT: the move is committed on `drop`, not on `dragover`.
 * Committing on every dragover is what broke dropping into empty
 * columns (too little hover area to reliably fire events on) and
 * caused the local order to drift from what actually got saved.
 * Drop-based commit fires exactly once, reliably, everywhere.
 */
export default function FooterMenuManager() {
  const [sections, setSections] = useState([]); // [{ id, title, items: [] }]
  const [unassigned, setUnassigned] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [addingSection, setAddingSection] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState("");

  const dragRef = useRef(null); // { colKey, index }
  const base = `${API_BASE}web-footer-menu`;

  useEffect(() => {
    fetchItems();
  }, []);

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
    return res.json();
  }

  // For /create and /update, which now carry the icon file as multipart
  // form data. Don't set Content-Type manually — the browser fills in the
  // multipart boundary itself.
  async function postForm(path, formData) {
    const token = localStorage.getItem("token");
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    return res.json();
  }

  function applyData(data) {
    setSections(
      (data?.sections || []).map((s) => ({ ...s, items: s.items || [] })),
    );
    setUnassigned(data?.unassigned || []);
  }

  async function fetchItems() {
    setLoading(true);
    try {
      const json = await post("/list");
      if (!json.success) throw new Error(json.message || "Failed to load");
      applyData(json.data);
      setDirty(false);
    } catch (err) {
      showToast({ icon: "error", title: err.message || "Failed to load menu" });
    } finally {
      setLoading(false);
    }
  }

  // ---- sections ----
  async function addSection() {
    const title = newSectionTitle.trim();
    if (!title) return;
    try {
      const json = await post("/sections/create", { title });
      if (!json.success)
        throw new Error(json.message || "Failed to add section");
      setSections((prev) => [...prev, { ...json.data, items: [] }]);
      setNewSectionTitle("");
      setAddingSection(false);
      showToast({ title: "Section added" });
    } catch (err) {
      showToast({
        icon: "error",
        title: err.message || "Failed to add section",
      });
    }
  }

  async function renameSection(id, title) {
    try {
      const json = await post("/sections/update", { id, title });
      if (!json.success)
        throw new Error(json.message || "Failed to rename section");
      setSections((prev) =>
        prev.map((s) => (s.id === id ? { ...s, title: json.data.title } : s)),
      );
      showToast({ title: "Section renamed" });
    } catch (err) {
      showToast({
        icon: "error",
        title: err.message || "Failed to rename section",
      });
      fetchItems();
    }
  }

  async function deleteSection(section) {
    const ok = await confirmToggle({
      title: `Delete "${section.title}"?`,
      text: "Items inside this section will move to Unassigned.",
      confirmText: "Delete",
    });
    if (!ok) return;

    try {
      const json = await post("/sections/delete", { id: section.id });
      if (!json.success)
        throw new Error(json.message || "Failed to delete section");
      setSections((prev) => prev.filter((s) => s.id !== section.id));
      if (section.items?.length) {
        setUnassigned((prev) => [
          ...prev,
          ...section.items.map((it) => ({ ...it, sectionId: null })),
        ]);
      }
      showToast({ title: "Section deleted" });
    } catch (err) {
      showToast({
        icon: "error",
        title: err.message || "Failed to delete section",
      });
    }
  }

  // ---- drag and drop: commit happens ONLY on drop ----
  function getColumn(colKey) {
    if (colKey === UNASSIGNED) return unassigned;
    return sections.find((s) => String(s.id) === String(colKey))?.items || [];
  }

  function setColumn(colKey, items) {
    if (colKey === UNASSIGNED) {
      setUnassigned(items);
    } else {
      setSections((prev) =>
        prev.map((s) =>
          String(s.id) === String(colKey) ? { ...s, items } : s,
        ),
      );
    }
  }

  function moveItem(from, to) {
    const sourceItems = [...getColumn(from.colKey)];
    const [moved] = sourceItems.splice(from.index, 1);
    if (!moved) return;

    let destIndex = to.index;
    // if dropping later in the SAME column, the splice above already
    // shifted everything after `from.index` left by one
    if (from.colKey === to.colKey && to.index > from.index) destIndex -= 1;

    if (from.colKey === to.colKey) {
      sourceItems.splice(destIndex, 0, moved);
      setColumn(from.colKey, sourceItems);
    } else {
      const destItems = [...getColumn(to.colKey)];
      destItems.splice(destIndex, 0, moved);
      setColumn(from.colKey, sourceItems);
      setColumn(to.colKey, destItems);
    }
    setDirty(true);
  }

  function handleDragStart(colKey, index) {
    dragRef.current = { colKey, index };
  }

  // Every drop target (item row AND column background) must call
  // preventDefault() in its dragover handler, or the browser refuses
  // to fire "drop" on it at all.
  function allowDrop(e) {
    e.preventDefault();
  }

  function handleDropOnItem(e, colKey, index) {
    e.preventDefault();
    e.stopPropagation();
    const from = dragRef.current;
    dragRef.current = null;
    if (!from) return;
    moveItem(from, { colKey, index });
  }

  function handleDropOnColumn(e, colKey) {
    e.preventDefault();
    const from = dragRef.current;
    dragRef.current = null;
    if (!from) return;
    moveItem(from, { colKey, index: getColumn(colKey).length });
  }

  function handleDragEnd() {
    dragRef.current = null;
  }

  async function persistOrder() {
    setSaving(true);
    try {
      const flat = [
        ...unassigned.map((it) => ({ id: it.id, sectionId: null })),
        ...sections.flatMap((s) =>
          s.items.map((it) => ({ id: it.id, sectionId: s.id })),
        ),
      ];
      const json = await post("/reorder", { items: flat });
      if (!json.success)
        throw new Error(json.message || "Failed to save order");
      applyData(json.data);
      setDirty(false);
      showToast({ title: "Order saved" });
    } catch (err) {
      showToast({
        icon: "error",
        title: err.message || "Failed to save order",
      });
      fetchItems();
    } finally {
      setSaving(false);
    }
  }

  // ---- items ----
  async function toggleStatus(item) {
    const nextStatus = item.status === "1" ? "0" : "1";
    const patch = (list) =>
      list.map((it) =>
        it.id === item.id ? { ...it, status: nextStatus } : it,
      );
    if (item.sectionId) {
      setSections((prev) =>
        prev.map((s) =>
          s.id === item.sectionId ? { ...s, items: patch(s.items) } : s,
        ),
      );
    } else {
      setUnassigned((prev) => patch(prev));
    }
    try {
      const json = await post("/toggle", { id: item.id });
      if (!json.success) throw new Error(json.message || "Failed to toggle");
    } catch (err) {
      showToast({
        icon: "error",
        title: err.message || "Failed to toggle status",
      });
      fetchItems();
    }
  }

  async function deleteItem(item) {
    const ok = await confirmToggle({
      title: `Delete "${item.label}"?`,
      text: "This can't be undone.",
      confirmText: "Delete",
    });
    if (!ok) return;

    try {
      const json = await post("/delete", { id: item.id });
      if (!json.success)
        throw new Error(json.message || "Failed to delete item");
      if (item.sectionId) {
        setSections((prev) =>
          prev.map((s) =>
            s.id === item.sectionId
              ? { ...s, items: s.items.filter((it) => it.id !== item.id) }
              : s,
          ),
        );
      } else {
        setUnassigned((prev) => prev.filter((it) => it.id !== item.id));
      }
      showToast({ title: "Menu item deleted" });
    } catch (err) {
      showToast({
        icon: "error",
        title: err.message || "Failed to delete item",
      });
    }
  }

  // updated/newMenu are FormData objects built in EditModal (fields + an
  // optional "icon" file) — no separate upload call needed.
  async function saveEdit(formData) {
    const json = await postForm("/update", formData);
    if (!json.success) throw new Error(json.message || "Failed to update");
    await fetchItems();
    setEditingItem(null);
    showToast({ title: "Menu item updated" });
  }

  async function createMenu(formData) {
    const json = await postForm("/create", formData);
    if (!json.success) throw new Error(json.message || "Failed to create menu");
    await fetchItems();
    setEditingItem(null);
    showToast({ title: "Menu item created" });
  }

  const columns = [
    {
      key: UNASSIGNED,
      title: "Unassigned",
      items: unassigned,
      isUnassigned: true,
    },
    ...sections.map((s) => ({
      key: String(s.id),
      title: s.title,
      items: s.items,
      section: s,
    })),
  ];

  return (
    <div className="font-sans">
      <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Footer Menu</h2>
          {saving && <span className="text-xs text-gray-500">Saving…</span>}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAddingSection(true)}
            className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm hover:bg-gray-50"
          >
            + Add Section
          </button>

          <button
            type="button"
            onClick={() =>
              setEditingItem({
                id: null,
                menuKey: "",
                label: "",
                iconName: "",
                navigation: "",
                status: "1",
                sectionId: "",
                isNew: true,
              })
            }
            className="px-3 py-2 rounded-lg bg-gray-900 text-white text-sm hover:bg-gray-800"
          >
            + Add Menu
          </button>

          <button
            type="button"
            onClick={persistOrder}
            disabled={!dirty || saving}
            className="px-3 py-2 rounded-lg bg-teal-600 text-white text-sm hover:bg-teal-700 disabled:opacity-40"
          >
            {dirty ? "Update" : "Saved"}
          </button>
        </div>
      </div>

      {dirty && (
        <div className="bg-amber-50 text-amber-700 text-xs px-3 py-1.5 rounded-lg mb-3">
          You've reordered items — click <strong>Update</strong> to save, or it
          will be lost on refresh.
        </div>
      )}

      {addingSection && (
        <div className="flex items-center gap-2 mb-3">
          <input
            autoFocus
            value={newSectionTitle}
            onChange={(e) => setNewSectionTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addSection()}
            placeholder="Section title, e.g. DigiGold/Silver"
            className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm"
          />
          <button
            onClick={addSection}
            className="px-3 py-1.5 rounded-lg bg-gray-900 text-white text-sm"
          >
            Add
          </button>
          <button
            onClick={() => {
              setAddingSection(false);
              setNewSectionTitle("");
            }}
            className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm"
          >
            Cancel
          </button>
        </div>
      )}

      {loading ? (
        <div className="text-gray-500 text-sm py-6 text-center">Loading…</div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-2">
          {columns.map((col) => (
            <div key={col.key} className="w-64 flex-shrink-0">
              <div className="flex items-center justify-between mb-2 gap-2">
                {col.isUnassigned ? (
                  <span className="text-sm font-semibold text-gray-500 italic">
                    {col.title}
                  </span>
                ) : (
                  <input
                    defaultValue={col.title}
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      if (val && val !== col.title)
                        renameSection(col.section.id, val);
                      else e.target.value = col.title;
                    }}
                    className="text-sm font-semibold text-gray-900 bg-transparent border-none focus:outline-none focus:underline w-full"
                  />
                )}
                {!col.isUnassigned && (
                  <button
                    onClick={() => deleteSection(col.section)}
                    className="text-xs text-red-500 hover:text-red-700 flex-shrink-0"
                  >
                    Delete
                  </button>
                )}
              </div>

              {/* Column drop zone — min-h-[120px] gives an empty column enough
                  surface area to reliably catch a drop, and the placeholder
                  text below is pointer-events-none so it never steals the
                  dragover/drop events away from this wrapper. */}
              <div
                onDragOver={allowDrop}
                onDrop={(e) => handleDropOnColumn(e, col.key)}
                className="min-h-[120px] bg-gray-50 border border-dashed border-gray-200 rounded-xl p-2"
              >
                {col.items.length === 0 && (
                  <div className="text-xs text-gray-400 text-center py-8 pointer-events-none select-none">
                    Drag items here
                  </div>
                )}

                {col.items.map((item, index) => (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={() => handleDragStart(col.key, index)}
                    onDragOver={allowDrop}
                    onDrop={(e) => handleDropOnItem(e, col.key, index)}
                    onDragEnd={handleDragEnd}
                    className="flex items-center gap-2 px-2.5 py-2 mb-2 bg-white border border-gray-200 rounded-lg cursor-grab active:cursor-grabbing"
                  >
                    <span className="text-gray-400 text-sm select-none">⠿</span>

                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-gray-900 truncate">
                        {item.label}
                      </div>
                      <div className="text-xs text-gray-500 truncate">
                        {item.menuKey} · {item.navigation || "no route set"}
                      </div>
                    </div>

                    <button
                      onClick={() =>
                        setEditingItem({
                          ...item,
                          sectionId: item.sectionId ?? "",
                        })
                      }
                      className="p-1 text-gray-500 hover:text-gray-800"
                      title="Edit"
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      onClick={() => deleteItem(item)}
                      className="p-1 text-red-500 hover:text-red-700"
                      title="Delete"
                    >
                      <Trash2 size={13} />
                    </button>

                    <label className="inline-block">
                      <input
                        type="checkbox"
                        checked={item.status === "1"}
                        onChange={() => toggleStatus(item)}
                        className="hidden"
                      />
                      <span
                        className={`inline-flex w-8 h-4 rounded-full relative transition-colors ${
                          item.status === "1" ? "bg-green-600" : "bg-gray-300"
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${
                            item.status === "1"
                              ? "translate-x-4"
                              : "translate-x-0"
                          }`}
                        />
                      </span>
                    </label>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {editingItem && (
        <EditModal
          item={editingItem}
          sections={sections}
          onCancel={() => setEditingItem(null)}
          onSave={editingItem.isNew ? createMenu : saveEdit}
        />
      )}
    </div>
  );
}

function EditModal({ item, sections, onCancel, onSave }) {
  const [menuKey, setMenuKey] = useState(item.menuKey || "");
  const [iconName, setIconName] = useState(item.iconName || "");
  const [iconImage] = useState(item.iconImage || ""); // existing icon preview only — not resubmitted
  const [iconFile, setIconFile] = useState(null); // new file, if the user picked one
  const [label, setLabel] = useState(item.label || "");
  const [navigation, setNavigation] = useState(item.navigation || "");
  const [status, setStatus] = useState(item.status || "1");
  const [sectionId, setSectionId] = useState(item.sectionId ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Builds one multipart request carrying both the text fields and the
  // optional icon file — the server handles the upload itself (via its
  // uploadFile()/multer middleware) and stores just the filename. There is
  // no separate /upload-icon call: if iconFile is null, the server keeps
  // whatever icon is already saved.
  async function handleSave() {
    if (!menuKey.trim()) return setError("Menu key is required");
    if (!label.trim()) return setError("Label is required");
    if (!iconName.trim()) return setError("Icon name is required");
    if (!navigation.trim()) return setError("Navigation route is required");

    setSaving(true);
    setError("");
    try {
      const formData = new FormData();
      if (item.id) formData.append("id", item.id);
      formData.append("menuKey", menuKey.trim());
      formData.append("iconName", iconName.trim());
      formData.append("label", label.trim());
      formData.append("navigation", navigation.trim());
      formData.append("status", status);
      formData.append("sectionId", sectionId || "");
      if (iconFile) formData.append("icon", iconFile);

      await onSave(formData);
    } catch (err) {
      setError(err.message || "Failed to save");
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
          {item.isNew ? "Add Menu Item" : "Edit Menu Item"}
        </h3>

        {error && (
          <div className="bg-red-50 text-red-700 text-xs px-2.5 py-2 rounded-lg mb-3">
            {error}
          </div>
        )}

        <label className="text-xs text-gray-500 mt-2 block">Section</label>
        <select
          value={sectionId}
          onChange={(e) => setSectionId(e.target.value)}
          className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border bg-white"
        >
          <option value="">Unassigned</option>
          {sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>

        <label className="text-xs text-gray-500 mt-3 block">Menu Key</label>
        <input
          className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
          value={menuKey}
          onChange={(e) => setMenuKey(e.target.value)}
          placeholder="e.g. my-orders"
        />

        <label className="text-xs text-gray-500 mt-3 block">Icon Name</label>
        <input
          className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
          value={iconName}
          onChange={(e) => setIconName(e.target.value)}
          placeholder="e.g. user, gift, shopping-bag"
        />

        <label className="text-xs text-gray-500 mt-3 block">Icon Image</label>
        <input
          type="file"
          accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
          className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
          onChange={(e) => setIconFile(e.target.files?.[0] || null)}
        />
        {iconImage && (
          <div className="mt-2 flex items-center gap-3">
            <img
              src={iconImage}
              alt="Current icon"
              className="w-10 h-10 object-contain border border-gray-200 rounded-lg p-1"
            />
            <span className="text-xs text-gray-500">Current icon</span>
          </div>
        )}

        <label className="text-xs text-gray-500 mt-3 block">Label</label>
        <input
          className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="e.g. My Orders"
        />

        <label className="text-xs text-gray-500 mt-3 block">
          Navigation Route
        </label>
        <input
          className="w-full px-2.5 py-2 mt-1 border border-gray-300 rounded-lg text-sm box-border"
          value={navigation}
          onChange={(e) => setNavigation(e.target.value)}
          placeholder="e.g. /account"
        />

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
