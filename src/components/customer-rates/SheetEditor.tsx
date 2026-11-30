"use client";
import { ceramicLaneTowns, ceramicTownInput } from "@/src/lib/ceramic-tiles/destinationTowns";
import { CustomerAdjustments } from "./CustomerAdjustments";
import { customerAdjustmentPending } from "@/src/lib/fuel/customerAdjustments";
import { useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { compositionProblem, DEFAULT_FUEL_COMPOSITION, pricingUnits, validDay, type AgreementType, type PricingUnit } from "@/convex/rateSheetFields";
import { ConfirmDialog } from "@/src/components/common/ConfirmDialog";
import { ModalShell } from "@/src/components/common/ModalShell";
import { customerMonthlyRates } from "@/src/lib/fuel/monthlyRates";
import { formatCurrency, formatRateMonth } from "@/src/pdf/formatters";
import { buildRateSheetData } from "@/src/pdf/rateSheetBuilder";
import { generateRateSheetPDF } from "@/src/pdf/rateSheetTemplate";
import type jsPDF from "jspdf";

/**
 * One customer, one table, one save action. Lanes have no separate row and rates are never a draft, so every row here is the live rate.
 *
 * `key` identifies the row on screen and is local only; `id` is the server's lane id, empty until the lane is first saved, when the server mints one. The two are kept apart so two brand new lanes cannot collide before they are saved.
 */
type Sheet = NonNullable<FunctionReturnType<typeof api.rateSheets.get>>;
type DraftLane = { key: string; id: string; loadingPoint: string; destination: string; pricingUnit: string; rate: string; date?: string; matchingTowns?: string };
export type { DraftLane };
const button = "rounded-lg border border-[var(--card-border)] px-4 py-2 text-sm hover:bg-[var(--card-bg)] disabled:opacity-40";
const input = "settings-input";
const nextRowKey = () => crypto.randomUUID();
/** Why a lane cannot be saved, or null when it is fine. Mirrors the server rule so an unfinished row is caught here instead of failing the whole save. */
export function laneProblem(lane: DraftLane): string | null {
  if (!lane.loadingPoint.trim() || !lane.destination.trim()) return "needs a loading point and a destination";
  // An empty rate field is a mistake, not a rate of zero: Number("") is 0, so without this a cleared field would quietly save as R 0.
  if (!lane.rate.trim() || !Number.isFinite(Number(lane.rate)) || Number(lane.rate) < 0) return "needs a rate of zero or more";
  if (lane.matchingTowns && (ceramicTownInput(lane.matchingTowns).length > 32 || lane.matchingTowns.split(/[,;|]/).some(town => town.trim() && (town.trim().length > 80 || !ceramicTownInput(town).length)))) return "needs up to 32 valid matching towns (80 characters each)";
  if (lane.date && !validDay(lane.date)) return "needs a valid effective date";
  return null;
}
/** Rounds the way the server does, so "1500.00" and 1500 are the same value to both sides. */
const round2 = (raw: string) => { const n = Number(raw.trim()); return Number.isFinite(n) ? Math.round((n + Number.EPSILON) * 100) / 100 : raw.trim(); };

/**
 * Why the added date is not usable yet, or null when it is. Only a sheet that has never been saved cares: once a date is locked the field is read only, so there is nothing left to check.
 */
export function addedDateProblem(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "Set the date these rates were added.";
  return validDay(value) ? null : "Enter a valid date.";
}
/** The stored date as a person would read it, falling back to what is actually stored if it is somehow unreadable. */
export function formatAddedDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric" })
    : iso;
}
/**
 * Everything the server compares when deciding whether a save changed anything, and nothing else. Lane ids are deliberately excluded: the server mints them itself, so including them would make a freshly saved sheet look edited.
 */
function formKey(form: { effectiveDate: string; notes: string; oldDiesel: string; newDiesel: string; agreementType?: string; fuelCompositionPercent?: string; lanes: { loadingPoint: string; destination: string; pricingUnit: string; rate: string; date?: string; matchingTowns?: string }[] }) {
  return JSON.stringify([form.effectiveDate, form.notes, round2(form.oldDiesel), round2(form.newDiesel),
    form.lanes.map(l => [l.loadingPoint.trim(), l.destination.trim(), l.pricingUnit, round2(l.rate), l.date ?? "", ceramicTownInput(l.matchingTowns ?? "")]), form.agreementType ?? "", form.fuelCompositionPercent === undefined ? "" : Number(form.fuelCompositionPercent)]);
}
export { formKey };

export function sheetErrorMessage(error: unknown, fallback = "Could not save."): string {
  if (error instanceof ConvexError) return typeof error.data === "string" ? error.data : fallback;
  return error instanceof Error ? error.message : fallback;
}

export function SheetEditor({ token, sheet, customer, customerName, onDeleted }: { token: string; sheet: Sheet; customer?: { _id?: string; name?: string; accountNumber?: string; contactPerson?: string; phone?: string; email?: string; address?: string; vatNumber?: string }; customerName: string; onDeleted: () => void }) {
  const save = useMutation(api.rateSheets.saveLanes);
  const deleteSheet = useMutation(api.rateSheets.deleteSheet);
  const [lanes, setLanes] = useState<DraftLane[]>(() => sheet.lanes.map(l => ({ key: l.id, id: l.id, loadingPoint: l.loadingPoint, destination: l.destination, pricingUnit: l.pricingUnit ?? "", rate: String(l.rate), date: l.date ?? "", matchingTowns: (l.destinationTowns ?? []).join(", ") })));
  const [agreement, setAgreement] = useState<AgreementType | "legacy">(sheet.agreementType ?? "legacy");
  const [percent, setPercent] = useState(String(sheet.fuelCompositionPercent ?? DEFAULT_FUEL_COMPOSITION));
  const [adjustmentBusy, setAdjustmentBusy] = useState(false);
  const customerNotices = useQuery(api.rateSheets.customerAdjustments, sheet.agreementType === "customer_notified" ? { token, customerId: sheet.customerId } : "skip");
  const notices = (customerNotices ?? []).filter(n => n.sheetId === sheet._id);
  const [revision, setRevision] = useState(sheet.revision);
  const agreementProblem = agreement === "fuel_linked" ? (!percent.trim() ? "Enter a fuel composition." : compositionProblem(Number(percent))) : null;
  const settings = { ...(agreement !== "legacy" ? { agreementType: agreement } : {}), ...(agreement !== "legacy" ? { fuelCompositionPercent: Number(percent) } : {}) };
  const [notes, setNotes] = useState(sheet.notes);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteWord, setDeleteWord] = useState("");
  const [deleting, setDeleting] = useState(false);
  // The name is the key: an empty customerName must not be satisfied by an empty field, or the gate would be open before the user typed anything.
  const deleteReady = customerName.trim().length > 0 && deleteWord.trim() === customerName.trim();
  /**
   * The date the rates count from. It is set by hand and every save re-sends it, so changing it and saving moves the whole sheet — there is no separate lock step.
   */
  const [addedDate, setAddedDate] = useState(sheet.effectiveDate ?? "");
  const dateProblem = addedDateProblem(addedDate);
  // A saved date is shown big and only opened for editing on demand; a sheet with no date yet goes straight to the field.
  const [adjustingDate, setAdjustingDate] = useState(false);
  const dateSaved = sheet.effectiveDate && !adjustingDate;
  const openDateEditor = () => { setNotice(""); setError(""); setAddedDate(sheet.effectiveDate ?? ""); setAdjustingDate(true); };
  const closeDateEditor = () => { setNotice(""); setError(""); setAddedDate(sheet.effectiveDate ?? ""); setAdjustingDate(false); };
  // Fuel is subscribed independently: saving a new fuel month updates every
  // customer's calculated rates without overwriting their starting figures.
  const fuel = useQuery(api.fuelPrices.list, token ? { token } : "skip");
  const oldDiesel = sheet.oldDieselPrice;
  const newDiesel = sheet.newDieselPrice;
  const carried = { effectiveDate: addedDate, oldDiesel: String(oldDiesel), newDiesel: String(newDiesel), agreementType: agreement === "legacy" ? undefined : agreement, fuelCompositionPercent: agreement === "legacy" ? undefined : percent };
  const projectionAgreement = { ...settings, sheetId: String(sheet._id), customerAdjustments: notices };
  const timeline = customerMonthlyRates(lanes.map(l => ({ id: l.id, rate: l.rate.trim() ? Number(l.rate) : NaN, date: l.date })), addedDate, fuel ?? [], projectionAgreement);
  /**
   * The PDF prints what is on screen, not what is stored: the reader can lay out a change, look at the printable sheet, and only then save it.
   */
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  // The doc itself is kept so Print can re-emit it with an auto-print stamp; the iframe copy stays clean.
  const pdfDocRef = useRef<jsPDF | null>(null);
  const generatePdf = () => {
    const doc = generateRateSheetPDF(buildRateSheetData(
      {
        ...projectionAgreement,
        effectiveDate: addedDate || undefined,
        notes,
        oldDieselPrice: oldDiesel,
        newDieselPrice: newDiesel,
        defaultPricingUnit: sheet.defaultPricingUnit,
        lanes: lanes.map((l, index) => ({
          id: l.id,
          loadingPoint: l.loadingPoint,
          destination: l.destination,
          pricingUnit: l.pricingUnit || undefined,
          rate: Number(l.rate) || 0,
          date: l.date || undefined,
          sortOrder: index,
        })),
      },
      customer ?? { name: customerName },
      fuel ?? [],
    ));
    pdfDocRef.current = doc;
    setPdfUrl(doc.output("bloburl") as unknown as string);
  };
  /**
   * Printing goes through the browser's own dialog: the doc is re-emitted with an auto-print stamp and opened fresh, which every browser honours — unlike calling print() on an iframe showing a PDF, which Chrome's viewer swallows.
   */
  const printPdf = () => {
    const doc = pdfDocRef.current;
    if (!doc) return;
    doc.autoPrint();
    window.open(doc.output("bloburl") as unknown as string, "_blank");
  };
  // The last state the server accepted, so a save with no real edit is recognised here and never sent.
  const [savedKey, setSavedKey] = useState(() => formKey({ ...carried, notes: sheet.notes,
    lanes: sheet.lanes.map(l => ({ loadingPoint: l.loadingPoint, destination: l.destination, pricingUnit: l.pricingUnit ?? "", rate: String(l.rate), date: l.date ?? "", matchingTowns: (l.destinationTowns ?? []).join(", ") })) }));
  const unitOptions = pricingUnits;
  const edit = (key: string, patch: Partial<DraftLane>) => { setNotice(""); setLanes(rows => rows.map(r => r.key === key ? { ...r, ...patch } : r)); };
  const problems = lanes.map((lane, index) => ({ index, problem: laneProblem(lane) })).filter(p => p.problem);
  const clean = formKey({ ...carried, notes, lanes }) === savedKey;
  const saveDisabled = busy || deleting || adjustmentBusy || clean || !!agreementProblem || problems.length > 0 || !!dateProblem || lanes.length === 0;

  async function saveSheet() {
    if (busy || deleting || adjustmentBusy) return;
    // Checked here so one unfinished row cannot take the rest of the table down with it.
    if (problems.length) { setSaved(""); setNotice(""); setError(`${problems.length} lane${problems.length === 1 ? "" : "s"} still to finish: ${problems.map(p => `row ${p.index + 1} ${p.problem}`).join("; ")}. Finish or remove ${problems.length === 1 ? "it" : "them"}, then save.`); return; }
    if (agreementProblem) { setError(agreementProblem); return; }
    if (dateProblem) { setSaved(""); setNotice(""); setError(dateProblem); return; }
    if (clean) { setError(""); setSaved(""); setNotice("No changes to save."); return; }
    setBusy(true); setError(""); setSaved(""); setNotice("");
    try {
      const request = { token, customerId: sheet.customerId, expectedRevision: revision, ...settings, effectiveDate: addedDate, notes, oldDieselPrice: oldDiesel, newDieselPrice: newDiesel,
        lanes: lanes.map((l, index) => ({ id: l.id, loadingPoint: l.loadingPoint, destination: l.destination, destinationTowns: ceramicTownInput(l.matchingTowns ?? ""), ...(l.pricingUnit ? { pricingUnit: l.pricingUnit } : {}), ...(l.date ? { date: l.date } : {}), rate: Number(l.rate), sortOrder: index })) };
      const saved = await save(request);
      setRevision(saved.revision);
      // The server mints the ids for newly added lanes and returns them in the order saved, so each row picks up its real id and later saves keep it.
      const accepted = saved.lanes.map((lane, index) => ({ key: lanes[index].key, id: lane.id, loadingPoint: lane.loadingPoint, destination: lane.destination, pricingUnit: lane.pricingUnit ?? "", rate: String(lane.rate), date: lane.date ?? "", matchingTowns: (lane.destinationTowns ?? []).join(", ") }));
      setLanes(accepted);
      // The date the server settled on, which trims and validates what was typed. Taking it rather than assuming keeps the field honest about what is stored.
      if (saved.effectiveDate) setAddedDate(saved.effectiveDate);
      // Back to the big display: the date is settled until the reader asks to move it again.
      setAdjustingDate(false);
      setSavedKey(formKey({ ...carried, effectiveDate: saved.effectiveDate, notes, lanes: accepted }));
      setSaved("Saved. These rates are live.");
    } catch (e) {
      // The server is the authority on "nothing changed". If it says so, that is not a failure worth shouting about.
      if (e instanceof Error && e.message.startsWith("Nothing changed")) { setError(""); setSaved(""); setNotice("No changes to save."); return; }
      setError(sheetErrorMessage(e));
    } finally { setBusy(false); }
  }
  return <div className="space-y-6">
    <PlannerTariffs token={token} sheet={{ ...sheet, revision }} hasUnsavedRates={!clean || adjustmentBusy} />
    <fieldset disabled={busy || deleting || adjustmentBusy} className="contents">
    <section className="glass-card rounded-xl p-5 space-y-3" aria-label="Customer agreement">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Customer agreement</h2>
        <button type="button" className="min-h-11 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={saveDisabled} onClick={() => void saveSheet()}>{busy ? "Saving…" : "Save agreement & rates"}</button>
      </div>
      <p className="text-xs text-[var(--nav-text-color)]">Saves the agreement, starting rates, effective dates and notes together. {clean ? "No unsaved changes." : "You have unsaved changes."}</p>
      {saved && clean && <p role="status" className="text-emerald-600 dark:text-emerald-400 text-sm">{saved}</p>}
      {notice && <p role="status" className="text-sm text-[var(--nav-text-color)]">{notice}</p>}
      {error && <p role="alert" className="text-red-500 text-sm">{error}</p>}
      <label className="block text-sm">Rate agreement
        <select className={`${input} w-full mt-1`} value={agreement} onChange={e => { setAgreement(e.target.value as AgreementType | "legacy"); if (!percent.trim() || compositionProblem(Number(percent))) setPercent(String(DEFAULT_FUEL_COMPOSITION)); setNotice(""); }}>
          {!sheet.agreementType && <option value="legacy">Recorded fuel composition (existing calculation)</option>}
          <option value="fuel_linked">Fuel-linked rates</option><option value="fixed">Fixed-rate agreement</option><option value="customer_notified">Customer-supplied adjustments</option>
        </select>
      </label>
      {agreement === "fuel_linked" && <label className="block text-sm">Customer fuel composition (%)
        <input className={`${input} w-full mt-1`} type="number" min="0" max="100" step="any" value={percent} onChange={e => setPercent(e.target.value)} aria-invalid={!!agreementProblem} />
        <span className="block mt-1 text-xs text-[var(--nav-text-color)]">Default 45%. Applies to this customer&apos;s later fuel changes; zero is allowed.</span>
      </label>}
      {agreementProblem && <p role="alert" className="text-red-500 text-sm">{agreementProblem}</p>}
      <p className="text-sm text-[var(--nav-text-color)]">{agreement === "customer_notified" ? "Company fuel updates leave this customer unchanged. Save dated percentages and exact customer prices below." : agreement === "fixed" ? "Rates stay fixed regardless of diesel movements. Changing the agreed rate creates a historical tariff record." : agreement === "legacy" ? "Existing calculations and dates are preserved. Choose fuel-linked or fixed rates to activate individual lane dates." : "Fuel changes compound from each lane's effective date, rounded to cents as before."}</p>
    </section>
    <section className="glass-card rounded-xl p-5 space-y-3">
      <h2 className="font-semibold">{agreement === "customer_notified" ? "Customer-approved monthly rates" : "Automatic monthly rates"}</h2>
      <p className="text-sm text-[var(--nav-text-color)]">Enter agreed starting rates. Leave a lane date blank to use the customer date below. Months before each effective month stay blank.</p>
      <p className="font-semibold">{timeline.months.map(formatRateMonth).join(" / ")}</p>
      {agreement === "customer_notified" ? <p className="text-sm text-[var(--nav-text-color)]">Customer-supplied adjustments only. {customerAdjustmentPending(agreement, fuel?.at(-1)?.effectiveDate, notices.filter(n => n.effectiveDate.slice(0,7) <= (fuel?.at(-1)?.effectiveDate.slice(0,7) ?? "9999-12")).at(-1)?.effectiveDate) ? "Awaiting this month’s customer update; previous approved rates remain in use." : "Approved notices determine these tariffs; company fuel changes do not apply."}</p> : agreement === "fixed" ? <p className="text-sm text-[var(--nav-text-color)]">Fixed-rate agreement: no fuel adjustments apply.</p> : fuel === undefined ? <p>Loading fuel prices…</p> : timeline.problem ? <p role="alert" className="text-amber-500">{timeline.problem}</p> : <p className="text-sm text-[var(--nav-text-color)]">Calculated through {formatAddedDate(fuel.at(-1)?.effectiveDate ?? addedDate)}. Save a new price in Fuel Compositions to update all customer monthly rates.</p>}
    </section>
    {agreement === "customer_notified" && (sheet.agreementType !== "customer_notified" ? <p className="text-sm text-amber-500">Click Save agreement & rates above to enable customer-supplied updates.</p> : customerNotices === undefined ? <p>Loading customer notices…</p> : <CustomerAdjustments sheet={sheet} token={token} notices={notices} defaultDate={fuel?.at(-1)?.effectiveDate ?? addedDate} revision={revision} disabled={!clean} onSaved={setRevision} onBusyChange={setAdjustmentBusy} />)}
    <section className="glass-card rounded-xl p-5 space-y-2">
      <h2 className="font-semibold">Customer effective date</h2>
      {dateSaved
        ? <>
          <p className="text-2xl sm:text-3xl font-black tabular-nums leading-none">{formatAddedDate(sheet.effectiveDate!)}</p>
          <p className="text-xs text-[var(--nav-text-color)]">The starting rates already include fuel changes up to this day.</p>
          <div><button className={button} onClick={openDateEditor}>Adjust date</button></div>
        </>
        : <label className="block text-sm">
          <span className="font-medium">Date these rates were added</span>
          <input
            type="date"
            className={`${input} w-full mt-1`}
            value={addedDate}
            onChange={e => { setNotice(""); setAddedDate(e.target.value); }}
            aria-invalid={!!dateProblem}
            aria-describedby={dateProblem ? "added-date-error" : "added-date-hint"}
          />
          {dateProblem
            ? <span id="added-date-error" className="mt-1 block text-xs text-red-500">{dateProblem}</span>
            : <span id="added-date-hint" className="mt-1 block text-xs text-[var(--nav-text-color)]">Choose the date the starting rates apply from. Later fuel changes are calculated from this date.</span>}
          {sheet.effectiveDate
            ? <div className="mt-2"><button className={button} onClick={closeDateEditor} disabled={busy}>Cancel</button></div>
            : null}
        </label>}
    </section>
    <section className="glass-card rounded-xl p-5 space-y-4">
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead><tr><th className="p-2">Loading point</th><th className="p-2">Destination</th><th className="p-2">Unit</th><th className="p-2">Starting rate</th><th className="p-2">Lane effective date</th>{timeline.months.map((month, index) => <th key={index} className="p-2 whitespace-nowrap">{formatRateMonth(month)}</th>)}<th /></tr></thead>
          <tbody>{lanes.map((lane, index) => {
            const problem = laneProblem(lane);
            return <tr key={lane.key} className={problem ? "bg-red-500/10" : undefined}>
            <td className="p-1"><input aria-label={`Row ${index + 1} loading point`} aria-invalid={!!problem} className={`${input} w-full`} value={lane.loadingPoint} onChange={e => edit(lane.key, { loadingPoint: e.target.value })} /></td>
            <td className="p-1"><input aria-label={`Row ${index + 1} destination`} aria-invalid={!!problem} className={`${input} w-full`} value={lane.destination} onChange={e => edit(lane.key, { destination: e.target.value })} /><details className="mt-1 text-xs"><summary className="cursor-pointer text-[#0891B2]">Billing towns{lane.matchingTowns ? " (mapped)" : " (automatic)"}</summary><label className="mt-2 block">Towns covered by this agreed tariff<input aria-label={`Row ${index + 1} billing towns`} className={`${input} mt-1 w-full min-w-48`} value={lane.matchingTowns ?? ""} placeholder={ceramicLaneTowns(lane.destination).join(", ")} onChange={e => edit(lane.key, { matchingTowns: e.target.value })} /></label><p className="mt-1 text-[var(--nav-text-color)]">Separate towns with commas. Leave blank to use the tariff name. Map only towns covered by the agreement; the printed destination stays unchanged.</p></details></td>
            <td className="p-1"><select className={`${input} w-24`} value={lane.pricingUnit} onChange={e => edit(lane.key, { pricingUnit: e.target.value })}><option value="">Default</option>{unitOptions.map(u => <option key={u} value={u}>{u}</option>)}</select></td>
            <td className="p-1"><input type="number" min="0" step="0.01" className={`${input} w-32`} value={lane.rate} onChange={e => edit(lane.key, { rate: e.target.value })} /></td>
            <td className="p-1"><input aria-label={`Row ${index + 1} effective date`} type="date" className={`${input} w-40`} value={lane.date ?? ""} disabled={agreement === "legacy"} title={agreement === "legacy" ? "Choose a customer agreement to activate individual dates" : `Blank uses ${addedDate || "the customer date"}`} onChange={e => edit(lane.key, { date: e.target.value })} /></td>
            {timeline.rates[index].map((rate, column) => <td key={column} className="p-2 whitespace-nowrap tabular-nums">{rate === null ? "" : formatCurrency(rate)}</td>)}
            <td className="p-1 flex gap-1">
              <button className={button} disabled={index === 0} onClick={() => setLanes(rows => { const next = [...rows]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })} aria-label="Move up">↑</button>
              <button className={button} disabled={index === lanes.length - 1} onClick={() => setLanes(rows => { const next = [...rows]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; return next; })} aria-label="Move down">↓</button>
              <button className={button} onClick={() => setLanes(rows => rows.filter(r => r.key !== lane.key))}>Remove</button>
            </td>
          </tr>})}</tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className={button} onClick={() => setLanes(rows => [...rows, { key: nextRowKey(), id: "", loadingPoint: "", destination: "", pricingUnit: "", rate: "0" }])}>Add lane</button>
        <button className="rounded-lg px-4 py-2 bg-cyan-600 text-white disabled:opacity-50" disabled={saveDisabled} onClick={saveSheet}>{busy ? "Saving…" : "Save rates"}</button>
        <button className={button} disabled={!!agreementProblem || problems.length > 0 || !!dateProblem || fuel === undefined || !!timeline.problem || lanes.length === 0} onClick={generatePdf} title={timeline.problem ?? (problems.length ? "Finish every lane first" : "Open the printable rate sheet")}>View PDF</button>
      </div>
    </section>
    <section className="glass-card rounded-xl p-5 space-y-3">
      <h2 className="font-semibold">Notes on this sheet</h2>
      <textarea className={`${input} w-full h-24`} value={notes} onChange={e => { setNotice(""); setNotes(e.target.value); }} placeholder="Anything the customer should read on the PDF." />
      <p className="text-xs text-[var(--nav-text-color)]">Notes save with the rates. Press Save rates to save notes and rates together. Every save keeps a historical tariff record.</p>
    </section>
    <section className="glass-card rounded-xl p-5 space-y-3 border border-red-500/30">
      <h2 className="font-semibold text-red-500">Remove these rates</h2>
      <p className="text-sm text-[var(--nav-text-color)]">Removes the live rate sheet for {customerName}. Historical tariff records and the customer are retained. A new sheet can be started afterwards.</p>
      <button className="rounded-lg px-4 py-2 text-sm border border-red-500/50 text-red-500 hover:bg-red-500/10 disabled:opacity-40" onClick={() => { setDeleteWord(""); setError(""); setConfirmDelete(true); }}>Delete rate sheet…</button>
    </section>
    </fieldset>
    <ConfirmDialog
      open={confirmDelete}
      title={`Delete the rate sheet for ${customerName}?`}
      message={`The live card is removed. Historical tariff records are retained.\n\nType "${customerName}" to confirm.`}
      confirmLabel="Delete rate sheet"
      variant="danger"
      loading={deleting}
      confirmDisabled={!deleteReady}
      autoFocus
      onConfirm={async () => {
        // The typed name is the real gate, here and on the server; the disabled button is only the visible half of it.
        if (!deleteReady) { setError(`Type "${customerName}" exactly to delete this rate sheet.`); return; }
        setDeleting(true); setError("");
        try {
          await deleteSheet({ token, customerId: sheet.customerId, confirmName: deleteWord, expectedRevision: revision });
          setConfirmDelete(false);
          onDeleted();
        } catch (err) {
          // The dialog stays open so the reason sits next to the field the user still has to fix.
          setError(sheetErrorMessage(err, "Could not delete the rate sheet."));
        } finally { setDeleting(false); }
      }}
      onCancel={() => { if (!deleting) { setConfirmDelete(false); setError(""); } }}
    >
      {/* Inside the dialog, not after it: the backdrop is fixed over the page, so a field rendered outside is invisible and unreachable. */}
      <input aria-label={`Type ${customerName} to confirm`} className={`${input} w-full`} placeholder={customerName} value={deleteWord} onChange={e => setDeleteWord(e.target.value)} disabled={deleting} />
      <p className="text-xs text-[var(--nav-text-color)] mt-1">{deleteReady ? "This matches the customer's name. The delete button is now live." : "Type the customer's name exactly to enable the delete button."}</p>
      {error && <p role="alert" className="text-red-500 text-sm mt-1">{error}</p>}
    </ConfirmDialog>
    <ModalShell open={!!pdfUrl} onClose={() => setPdfUrl(null)} portal className="max-w-4xl w-full">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold">Rate sheet for {customerName}</h3>
          <div className="flex gap-2">
            <button className={button} onClick={printPdf}>Print</button>
            <a className={button} href={pdfUrl ?? "#"} download={`rate-sheet-${customerName.toLowerCase().replace(/\\s+/g, "-")}.pdf`}>Download</a>
            <button className={button} onClick={() => setPdfUrl(null)}>Close</button>
          </div>
        </div>
        {pdfUrl && <iframe src={pdfUrl} title={`Rate sheet PDF for ${customerName}`} className="w-full h-[70vh] rounded-lg border border-[var(--card-border)]" />}
      </div>
    </ModalShell>
  </div>;
}

function PlannerTariffs({ token, sheet, hasUnsavedRates }: { token: string; sheet: Sheet; hasUnsavedRates: boolean }) {
  const settings = useQuery(api.rateSheets.plannerSettings, { token, customerId: sheet.customerId });
  if (settings === undefined) return null;
  return <PlannerTariffSettings token={token} sheet={sheet} settings={settings} hasUnsavedRates={hasUnsavedRates} />;
}

function PlannerTariffSettings({ token, sheet, settings, hasUnsavedRates }: {
  token: string; sheet: Sheet; settings: FunctionReturnType<typeof api.rateSheets.plannerSettings>; hasUnsavedRates: boolean;
}) {
  const publish = useMutation(api.rateSheets.publishPlannerTariffs);
  const saveDefaults = useMutation(api.rateSheets.savePlannerDefaults);
  const [effectiveDate, setEffectiveDate] = useState("");
  const [origin, setOrigin] = useState(settings.defaults?.origin ?? "");
  const [aliases, setAliases] = useState(settings.aliases.join(", "));
  const [quantity, setQuantity] = useState(String(settings.defaults?.fullLoadQuantity ?? ""));
  const [unit, setUnit] = useState<PricingUnit | "">(settings.defaults?.fullLoadUnit ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const date = effectiveDate || sheet.effectiveDate || "";

  async function run(operation: () => Promise<unknown>, success: string) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await operation();
      setMessage(success);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not save the Planner pricing settings.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="glass-card rounded-xl p-5 space-y-3">
    <h2 className="font-semibold">Daily Planner pricing</h2>
    <p className="text-sm">Publish the saved lanes for the date they take effect. Publishing again for the same date updates future quotes and keeps the earlier version in history.</p>
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm">Tariff effective date
        <input className={input} type="date" value={date} onChange={event => setEffectiveDate(event.target.value)} />
      </label>
      <button className={button} disabled={busy || hasUnsavedRates || !validDay(date) || !sheet.lanes.length}
        onClick={() => void run(() => publish({ token, customerId: sheet.customerId, effectiveDate: date, revision: sheet.revision }), `Tariffs published from ${date}.`)}>
        Publish to Planner
      </button>
    </div>
    {hasUnsavedRates && <p className="text-sm">Save your rate-sheet changes before publishing.</p>}
    {settings.versions.length > 0 && <details className="text-sm">
      <summary>Recent tariff versions</summary>
      <ul className="mt-2 space-y-1">{settings.versions.map(version => <li key={version.id}>
        Effective {version.date} · {version.laneCount} lanes · Published {new Date(version.publishedAt).toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg" })}
      </li>)}</ul>
    </details>}
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 text-sm">Default pickup
        <input className={input} value={origin} onChange={event => setOrigin(event.target.value)} />
      </label>
      <label className="grid gap-1 text-sm">Customer aliases (comma-separated)
        <input className={input} value={aliases} onChange={event => setAliases(event.target.value)} />
      </label>
      <label className="grid gap-1 text-sm">Full-load quantity
        <input className={input} type="number" min="0" step="any" value={quantity} onChange={event => setQuantity(event.target.value)} />
      </label>
      <label className="grid gap-1 text-sm">Full-load unit
        <select className={input} value={unit} onChange={event => setUnit(event.target.value as PricingUnit | "")}>
          <option value="">Choose unit</option>
          {pricingUnits.filter(option => option !== "full").map(option => <option key={option}>{option}</option>)}
        </select>
      </label>
    </div>
    <button className={button} disabled={busy} onClick={() => void run(() => saveDefaults({
      token, customerId: sheet.customerId, origin, aliases: aliases.split(","),
      fullLoadQuantity: quantity.trim() ? Number(quantity) : undefined, fullLoadUnit: unit || undefined,
    }), "Planner defaults saved.")}>Save defaults</button>
    {message && <p role="status" className="text-sm">{message}</p>}
    {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
  </section>;
}
