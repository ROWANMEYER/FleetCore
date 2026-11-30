"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { Region } from "@/src/lib/regions";

type Range = { startDate: string; endDate: string };
const button = "min-h-10 rounded-lg border border-[var(--card-border)] px-3 text-sm disabled:opacity-50";
const field = "min-h-10 min-w-0 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-2 text-sm";

export default function AssistantOfficeReports({ token, region, range, onBack }: {
  token: string; region: Region; range: Range; onBack: () => void;
}) {
  const overview = useQuery(api.assistantReports.list, { token, region });
  const [dates, setDates] = useState(range);
  const [recipientIds, setRecipientIds] = useState<Id<"recipients">[]>([]);
  const [selected, setSelected] = useState<Id<"assistantReports"> | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const preview = useQuery(api.assistantReports.preview, selected ? { token, id: selected } : "skip");
  const prepare = useMutation(api.assistantReports.prepare);
  const approve = useMutation(api.assistantReports.approve);

  async function perform(operation: () => Promise<void>) {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await operation();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The report action could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="min-h-0 space-y-3 overflow-y-auto overscroll-contain" aria-label="Office reports">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">Office reports</h3>
      <button type="button" className={button} onClick={onBack}>Back to conversation</button>
    </div>
    {selected ? <>
      <button type="button" className={button} onClick={() => { setSelected(null); setNotice(""); setError(""); }}>Back to reports</button>
      {preview ? <>
        <div className="space-y-1 text-sm">
          <p className="font-semibold">{preview.subject}</p>
          <p className="break-words">To {preview.recipients.join(", ")}</p>
          <p>{preview.rowCount} completed or locked loads · {preview.status === "sent" ? "Accepted by email provider" : preview.status}</p>
          {preview.providerId && <p className="break-all text-xs">Provider reference {preview.providerId}</p>}
        </div>
        <iframe sandbox="" title="Office email preview" srcDoc={preview.html} className="h-52 w-full rounded-lg border border-[var(--card-border)] bg-white" />
        {(preview.status === "draft" || preview.status === "failed" || preview.status === "sending" || preview.status === "queued") && (
          <button type="button" className={button} disabled={busy || !preview.deliveryEnabled}
            onClick={() => void perform(async () => {
              const queued = await approve({ token, id: selected });
              setNotice(queued ? "Approval recorded. Check the report status for the provider result." : "This report already has a send in progress or on record.");
            })}>
            {preview.status === "draft" ? "Approve and send" : "Retry this approved report"}
          </button>
        )}
        {!preview.deliveryEnabled && <p role="status" className="text-sm">Email delivery is disabled for this pilot. This preview is saved for review.</p>}
        {preview.error && <p role="alert" className="text-sm text-red-500">{preview.error}</p>}
      </> : <p className="text-sm">Loading preview…</p>}
    </> : <>
      <p className="text-sm">Prepare a preview of completed or locked loads, then review it before approving the send.</p>
      <form className="space-y-3" onSubmit={event => {
        event.preventDefault();
        void perform(async () => setSelected(await prepare({ token, region, ...dates, recipientIds })));
      }}>
        <div className="grid grid-cols-2 gap-2">
          <label className="grid min-w-0 gap-1 text-sm">From
            <input type="date" required className={field} value={dates.startDate} onChange={event => setDates({ ...dates, startDate: event.target.value })} />
          </label>
          <label className="grid min-w-0 gap-1 text-sm">Through
            <input type="date" required className={field} min={dates.startDate} value={dates.endDate} onChange={event => setDates({ ...dates, endDate: event.target.value })} />
          </label>
        </div>
        <fieldset className="max-h-32 space-y-1 overflow-auto text-sm">
          <legend className="font-medium">Saved recipients</legend>
          {!overview?.recipients.length && <p>{overview ? "No saved recipients are available." : "Loading recipients…"}</p>}
          {overview?.recipients.map(recipient => <label key={recipient._id} className="flex items-start gap-2 break-all">
            <input type="checkbox" className="mt-1" checked={recipientIds.includes(recipient._id)}
              onChange={event => setRecipientIds(previous => event.target.checked ? [...previous, recipient._id] : previous.filter(id => id !== recipient._id))} />
            {recipient.name} · {recipient.email}
          </label>)}
        </fieldset>
        <button type="submit" className={button} disabled={busy || recipientIds.length === 0}>Prepare preview</button>
      </form>
      {!!overview?.reports.length && <div className="space-y-1">
        <h4 className="text-sm font-semibold">Recent reports</h4>
        {overview.reports.map(report => <button key={report._id} type="button" onClick={() => setSelected(report._id)}
          className="block text-left text-sm underline">
          {report.startDate}{report.startDate === report.endDate ? "" : ` to ${report.endDate}`} · {report.status}
        </button>)}
      </div>}
    </>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
  </section>;
}
