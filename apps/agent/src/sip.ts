// Read the called and calling numbers from the SIP INVITE headers that OpenAI forwards.

export interface SipHeader {
  name: string;
  value: string;
}

/**
 * Custom header that the Twilio TwiML Bin should add with the number that was called:
 *   <Sip>sip:PROJECT_ID@sip.api.openai.com?X-Called-Number={{To}}</Sip>
 * With a TwiML Bin that dials OpenAI, the standard To header names OpenAI's SIP address,
 * not the Twilio number. Not yet confirmed on a real call (gate H1).
 */
export const CALLED_NUMBER_HEADER = "x-called-number";

function header(headers: readonly SipHeader[], name: string): string | undefined {
  return headers.find((h) => h.name.toLowerCase() === name)?.value;
}

/** Normalize to E.164 (+ and digits). Returns null if it does not look like a phone number. */
export function normalizeE164(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "");
  const plain = digits.replace(/\+/g, "");
  if (plain.length < 8 || plain.length > 15) return null;
  if (digits.startsWith("+")) return `+${plain}`;
  if (plain.length === 10) return `+1${plain}`; // US number without country code
  return `+${plain}`;
}

/** The user part of a SIP URI in a header value, e.g. '"Name" <sip:+1555...@host>;tag=x' → '+1555...'. */
export function sipUser(value: string): string | null {
  const match = value.match(/(?:sips?|tel):([^@;>]+)/i);
  try {
    return match?.[1] ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

/** The number that was called: the custom header first, then the To header's user part. */
export function calledNumber(headers: readonly SipHeader[]): string | null {
  const custom = header(headers, CALLED_NUMBER_HEADER);
  if (custom) {
    try {
      return normalizeE164(decodeURIComponent(custom));
    } catch {
      return null;
    }
  }
  const to = header(headers, "to");
  const user = to ? sipUser(to) : null;
  return user ? normalizeE164(user) : null;
}

/** Last 4 digits of the caller, e.g. '••••1234'. Full numbers are not stored before the privacy notice. */
export function maskedCaller(headers: readonly SipHeader[]): string | null {
  const from = header(headers, "from");
  const user = from ? sipUser(from) : null;
  const digits = user?.replace(/\D/g, "") ?? "";
  return digits.length >= 4 ? `••••${digits.slice(-4)}` : null;
}

/** The caller's full number, for the repeat-caller limit and setup tests (hashed in memory, never stored). */
export function callerNumber(headers: readonly SipHeader[]): string | null {
  const from = header(headers, "from");
  const user = from ? sipUser(from) : null;
  return user ? normalizeE164(user) : null;
}
