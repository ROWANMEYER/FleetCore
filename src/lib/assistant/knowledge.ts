/** Operational definitions only. Live records and calculations come from tools. */
export const KNOWLEDGE_VERSION = "2026-11-30.1";
export const operationalKnowledge = {
  version: KNOWLEDGE_VERSION,
  sourceOfTruth: "This FleetCore backend. Never infer missing records, assignments, rates or balances.",
  planner: "Daily routes contain loads; Board loads have a separate allocation lifecycle. Existing route locks, invoices and duplicate checks control edits.",
  fleet: "Current truck/trailer pairing is trucks.currentTrailerId, not swap history. A driver on a previous route is not a permanent truck assignment. Availability is a dated selection, not an inferred absence.",
  pricing: "Resolve an active customer or saved alias. Quote published Planner tariffs on the load date, including dated fuel/customer adjustments. Full-load quantities require explicit customer defaults. Missing tariffs or quantities require clarification.",
  ceramics: "Use the dedicated shipment workflow, not generic load capture. It applies dated highest eligible Standard/SP tariffs, town-based pickups, destination coverage and separate local transport. Main Planner loads are TRANSVAAL; local report legs are GEORGE to GEORGE. Shipment lookup exposes dispatch facts only; shared dispatcher pricing is separate from region-scoped financial reports.",
  finance: "Route turnover and invoice snapshots exist. Payment allocations, bank reconciliation and debt balances are not implemented; do not claim them.",
  dieseltrack: "A separate app reads FleetCore fleet identities. Consumption and fuel logs live there and are not available to this agent.",
  permissions: "Read tools use the operator session and configured backend identity. Tools cannot choose a backend or supply an identity. Save, edit, allocate, delete and email are unavailable as model tools.",
} as const;
