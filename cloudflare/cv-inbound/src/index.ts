import PostalMime from "postal-mime";

export interface Env {
  BACKEND_URL: string;
  INBOUND_SECRET: string;
}

/** Above Email Routing's own limit anyway; checked before reading the body. */
const MAX_RAW_BYTES = 25 * 1024 * 1024;
const MAX_FILES = 10;

/**
 * A recruiter forwarded a candidate's mail: the candidate is named in the
 * forwarded header ("De : …" / "From: …"), not in the envelope, which is the
 * recruiter. Falls back on the sender.
 */
export function candidateOf(text: string | undefined, sender: string): string {
  const m = /^(?:De|From)\s*:\s*(.+)$/im.exec(text ?? "");
  return (m?.[1] ?? sender).trim().slice(0, 300);
}

/**
 * Hands a mail sent to a business's CV address to the Rabotka backend, CV
 * attachments included. The backend keeps only real CV files and answers 404
 * for an address it does not know, which bounces the mail.
 */
export default {
  async email(message, env): Promise<void> {
    if (message.rawSize > MAX_RAW_BYTES) {
      message.setReject("Message trop volumineux.");
      return;
    }
    const raw = await new Response(message.raw).arrayBuffer();
    const mail = await PostalMime.parse(raw);
    const sender = mail.from?.name
      ? `${mail.from.name} <${mail.from.address ?? ""}>`
      : (mail.from?.address ?? message.from);

    const form = new FormData();
    form.set("to", message.to);
    form.set("from", candidateOf(mail.text, sender));
    form.set("subject", (mail.subject ?? "").slice(0, 1000));
    for (const a of mail.attachments.slice(0, MAX_FILES)) {
      if (!a.filename) continue;
      form.append("files", new Blob([a.content], { type: a.mimeType }), a.filename);
    }

    const res = await fetch(`${env.BACKEND_URL}/api/v1/public/inbound-mail`, {
      method: "POST",
      headers: {
        "x-inbound-secret": env.INBOUND_SECRET,
        "user-agent": "rabotka-cv-inbound/1",
      },
      body: form,
    });
    if (res.status === 404) {
      message.setReject("Adresse inconnue.");
      return;
    }
    if (res.status === 403) {
      message.setReject("Trop de messages aujourd'hui pour cette adresse.");
      return;
    }
    // Anything else is ours: fail so Email Routing reports it, rather than
    // losing a candidate's mail silently.
    if (!res.ok) throw new Error(`Backend answered ${res.status}`);
  },
} satisfies ExportedHandler<Env>;
