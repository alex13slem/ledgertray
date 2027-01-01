export type EmailTransportName = "resend" | "cloudflare" | "console";

export interface OutboundEmailMessage {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  tags?: Array<{ name: string; value: string }>;
  idempotencyKey?: string;
}

export interface EmailSendResult {
  ok: boolean;
  provider: EmailTransportName;
  messageId?: string;
  error?: string;
}

export interface EmailTransport {
  readonly name: EmailTransportName;
  send(message: OutboundEmailMessage): Promise<EmailSendResult>;
}

const SEND_TIMEOUT_MS = 12_000;

export const getEmailSenderConfig = () => ({
  transactionalFrom:
    process.env.EMAIL_FROM_TRANSACTIONAL?.trim() ||
    "LedgerTray <notifications@mail.ledgertray.com>",
  marketingFrom:
    process.env.EMAIL_FROM_MARKETING?.trim() ||
    "LedgerTray <updates@mail.ledgertray.com>",
  replyTo: process.env.EMAIL_REPLY_TO?.trim() || "support@ledgertray.com",
});

class ResendEmailTransport implements EmailTransport {
  readonly name = "resend" as const;

  constructor(private readonly apiKey: string) {}

  async send(message: OutboundEmailMessage): Promise<EmailSendResult> {
    try {
      const headers: Record<string, string> = {
        authorization: `Bearer ${this.apiKey}`,
        "content-type": "application/json",
      };
      if (message.idempotencyKey) {
        headers["Idempotency-Key"] = message.idempotencyKey.slice(0, 255);
      }

      const body: Record<string, unknown> = {
        from: message.from,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      };
      if (message.replyTo) body.reply_to = message.replyTo;
      if (message.headers && Object.keys(message.headers).length > 0) {
        body.headers = message.headers;
      }
      if (message.tags && message.tags.length > 0) {
        body.tags = message.tags;
      }

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        console.error(`[email:resend] HTTP ${res.status}: ${errText.slice(0, 300)}`);
        return {
          ok: false,
          provider: this.name,
          error: `Resend HTTP ${res.status}`,
        };
      }

      const data = (await res.json().catch(() => ({}))) as { id?: string };
      return {
        ok: true,
        provider: this.name,
        messageId: data.id,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Resend request failed";
      console.error("[email:resend] send failed:", msg);
      return { ok: false, provider: this.name, error: msg };
    }
  }
}

class CloudflareEmailTransport implements EmailTransport {
  readonly name = "cloudflare" as const;

  constructor(
    private readonly endpointUrl: string,
    private readonly token: string,
  ) {}

  async send(message: OutboundEmailMessage): Promise<EmailSendResult> {
    try {
      const res = await fetch(this.endpointUrl, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          from: message.from,
          to: message.to,
          replyTo: message.replyTo,
          subject: message.subject,
          html: message.html,
          text: message.text,
          headers: message.headers,
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });

      if (!res.ok) {
        console.error(`[email:cloudflare] HTTP ${res.status}`);
        return {
          ok: false,
          provider: this.name,
          error: `Cloudflare email HTTP ${res.status}`,
        };
      }
      const data = (await res.json().catch(() => ({}))) as { id?: string };
      return { ok: true, provider: this.name, messageId: data.id };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Cloudflare email failed";
      console.error("[email:cloudflare] send failed:", msg);
      return { ok: false, provider: this.name, error: msg };
    }
  }
}

class ConsoleEmailTransport implements EmailTransport {
  readonly name = "console" as const;

  async send(message: OutboundEmailMessage): Promise<EmailSendResult> {
    const tagSummary = (message.tags ?? [])
      .map((t) => `${t.name}=${t.value}`)
      .join(",");
    console.info(
      `[email:console] dry-delivery template=${tagSummary || "none"} subject="${message.subject}"`,
    );
    return {
      ok: true,
      provider: this.name,
      messageId: `console-${Date.now()}`,
    };
  }
}

let customTransport: EmailTransport | null = null;

export const setEmailTransportForTests = (transport: EmailTransport | null): void => {
  customTransport = transport;
};

export const getEmailTransport = (): EmailTransport => {
  if (customTransport) return customTransport;
  const preferred = (process.env.EMAIL_TRANSPORT ?? "").trim().toLowerCase();
  const resendKey = process.env.RESEND_API_KEY?.trim() ?? "";
  const cfUrl = process.env.CLOUDFLARE_EMAIL_SEND_URL?.trim() ?? "";
  const cfToken = process.env.CLOUDFLARE_EMAIL_SEND_TOKEN?.trim() ?? "";

  if (preferred === "cloudflare" && cfUrl && cfToken) {
    return new CloudflareEmailTransport(cfUrl, cfToken);
  }
  if (preferred === "resend" && resendKey) {
    return new ResendEmailTransport(resendKey);
  }
  if (!preferred && resendKey) {
    return new ResendEmailTransport(resendKey);
  }
  if (!preferred && cfUrl && cfToken) {
    return new CloudflareEmailTransport(cfUrl, cfToken);
  }
  return new ConsoleEmailTransport();
};

export const isEmailDeliveryConfigured = (): boolean =>
  getEmailTransport().name !== "console";
