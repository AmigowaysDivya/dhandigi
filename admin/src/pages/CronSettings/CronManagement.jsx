import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState, useCallback } from "react";
import { GetbaseUrl_Url } from "../../api/Urls"; // <-- adjust this path to where your file lives

// Adjust to your app's API client / auth
const headers = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});
const api = async (path, opts = {}, query) => {
  const res = await fetch(GetbaseUrl_Url(path.replace(/^\//, ""), query), { headers: headers(), ...opts });
  const json = await res.json();
  if (!res.ok || json.success === false) throw new Error(json.error || "Request failed");
  return json;
};

const fmt = (d) => formatSystemDate(d, "—");

const badge = {
  SUCCESS: "bg-green-100 text-green-700",
  FAILED: "bg-red-100 text-red-700",
  SKIPPED: "bg-yellow-100 text-yellow-700",
  PARTIAL: "bg-orange-100 text-orange-700",
  STOPPED: "bg-gray-200 text-gray-700",
  RESUMED: "bg-blue-100 text-blue-700",
  MANUAL_RUN: "bg-purple-100 text-purple-700",
};
const Pill = ({ children, cls }) => (
  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${cls}`}>{children}</span>
);

export default function CronManagement() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [stopTarget, setStopTarget] = useState(null); // job being stopped
  const [reason, setReason] = useState("");
  const [logJob, setLogJob] = useState(null);
  const [logs, setLogs] = useState([]);

  const load = useCallback(async () => {
    try {
      setJobs((await api("/admin/crons")).data);
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 15000); // auto-refresh
    return () => clearInterval(t);
  }, [load]);

  const act = async (fn) => {
    try { await fn(); await load(); } catch (e) { alert(e.message); }
  };

  const confirmStop = () =>
    act(async () => {
      await api(`/admin/crons/${stopTarget.key}/stop`, { method: "POST", body: JSON.stringify({ reason }) });
      setStopTarget(null);
      setReason("");
    });

  const openLogs = async (job) => {
    setLogJob(job);
    setLogs((await api(`/admin/crons/${job.key}/logs`, {}, { limit: 50 })).data);
  };

  if (loading) return <div className="p-6">Loading crons…</div>;

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-xl font-semibold">Cron Jobs</h1>
          <p className="text-sm text-gray-500">Start, stop and monitor scheduled jobs (IST)</p>
        </div>
        <button onClick={load} className="px-3 py-1.5 border rounded text-sm">Refresh</button>
      </div>

      {error && <div className="mb-3 p-2 bg-red-50 text-red-700 text-sm rounded">{error}</div>}

      <div className="overflow-x-auto border rounded-lg">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-600">
            <tr>
              {["Cron", "Type", "Schedule", "Path", "Status", "Last run", "Next run", "Actions"].map((h) => (
                <th key={h} className="px-3 py-2 font-medium whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.key} className="border-t align-top">
                <td className="px-3 py-2">
                  <div className="font-medium">{j.name}</div>
                  <div className="text-xs text-gray-500">{j.key}</div>
                  {j.description && <div className="text-xs text-gray-400 max-w-xs">{j.description}</div>}
                </td>
                <td className="px-3 py-2">
                  <div>{j.type}</div>
                  <div className="text-xs text-gray-500">{j.category}</div>
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  <code className="bg-gray-100 px-1 rounded">{j.schedule}</code>
                  <div className="text-xs text-gray-500">{j.timezone}</div>
                </td>
                <td className="px-3 py-2"><code className="text-xs break-all">{j.filePath}</code></td>
                <td className="px-3 py-2">
                  {j.isRunning ? <Pill cls="bg-blue-100 text-blue-700">RUNNING</Pill>
                    : j.isEnabled ? <Pill cls="bg-green-100 text-green-700">ACTIVE</Pill>
                    : <Pill cls="bg-red-100 text-red-700">STOPPED</Pill>}
                  {!j.isEnabled && (
                    <div className="text-xs text-red-600 mt-1 max-w-xs">
                      <b>Reason:</b> {j.stopReason}
                      <div className="text-gray-500">by {j.stoppedBy} · {fmt(j.stoppedAt)}</div>
                    </div>
                  )}
                </td>
                <td className="px-3 py-2">
                  <div>{fmt(j.lastRunAt)}</div>
                  {j.lastStatus && <Pill cls={badge[j.lastStatus]}>{j.lastStatus}</Pill>}
                  {j.lastDurationMs != null && <span className="text-xs text-gray-500 ml-1">{j.lastDurationMs}ms</span>}
                  {j.lastError && <div className="text-xs text-red-600 max-w-xs truncate" title={j.lastError}>{j.lastError}</div>}
                  {j.lastCheckedAt && (!j.lastRunAt || Math.abs(new Date(j.lastCheckedAt) - new Date(j.lastRunAt)) > 2000) && (
                    <div className="text-xs text-gray-500 mt-1">Last check: {fmt(j.lastCheckedAt)}</div>
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">{j.isEnabled ? fmt(j.nextRunAt) : "—"}</td>
                <td className="px-3 py-2 whitespace-nowrap space-x-1">
                  {j.isEnabled ? (
                    <button onClick={() => setStopTarget(j)} className="px-2 py-1 rounded bg-red-600 text-white text-xs">Stop</button>
                  ) : (
                    <button onClick={() => act(() => api(`/admin/crons/${j.key}/start`, { method: "POST" }))}
                      className="px-2 py-1 rounded bg-green-600 text-white text-xs">Start</button>
                  )}
                  <button disabled={j.isRunning}
                    onClick={() => confirm(`Run "${j.name}" now?`) && act(() => api(`/admin/crons/${j.key}/run`, { method: "POST" }))}
                    className="px-2 py-1 rounded border text-xs disabled:opacity-50">Run now</button>
                  <button onClick={() => openLogs(j)} className="px-2 py-1 rounded border text-xs">Logs</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Stop modal */}
      {stopTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-5 w-full max-w-md">
            <h2 className="font-semibold mb-1">Stop “{stopTarget.name}”?</h2>
            <p className="text-sm text-gray-500 mb-3">This cron won't run until it is started again. A reason is required.</p>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3}
              placeholder="e.g. Rate API is down, fixing the interest calculation…"
              className="w-full border rounded p-2 text-sm" />
            <div className="flex justify-end gap-2 mt-3">
              <button onClick={() => { setStopTarget(null); setReason(""); }} className="px-3 py-1.5 border rounded text-sm">Cancel</button>
              <button disabled={!reason.trim()} onClick={confirmStop}
                className="px-3 py-1.5 bg-red-600 text-white rounded text-sm disabled:opacity-50">Stop cron</button>
            </div>
          </div>
        </div>
      )}

      {/* Logs drawer */}
      {logJob && (
        <div className="fixed inset-0 bg-black/40 flex justify-end z-50" onClick={() => setLogJob(null)}>
          <div className="bg-white w-full max-w-xl h-full overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-3">
              <h2 className="font-semibold">Logs — {logJob.name}</h2>
              <button onClick={() => setLogJob(null)}>✕</button>
            </div>
            {logs.length === 0 && <p className="text-sm text-gray-500">No logs yet.</p>}
            <ul className="space-y-2">
              {logs.map((l) => (
                <li key={l.id} className="border rounded p-2 text-sm">
                  <div className="flex justify-between">
                    <Pill cls={badge[l.event] || "bg-gray-100"}>{l.event}</Pill>
                    <span className="text-xs text-gray-500">{fmt(l.createdAt)}</span>
                  </div>
                  {l.reason && <div className="mt-1"><b>Reason:</b> {l.reason}</div>}
                  {l.message && <div className="mt-1 text-gray-700 break-words">{l.message}</div>}
                  <div className="text-xs text-gray-500 mt-1">
                    by {l.triggeredBy}{l.durationMs != null && ` · ${l.durationMs}ms`}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}