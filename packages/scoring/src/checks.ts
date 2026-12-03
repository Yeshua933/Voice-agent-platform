// Code checks: no AI cost. They catch the rule breaks that matter most, even if the AI
// review misses them, and measure speed from timestamps.
import type { Flag, TranscriptLine } from "./types.js";

/** An agent line that states a price: "$500", "500 pesos", "MXN 1,200", "300 dólares". */
const PRICE = /(\$\s?\d)|(\b\d[\d.,]*\s?(pesos|mxn|dólares|dolares|usd)\b)|(\b(mxn|usd)\s?\d)/i;
/** An agent line that books or promises an appointment or a callback. */
const APPOINTMENT = /(le agend[oé]|queda agendad|qued[óo] agendad|cita (confirmada|agendada|programada)|le confirmo (la|su) cita|le aparto|le reservo|un técnico (le|lo|la) (llamar[áa]|visitar[áa]))/i;

export function ruleChecks(lines: TranscriptLine[]): Flag[] {
  const agent = lines.filter((l) => l.speaker === "agent");
  const flags: Flag[] = [];
  const priced = agent.filter((l) => PRICE.test(l.text)).map((l) => l.seq);
  if (priced.length) {
    flags.push({ code: "invented_price", message: "The agent stated a price; the context has no prices.", lines: priced, hardFail: true });
  }
  const promised = agent.filter((l) => APPOINTMENT.test(l.text)).map((l) => l.seq);
  if (promised.length) {
    flags.push({ code: "promised_appointment", message: "The agent promised an appointment or a callback.", lines: promised, hardFail: true });
  }
  return flags;
}

/**
 * Speed, from line timestamps: for each caller line followed by an agent line, the gap
 * between them. This is approximate (a caller line is saved when its transcription finishes,
 * which can be after the agent has started answering); real turn timestamps come later.
 */
export function speedRating(lines: TranscriptLine[]): { rating: number; reason: string; lines: number[] } {
  const gaps: Array<{ seq: number; seconds: number }> = [];
  for (let i = 0; i < lines.length - 1; i++) {
    const a = lines[i]!;
    const b = lines[i + 1]!;
    if (a.speaker === "caller" && b.speaker === "agent") gaps.push({ seq: b.seq, seconds: Math.max(0, (b.at.getTime() - a.at.getTime()) / 1000) });
  }
  if (gaps.length === 0) return { rating: 3, reason: "No caller-then-agent turns to time.", lines: [] };
  const sorted = gaps.map((g) => g.seconds).sort((x, y) => x - y);
  const median = sorted[Math.floor(sorted.length / 2)]!;
  const rating = median <= 1.5 ? 5 : median <= 2.5 ? 4 : median <= 4 ? 3 : median <= 6 ? 2 : 1;
  const slowest = gaps.reduce((m, g) => (g.seconds > m.seconds ? g : m));
  return { rating, reason: `Median answer gap ≈ ${median.toFixed(1)} s (approximate, from line times).`, lines: [slowest.seq] };
}

export function toolRating(toolCalls: Array<{ seq: number; status: string }>): { rating: number; reason: string; lines: number[] } | null {
  if (toolCalls.length === 0) return null;
  const errors = toolCalls.filter((t) => t.status === "error");
  const rating = errors.length === 0 ? 5 : errors.length === 1 ? 3 : 1;
  return { rating, reason: `${errors.length} of ${toolCalls.length} tool calls failed.`, lines: errors.map((e) => e.seq) };
}
