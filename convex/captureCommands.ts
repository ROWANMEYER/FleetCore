import { validDay } from "./rateSheetFields";

const unitNames: Record<string, string> = {
  bag: "bags", bags: "bags", ton: "tons", tons: "tons", tonne: "tons", tonnes: "tons",
  pallet: "pallets", pallets: "pallets", bale: "bales", bales: "bales",
};
const quantityPattern = /\b(\d+(?:[.,]\d+)?)\s*(bags?|ton(?:ne)?s?|pallets?|bales?)\b/i;
const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function captureDate(now: number, phrase = "today") {
  const today = new Date(now + 2 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const day = phrase.toLowerCase().trim();
  if (validDay(day)) return day;
  if (day === "today") return today;
  const date = new Date(today);
  const weekday = weekdays.indexOf(day.replace(/^last\s+/, ""));
  if (day === "yesterday") date.setUTCDate(date.getUTCDate() - 1);
  else if (weekday >= 0) date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() - weekday + 7) % 7 || 7));
  else return null;
  return date.toISOString().slice(0, 10);
}

export type LoadDetails = {
  truck?: string; driver?: string; client?: string; origin?: string; destination?: string;
  quantity?: string; quantityType?: string; fullLoad?: boolean;
};

export type OfficeTopic = "revenue" | "loads" | "pricing" | "unreported" | "trucks";

export function officeCommand(text: string, now: number, currentDate: string) {
  const input = text.toLowerCase().trim();
  const isRequest = /^(?:please\s+)?(?:prepare|draft|show|check|which|what|how many|turnover|revenue|report|email|send|list|allocate)\b/.test(input);
  if (!isRequest) return null;
  if (/^(?:please\s+)?send\b/.test(input) && /\b(?:email|report|office)\b/.test(input)) return { kind: "send" } as const;
  if (/\b(?:ceramics?|shipments?)\b/.test(input)) return { kind: "shipments" } as const;
  const topics: Array<[RegExp, OfficeTopic | "report" | "mine"]> = [
    [/\b(?:unreported|uncommunicated|unsent|not (?:been )?(?:communicated|sent|reported))\b/, "unreported"],
    [/\b(?:tariffs?|pricing|missing rates?)\b/, "pricing"],
    [/\b(?:turnover|revenue)\b/, "revenue"],
    [/\btrucks?\b/, "trucks"],
    [/\b(?:report|office|email)\b/, "report"],
    [/\b(?:i (?:have )?captured|have i captured|did i capture|my captures)\b/, "mine"],
    [/\bloads?\b/, "loads"],
  ];
  const topic = topics.find(([pattern]) => pattern.test(input))?.[1];
  if (!topic) return null;
  const days = input.match(/\blast (\d+|two|three|seven) days?\b/);
  if (days) {
    const count = { two: 2, three: 3, seven: 7 }[days[1]] ?? Number(days[1]);
    if (!Number.isInteger(count) || count < 1 || count > 31) return { kind: "invalid" } as const;
    const endDate = captureDate(now, "yesterday")!;
    const startDate = new Date(Date.parse(endDate) - (count - 1) * 86_400_000).toISOString().slice(0, 10);
    return { kind: "office", topic, range: { startDate, endDate } } as const;
  }
  const phrases = input.match(/\b(?:\d{4}-\d{2}-\d{2}|today|yesterday|(?:last )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/g) ?? [];
  const dates = phrases.map(phrase => captureDate(now, phrase));
  if (dates.length > 2 || dates.some(date => date === null)) return { kind: "invalid" } as const;
  const startDate = dates[0] ?? currentDate;
  const endDate = dates[1] ?? startDate;
  if (startDate > endDate || Date.parse(endDate) - Date.parse(startDate) > 30 * 86_400_000) return { kind: "invalid" } as const;
  return { kind: "office", topic, range: { startDate, endDate } } as const;
}

export function parseCapture(message: string, now: number) {
  const text = message.trim().replace(/[.!?]+$/, "");
  const datePhrase = text.match(/^(?:.*\b(?:captur(?:e|ing)|set date to|date)\s+)?(yesterday|today|(?:last )?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|\d{4}-\d{2}-\d{2})(?:(?:['’]s)?\s*loads?)?$/i);
  if (datePhrase) return { kind: "date", date: captureDate(now, datePhrase[1]) } as const;
  if (/^(?:undo|undo last(?: change| load)?)$/i.test(text)) return { kind: "undo" } as const;
  if (/^(?:drafts|show drafts|status|summary)$/i.test(text)) return { kind: "status" } as const;
  if (/^new load$/i.test(text)) return { kind: "new" } as const;
  if (/^(?:retry|retry draft|check draft again)$/i.test(text)) return { kind: "retry" } as const;
  const resume = text.match(/^resume draft (\d+)$/i);
  if (resume) return { kind: "resume", number: Number(resume[1]) } as const;
  const discard = text.match(/^discard draft (\d+)$/i);
  if (discard) return { kind: "discard", number: Number(discard[1]) } as const;
  const correction = text.match(/^(?:actually[, ]+)?(?:change|correct|update)(?:\s+(?:that|it|quantity|the quantity))?\s+to\s+(\d+(?:[.,]\d+)?)(?:\s+(\w+))?$/i);
  if (correction) return { kind: "quantity", quantity: correction[1].replace(",", "."), unit: correction[2] && unitNames[correction[2].toLowerCase()], invalidUnit: !!correction[2] && !unitNames[correction[2].toLowerCase()] } as const;

  const hold = /\b(?:do not|don['’]t|never|wait|hold off|cancel)\b/i.test(text);
  if (hold || /[\r\n;]/.test(text) || !/^(?:(?:next\s+)?truck\s|(?:driver|driven by|customer|from|to)\s|(?:a\s+)?full load\b|\d)/i.test(text)) {
    return { kind: "unknown" } as const;
  }
  const details: LoadDetails = {};
  const truck = text.match(/\btruck\s+([a-z0-9-]+)\b/i);
  const quantity = text.match(quantityPattern);
  const driver = text.match(/\b(?:driver\s+|driven by\s+)([^,]+?)(?=,|\s+(?:from|to)\s|$)/i);
  const origin = text.match(/\bfrom\s+([^,]+?)(?=,|\s+to\s|$)/i);
  const destination = text.match(/\bto\s+([^,]+?)(?=,|\s+(?:driver|driven by)\b|$)/i);
  const namedClient = text.match(/^customer\s+([^,]+)$/i);
  if (truck) details.truck = truck[1];
  if (driver) details.driver = driver[1].trim();
  if (origin) details.origin = origin[1].trim();
  if (destination) details.destination = destination[1].trim();
  if (quantity) {
    details.quantity = quantity[1].replace(",", ".");
    details.quantityType = unitNames[quantity[2].toLowerCase()];
    details.fullLoad = false;
  } else if (/\bfull load\b/i.test(text)) details.fullLoad = true;
  if (namedClient) details.client = namedClient[1].trim();
  if (truck) {
    const afterTruck = text.slice((truck.index ?? 0) + truck[0].length).replace(/^[,\s]+/, "");
    const customer = afterTruck.split(/,|\s+(?=\d+(?:[.,]\d+)?\s|full load\b|from\s|to\s|driver\s|driven by\s)/i)[0].replace(/^customer\s+/i, "").trim();
    if (customer && !/^(?:\d|full load\b|from\b|to\b|driver\b|driven by\b)/i.test(customer)) details.client = customer;
  }
  return Object.keys(details).length ? { kind: "load", details } as const : { kind: "unknown" } as const;
}
