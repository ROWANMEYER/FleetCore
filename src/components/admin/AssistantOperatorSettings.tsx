"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";

type Operator = FunctionReturnType<typeof api.assistantOperators.list>[number];

export function AssistantOperatorSettings({ token }: { token: string }) {
  const [open, setOpen] = useState(false);
  const operators = useQuery(api.assistantOperators.list, open ? { token } : "skip");
  return <details className="glass-card mb-4 rounded-xl p-4" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold">Capture Assistant operators</summary>
    {open && <div className="mt-3 space-y-3">
      <p className="text-sm">Enable Capture Assistant per account. Limits and usage totals follow South African calendar dates.</p>
      {!operators && <p className="text-sm">Loading operators…</p>}
      {operators?.map(operator => <OperatorRow key={`${operator.userId}:${operator.enabled}:${operator.monthlyTurnLimit ?? ""}`} operator={operator} token={token} />)}
    </div>}
  </details>;
}

function OperatorRow({ operator, token }: { operator: Operator; token: string }) {
  const configure = useMutation(api.assistantOperators.configure);
  const [enabled, setEnabled] = useState(operator.enabled);
  const [limit, setLimit] = useState(String(operator.monthlyTurnLimit ?? ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const unchanged = enabled === operator.enabled && limit === String(operator.monthlyTurnLimit ?? "");
  return <form className="space-y-2 rounded-lg border border-[var(--card-border)] p-3" onSubmit={async event => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await configure({ token, userId: operator.userId, enabled, monthlyTurnLimit: limit ? Number(limit) : undefined });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not save assistant settings.");
    } finally {
      setBusy(false);
    }
  }}>
    <h3 className="break-all text-sm font-semibold">{operator.email}</h3>
    <div className="grid gap-1 text-sm sm:grid-cols-2">
      <p>Today · {operator.day.turns} instructions · {operator.day.captures} saves · {operator.day.reports} reports</p>
      <p>This month · {operator.month.turns} instructions · {operator.month.captures} saves · {operator.month.reports} reports</p>
    </div>
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <label className="flex min-h-10 items-center gap-2"><input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} />Enable Capture Assistant</label>
      <label className="grid gap-1">Monthly instruction limit
        <input type="number" min={1} max={100000} step={1} value={limit} placeholder="Unlimited" className="settings-input max-w-36" onChange={event => setLimit(event.target.value)} />
      </label>
      <button type="submit" disabled={busy || unchanged} className="min-h-10 rounded-lg border border-[var(--card-border)] px-3 disabled:opacity-50">
        {busy ? "Saving…" : "Save settings"}
      </button>
    </div>
    {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
  </form>;
}
