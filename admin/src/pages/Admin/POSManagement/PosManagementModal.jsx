import { useEffect, useRef, useState } from "react";
import {
  X,
  Building2,
  CreditCard,
  Upload,
  Trash2,
  ImageIcon,
  Loader2,
  CheckCircle2,
  AlertTriangle,
   QrCode, 
} from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

// ─── tiny helpers ────────────────────────────────────────────────────────────
const inputCls =
  "h-10 w-full rounded-xl border border-gray-200 bg-gray-50/80 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-green-600/30 focus:border-green-600 focus:bg-white transition";

const labelCls = "block mb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-500";

function Field({ label, required, error, children }) {
  return (
    <div>
      <label className={labelCls}>
        {label}
        {required && <span className="ml-0.5 text-red-500">*</span>}
      </label>
      {children}
      {error && (
        <p className="mt-1 flex items-center gap-1 text-[11px] text-red-500">
          <AlertTriangle size={11} /> {error}
        </p>
      )}
    </div>
  );
}

// ─── Image preview tile ───────────────────────────────────────────────────────
function ImageTile({ src, name, onRemove }) {
  return (
    <div className="group relative overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
      <img
        src={src}
        alt={name}
        className="h-24 w-full object-cover"
      />
      <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100">
        <button
          type="button"
          onClick={onRemove}
          className="rounded-lg bg-red-500 p-1.5 text-white shadow"
        >
          <Trash2 size={14} />
        </button>
      </div>
      <p className="truncate px-2 py-1 text-[10px] text-gray-500">{name}</p>
    </div>
  );
}

// ─── Drag-and-drop image upload zone ─────────────────────────────────────────
function ImageUploadZone({ images, onChange }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const addFiles = (files) => {
    const valid = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (!valid.length) return toast.error("Only image files are allowed.");
    const next = [
      ...images,
      ...valid.map((f) => ({ file: f, preview: URL.createObjectURL(f), name: f.name })),
    ];
    onChange(next);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    addFiles(e.dataTransfer.files);
  };

  const removeImage = (index) => {
    const next = images.filter((_, i) => i !== index);
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {/* Drop zone */}
      <div
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
          dragging
            ? "border-green-500 bg-green-50"
            : "border-gray-200 bg-gray-50 hover:border-green-400 hover:bg-green-50/40"
        }`}
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-green-100 text-green-700">
          <Upload size={18} />
        </div>
        <div>
          <p className="text-sm font-semibold text-gray-700">
            Drag & drop images here
          </p>
          <p className="text-xs text-gray-400">or click to browse · PNG, JPG, WEBP</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => addFiles(e.target.files)}
        />
      </div>

      {/* Preview grid */}
      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {images.map((img, i) => (
            <ImageTile
              key={i}
              src={img.preview || img.url}
              name={img.name || `Image ${i + 1}`}
              onRemove={() => removeImage(i)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function QrUploadZone({ value, onChange }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const handleFile = (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Only image files are allowed.");
      return;
    }
    onChange(file);
  };

  return (
    <div>
      {value ? (
        <div className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50/50 p-3">
          <img
            src={URL.createObjectURL(value)}
            alt="UPI QR Preview"
            className="h-20 w-20 rounded-lg border border-green-200 object-contain bg-white"
          />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-green-800">QR selected</p>
            <p className="mt-0.5 text-[11px] text-gray-500 break-all">{value.name}</p>
            <button
              type="button"
              onClick={() => onChange(null)}
              className="mt-2 flex items-center gap-1 text-[11px] font-medium text-red-500 hover:text-red-600"
            >
              <Trash2 size={11} /> Remove
            </button>
          </div>
        </div>
      ) : (
        <div
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files[0]); }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
            dragging
              ? "border-green-500 bg-green-50"
              : "border-gray-200 bg-gray-50 hover:border-green-400 hover:bg-green-50/40"
          }`}
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-100 text-purple-600">
            <QrCode size={18} />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-700">Upload UPI QR Code</p>
            <p className="text-xs text-gray-400">Drag & drop or click to browse · PNG, JPG</p>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFile(e.target.files[0])}
          />
        </div>
      )}
    </div>
  );
}

// ─── Main Modal ───────────────────────────────────────────────────────────────
export default function PosManagementModal({ open, onClose, isEdit, data, onSuccess }) {
  const [form, setForm] = useState({
    bankAccount: "",
    bankName: "",
    accountNumber: "",
    ifscCode: "",
    accountType: "current",
    hasMachine: null, // null = not chosen yet
    posMachineName: "",
    machineId: "",
  });
  const [images, setImages] = useState([]);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [upiQrFile, setUpiQrFile] = useState(null);

  // Populate form in edit mode
  useEffect(() => {
    if (isEdit && data) {
      setForm({
        bankAccount: data.bankAccount || data.posMachineName || "",
        bankName: data.bankName || data.connectedBankAccount || "",
        accountNumber: data.accountNumber || "",
        ifscCode: data.ifscCode || "",
        accountType: data.accountType || "current",
        hasMachine: data.hasMachine ?? (data.machineId ? true : null),
        posMachineName: data.posMachineName || "",
        machineId: data.machineId || "",
        upiQrImage: data.upiQrImage || null,  // ← add this
      });
      // existing images
      if (Array.isArray(data.images)) {
        setImages(data.images.map((url) => ({ url, preview: url, name: url.split("/").pop() })));
      }
    } else {
      setForm({
        bankAccount: "", bankName: "", accountNumber: "", ifscCode: "",
        accountType: "current", hasMachine: null, posMachineName: "", machineId: "",
      });
      setImages([]);
    }
    setErrors({});
  }, [open, isEdit, data]);

  const set = (patch) => {
    setForm((prev) => ({ ...prev, ...patch }));
    // clear related errors
    Object.keys(patch).forEach((k) => {
      if (errors[k]) setErrors((e) => { const n = { ...e }; delete n[k]; return n; });
    });
  };

  const validate = () => {
    const e = {};
    if (!form.bankAccount.trim()) e.bankAccount = "Bank account label is required";
    if (!form.bankName.trim()) e.bankName = "Bank name is required";
    if (!form.accountNumber.trim()) e.accountNumber = "Account number is required";
    if (!form.ifscCode.trim()) e.ifscCode = "IFSC code is required";
    if (form.hasMachine === null) e.hasMachine = "Please select yes or no";
    if (form.hasMachine === true) {
      if (!form.posMachineName.trim()) e.posMachineName = "Machine name is required";
      if (!form.machineId.trim()) e.machineId = "Machine ID is required";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    const token = localStorage.getItem("token");
    if (!token) { toast.error("Session expired."); return; }

    setSubmitting(true);
    try {
      // Build FormData to support image upload
      const fd = new FormData();
      fd.append("bankAccount", form.bankAccount.trim());
      fd.append("bankName", form.bankName.trim());
      fd.append("accountNumber", form.accountNumber.trim());
      fd.append("ifscCode", form.ifscCode.trim());
      fd.append("accountType", form.accountType);
      fd.append("hasMachine", form.hasMachine ? "true" : "false");
      if (form.hasMachine) {
        fd.append("posMachineName", form.posMachineName.trim());
        fd.append("machineId", form.machineId.trim());
      }
      if (upiQrFile) {
  fd.append("upiQrImage", upiQrFile);  // single file
} else if (form.upiQrImage) {
  fd.append("existingUpiQr", form.upiQrImage); // keep existing URL
}
      // append new image files
      images.forEach((img) => {
        if (img.file) fd.append("images", img.file);
      });
      // existing image URLs (already uploaded)
      const existingUrls = images.filter((img) => !img.file).map((img) => img.url);
      fd.append("existingImages", JSON.stringify(existingUrls));

      if (isEdit) fd.append("id", data.id);

      const endpoint = isEdit
        ? `pos-management/update/${data.id}`
        : "pos-management/create";

      const response = await fetch(GetbaseUrl_Url(endpoint), {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Request failed");
      if (!result.success) throw new Error(result.message || "Request failed");

      toast.success(result.message || (isEdit ? "Updated successfully." : "Created successfully."));
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error(err.message || "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-gray-100">

        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-green-50 text-green-800 border border-green-100">
              <Building2 size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900">
                {isEdit ? "Edit Bank Account" : "Add Bank Account"}
              </h3>
              <p className="text-[11px] text-gray-400">
                {isEdit ? "Update bank account details" : "Enter bank details and optional POS machine"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">

          {/* ── SECTION 1: Bank Account ── */}
          <div>
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-green-800 text-[11px] font-bold text-white">1</div>
              <h4 className="text-sm font-bold text-gray-800">Bank Account Details</h4>
            </div>

            <div className="space-y-3">
              <Field label="Account Label / Nick Name" required error={errors.bankAccount}>
                <input
                  className={inputCls}
                  value={form.bankAccount}
                  onChange={(e) => set({ bankAccount: e.target.value })}
                  placeholder="e.g. Main Current Account"
                />
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Bank Name" required error={errors.bankName}>
                  <input
                    className={inputCls}
                    value={form.bankName}
                    onChange={(e) => set({ bankName: e.target.value })}
                    placeholder="e.g. HDFC Bank"
                  />
                </Field>

                <Field label="Account Type">
                  <select
                    className={inputCls}
                    value={form.accountType}
                    onChange={(e) => set({ accountType: e.target.value })}
                  >
                    <option value="current">Current</option>
                    <option value="savings">Savings</option>
                    <option value="overdraft">Overdraft</option>
                  </select>
                </Field>
              </div>

             <div className="grid grid-cols-2 gap-3">
  <Field label="Account Number" required error={errors.accountNumber}>
    <input
      className={inputCls}
      value={form.accountNumber}
      onChange={(e) => set({ accountNumber: e.target.value })}
      placeholder="Enter account number"
      type="text"
      inputMode="numeric"
    />
  </Field>
  <Field label="IFSC Code" required error={errors.ifscCode}>
    <input
      className={`${inputCls} uppercase`}
      value={form.ifscCode}
      onChange={(e) => set({ ifscCode: e.target.value.toUpperCase() })}
      placeholder="e.g. HDFC0001234"
      maxLength={11}
    />
  </Field>
</div>
            </div>
          </div>

          {/* ── SECTION 2: Has Machine? ── */}
          <div>
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-green-800 text-[11px] font-bold text-white">2</div>
              <h4 className="text-sm font-bold text-gray-800">POS Machine</h4>
            </div>

            <Field label="Do you have a POS machine linked to this account?" required error={errors.hasMachine}>
              <div className="mt-1 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => set({ hasMachine: true })}
                  className={`flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-semibold transition ${
                    form.hasMachine === true
                      ? "border-green-600 bg-green-50 text-green-800"
                      : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
                  }`}
                >
                  {form.hasMachine === true && <CheckCircle2 size={15} className="text-green-600" />}
                  ✅ Yes, I have a machine
                </button>
                <button
                  type="button"
                  onClick={() => set({ hasMachine: false, posMachineName: "", machineId: "" })}
                  className={`flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-semibold transition ${
                    form.hasMachine === false
                      ? "border-red-400 bg-red-50 text-red-700"
                      : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
                  }`}
                >
                  {form.hasMachine === false && <X size={15} className="text-red-500" />}
                  ❌ No machine
                </button>
              </div>
            </Field>
          </div>

          {/* ── SECTION 3: Machine Details (only if hasMachine = true) ── */}
          {form.hasMachine === true && (
            <div className="rounded-xl border border-green-100 bg-green-50/40 p-4 space-y-4">
              <div className="flex items-center gap-2">
                <CreditCard size={15} className="text-green-700" />
                <h4 className="text-sm font-bold text-green-800">Machine Details</h4>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Machine Name" required error={errors.posMachineName}>
                  <input
                    className={inputCls}
                    value={form.posMachineName}
                    onChange={(e) => set({ posMachineName: e.target.value })}
                    placeholder="e.g. POS Terminal 1"
                  />
                </Field>

                <Field label="Machine ID" required error={errors.machineId}>
                  <input
                    className={inputCls}
                    value={form.machineId}
                    onChange={(e) => set({ machineId: e.target.value })}
                    placeholder="e.g. TID12345"
                  />
                </Field>
              </div>

              {/* ── SECTION 4: Image Upload ── */}
              <div>
                <label className={labelCls}>
                  <ImageIcon size={11} className="mr-1 inline" />
                  Images (optional)
                </label>
                <ImageUploadZone images={images} onChange={setImages} />
              </div>
            </div>
          )}
          {/* ── SECTION 3: UPI QR (always shown, optional) ── */}
<div>
  <div className="mb-4 flex items-center gap-2">
    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-green-800 text-[11px] font-bold text-white">3</div>
    <h4 className="text-sm font-bold text-gray-800">UPI QR Code</h4>
    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-400">Optional</span>
  </div>

  {/* Show existing QR preview if available */}
  {form.upiQrImage && typeof form.upiQrImage === "string" && (
    <div className="mb-3 flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
      <img
        src={form.upiQrImage}
        alt="UPI QR"
        className="h-20 w-20 rounded-lg border border-gray-200 object-contain bg-white"
      />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-gray-700">Current QR Code</p>
        <p className="mt-0.5 text-[11px] text-gray-400 break-all">{form.upiQrImage.split("/").pop()}</p>
        <button
          type="button"
          onClick={() => set({ upiQrImage: null })}
          className="mt-2 flex items-center gap-1 text-[11px] font-medium text-red-500 hover:text-red-600"
        >
          <Trash2 size={11} /> Remove QR
        </button>
      </div>
    </div>
  )}

  {/* Upload new QR */}
  {!form.upiQrImage && (
    <QrUploadZone
      value={upiQrFile}
      onChange={(file) => {
        setUpiQrFile(file);
        if (file) set({ upiQrImage: null }); // clear existing when new selected
      }}
    />
  )}
</div>

        </div>

        {/* Footer */}
        <div className="shrink-0 flex gap-3 border-t border-gray-100 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm font-semibold text-gray-600 transition hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-green-800 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-green-900 disabled:opacity-60"
          >
            {submitting ? (
              <><Loader2 size={15} className="animate-spin" /> Saving…</>
            ) : (
              <><CheckCircle2 size={15} /> {isEdit ? "Update Account" : "Save Account"}</>
            )}
          </button>
        </div>

      </div>
    </div>
  );
}