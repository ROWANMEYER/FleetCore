export const voiceToolNames = ["prepare_load", "prepare_office_report", "find_customers", "find_fleet", "get_planner_loads", "quote_load", "get_ceramic_shipment"] as const;
export type VoiceTool = typeof voiceToolNames[number];
export function isVoiceToolName(value: unknown): value is VoiceTool {
  return typeof value === "string" && voiceToolNames.some(name => name === value);
}
