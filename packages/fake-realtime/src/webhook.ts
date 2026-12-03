// A signed realtime.call.incoming webhook, as OpenAI sends it (Standard Webhooks signature,
// which the OpenAI SDK's webhooks.unwrap() verifies). Use a made-up secret in tests.
import { createHmac, randomUUID } from "node:crypto";

export interface IncomingCall {
  callId: string;
  /** The number that was called (E.164). Sent as the X-Called-Number SIP header. */
  to: string;
  /** The caller (E.164). */
  from: string;
}

export function signedIncomingCall(secret: string, call: IncomingCall): { body: string; headers: Record<string, string> } {
  if (!secret.startsWith("whsec_")) throw new Error("The webhook secret must start with whsec_");
  const body = JSON.stringify({
    id: `evt_${randomUUID().replaceAll("-", "")}`,
    object: "event",
    type: "realtime.call.incoming",
    created_at: Math.floor(Date.now() / 1000),
    data: {
      call_id: call.callId,
      sip_headers: [
        { name: "From", value: `"Test caller" <sip:${call.from}@test.invalid>;tag=1` },
        { name: "To", value: "<sip:proj_test@sip.api.openai.com>" },
        { name: "X-Called-Number", value: call.to },
      ],
    },
  });
  const id = `msg_${randomUUID()}`;
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const key = Buffer.from(secret.slice("whsec_".length), "base64");
  const signature = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
  return {
    body,
    headers: { "content-type": "application/json", "webhook-id": id, "webhook-timestamp": timestamp, "webhook-signature": `v1,${signature}` },
  };
}

export async function sendIncomingCall(url: string, secret: string, call: IncomingCall): Promise<{ status: number; text: string }> {
  const { body, headers } = signedIncomingCall(secret, call);
  const res = await fetch(url, { method: "POST", headers, body });
  return { status: res.status, text: await res.text() };
}
