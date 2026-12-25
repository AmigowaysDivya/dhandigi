import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { QRCodeCanvas } from "qrcode.react";
import { GetbaseUrl_Url } from "../../../api/Urls";

// ==========================================
// CONSTANTS + HELPERS
// ==========================================

const inputCls =
  "w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-700/10 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";
const labelCls = "block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5";

const MAX_LOGO_CHARS = 70000; // must stay under the server limit (90000)
const QR_SIZE = 1024; // drawn big so the downloaded PNG prints sharp
const LOGO_SIZE = 220;

const count = (n) => Number(n || 0).toLocaleString("en-IN");

// Shrinks the chosen image to a small square PNG so it is safe to store and send as JSON
function fileToLogo(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      reject(new Error("Please choose a PNG, JPG or WEBP image"));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Could not read the image"));
      img.onload = () => {
        for (const size of [256, 192, 128, 96]) {
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          const scale = Math.min(size / img.width, size / img.height);
          const w = img.width * scale;
          const h = img.height * scale;
          ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
          const out = canvas.toDataURL("image/png");
          if (out.length <= MAX_LOGO_CHARS) {
            resolve(out);
            return;
          }
        }
        reject(new Error("Logo is too detailed. Use a simpler image."));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// ==========================================
// PAGE
// ==========================================

export default function AppQrCode({ settings, refreshSettings }) {
  const navigate = useNavigate();
  const qrRef = useRef(null);
  const fileRef = useRef(null);

  const [playStoreUrl, setPlayStoreUrl] = useState("");
  const [appStoreUrl, setAppStoreUrl] = useState("");
  const [logo, setLogo] = useState(null); // data URL or null
  const [saving, setSaving] = useState(false);

  // The QR always points to this one link. The server decides where to send the phone.
  const scanUrl = GetbaseUrl_Url("app-download");
  const isLocal = /localhost|127\.0\.0\.1|192\.168\./.test(scanUrl);
  const hasSavedLinks = !!(settings?.playStoreUrl || settings?.appStoreUrl);

  useEffect(() => {
    if (!settings) return;
    setPlayStoreUrl(settings.playStoreUrl || "");
    setAppStoreUrl(settings.appStoreUrl || "");
    setLogo(settings.logo || null);
  }, [settings]);

  const handleLogoChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setLogo(await fileToLogo(file));
    } catch (err) {
      toast.error(err.message || "Could not use this image");
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();

    if (!playStoreUrl.trim() && !appStoreUrl.trim()) {
      toast.error("Add at least one store link");
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    try {
      setSaving(true);
      const response = await fetch(GetbaseUrl_Url("site-settings/app-qr/save"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          playStoreUrl: playStoreUrl.trim(),
          appStoreUrl: appStoreUrl.trim(),
          logo: logo || "", // "" removes the logo
        }),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to save");
      }
      toast.success(result.message || "Saved");
      refreshSettings?.();
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const downloadPng = () => {
    const qr = qrRef.current;
    if (!qr) return;

    const pad = 80; // white border so scanners can read it
    const out = document.createElement("canvas");
    out.width = qr.width + pad * 2;
    out.height = qr.height + pad * 2;
    const ctx = out.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(qr, pad, pad);

    const a = document.createElement("a");
    a.href = out.toDataURL("image/png");
    a.download = "app-download-qr.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(scanUrl);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy");
    }
  };

  const totalScans = (settings?.iosScans || 0) + (settings?.androidScans || 0) + (settings?.otherScans || 0);

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
      {/* ---------- FORM ---------- */}
      <form onSubmit={handleSave} className="space-y-5">
        <div>
          <h2 className="text-lg font-bold text-green-800 dark:text-green-300">App Download QR Code</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Add your store links and a logo. When someone scans the QR, iPhones open the App Store and Android phones open
            the Play Store.
          </p>
        </div>

        <div>
          <label className={labelCls}>Google Play Store link</label>
          <input
            className={inputCls}
            value={playStoreUrl}
            onChange={(e) => setPlayStoreUrl(e.target.value)}
            placeholder="https://play.google.com/store/apps/details?id=com.your.app"
          />
        </div>

        <div>
          <label className={labelCls}>Apple App Store link</label>
          <input
            className={inputCls}
            value={appStoreUrl}
            onChange={(e) => setAppStoreUrl(e.target.value)}
            placeholder="https://apps.apple.com/app/id1234567890"
          />
        </div>

        <div>
          <label className={labelCls}>Logo (shown in the middle of the QR)</label>
          <div className="flex items-center gap-4">
            <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50 dark:border-slate-600 dark:bg-slate-800">
              {logo ? (
                <img src={logo} alt="Logo" className="h-full w-full object-contain" />
              ) : (
                <span className="text-xs text-slate-400">No logo</span>
              )}
            </div>

            <div className="flex flex-col items-start gap-2">
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoChange} className="hidden" />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="h-9 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {logo ? "Change logo" : "Upload logo"}
              </button>
              {logo && (
                <button type="button" onClick={() => setLogo(null)} className="text-sm font-medium text-red-500 hover:text-red-700">
                  Remove logo
                </button>
              )}
              <p className="text-xs text-slate-500">PNG, JPG or WEBP. A square logo works best.</p>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="h-10 rounded-lg bg-green-800 px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {saving ? "Saving..." : "Save"}
        </button>

        {/* stats */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <p className="mb-2 font-medium">Scans</p>
          <div className="grid grid-cols-4 gap-2 text-center">
            <div>
              <p className="text-lg font-bold">{count(totalScans)}</p>
              <p className="text-xs text-slate-500">Total</p>
            </div>
            <div>
              <p className="text-lg font-bold">{count(settings?.androidScans)}</p>
              <p className="text-xs text-slate-500">Android</p>
            </div>
            <div>
              <p className="text-lg font-bold">{count(settings?.iosScans)}</p>
              <p className="text-xs text-slate-500">iPhone</p>
            </div>
            <div>
              <p className="text-lg font-bold">{count(settings?.otherScans)}</p>
              <p className="text-xs text-slate-500">Other</p>
            </div>
          </div>
        </div>
      </form>

      {/* ---------- QR PREVIEW ---------- */}
      <div className="flex flex-col items-center gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <QRCodeCanvas
            ref={qrRef}
            value={scanUrl}
            size={QR_SIZE}
            level="H"
            bgColor="#ffffff"
            fgColor="#000000"
            style={{ width: 280, height: 280 }}
            imageSettings={
              logo
                ? { src: logo, height: LOGO_SIZE, width: LOGO_SIZE, excavate: true }
                : undefined
            }
          />
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={downloadPng}
            className="h-10 rounded-lg bg-green-800 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-green-700"
          >
            Download QR (PNG)
          </button>
          <button
            type="button"
            onClick={copyLink}
            className="h-10 rounded-lg border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Copy link
          </button>
          <a
            href={scanUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-10 items-center rounded-lg border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Test link
          </a>
        </div>

        <p className="max-w-sm break-all text-center text-xs text-slate-500">{scanUrl}</p>

        {!hasSavedLinks && (
          <p className="max-w-sm rounded-lg bg-amber-50 px-4 py-2 text-center text-xs text-amber-700">
            Save your store links first. Until then, scanning shows an empty download page.
          </p>
        )}
        {isLocal && (
          <p className="max-w-sm rounded-lg bg-amber-50 px-4 py-2 text-center text-xs text-amber-700">
            This link points to a local address, so a phone cannot open it. Use the QR from your live website.
          </p>
        )}
        <p className="max-w-sm text-center text-xs text-slate-500">
          The QR never changes. You can update the store links or logo later and the printed QR keeps working.
        </p>
      </div>
    </div>
  );
}