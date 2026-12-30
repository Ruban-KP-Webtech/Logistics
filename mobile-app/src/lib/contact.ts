import { toast } from "@/store/toastStore";
import { Linking } from "react-native";

/** Used for WhatsApp when a number has no country code. India = 91. */
const DEFAULT_COUNTRY_CODE = "91";

/** Strips spaces, dashes, brackets, dots. Keeps a leading +. */
export function sanitizePhone(raw?: string | null): string {
  if (!raw) return "";
  const trimmed = String(raw).trim();
  const plus = trimmed.startsWith("+") ? "+" : "";
  return plus + trimmed.replace(/[^\d]/g, "");
}

/** WhatsApp wants digits only, country code included, no +. */
function toWhatsappNumber(raw?: string | null): string {
  const clean = sanitizePhone(raw).replace("+", "");
  if (!clean) return "";
  // A bare 10-digit Indian mobile needs the country code prepended.
  if (clean.length <= 10) return DEFAULT_COUNTRY_CODE + clean;
  return clean;
}

async function open(url: string, failMessage: string) {
  try {
    await Linking.openURL(url);
  } catch {
    toast.error(failMessage);
  }
}

/** Opens the phone dialer with the number prefilled. */
export function callNumber(raw?: string | null) {
  const number = sanitizePhone(raw);
  if (!number) return toast.error("No phone number on this record");
  void open(`tel:${number}`, "Could not open the dialer");
}

/** Opens the SMS composer. */
export function smsNumber(raw?: string | null, body?: string) {
  const number = sanitizePhone(raw);
  if (!number) return toast.error("No phone number on this record");
  const query = body ? `?body=${encodeURIComponent(body)}` : "";
  void open(`sms:${number}${query}`, "Could not open messages");
}

/**
 * Opens WhatsApp. Using the wa.me https link means no iOS
 * LSApplicationQueriesSchemes entry is needed — it opens the app if
 * installed and falls back to the browser if not.
 */
export function whatsappNumber(raw?: string | null, text?: string) {
  const number = toWhatsappNumber(raw);
  if (!number) return toast.error("No phone number on this record");
  const query = text ? `?text=${encodeURIComponent(text)}` : "";
  void open(`https://wa.me/${number}${query}`, "Could not open WhatsApp");
}

/**
 * Opens the mail composer with the client in To and a draft already written,
 * so an employee has something to edit rather than a blank screen.
 *
 * Subject and body are both optional: mailto takes `?` before the first
 * parameter and `&` before the rest, so they are assembled rather than
 * concatenated — getting that wrong makes the whole address unparseable on
 * iOS and the composer opens empty.
 */
export function emailTo(
  address?: string | null,
  subject?: string,
  body?: string,
) {
  const to = (address ?? "").trim();
  if (!to) return toast.error("No email address on this record");

  const parts: string[] = [];
  if (subject && subject.trim().length > 0) {
    parts.push(`subject=${encodeURIComponent(subject.trim())}`);
  }
  if (body && body.trim().length > 0) {
    parts.push(`body=${encodeURIComponent(body)}`);
  }

  const query = parts.length > 0 ? `?${parts.join("&")}` : "";
  void open(`mailto:${to}${query}`, "Could not open mail");
}

/**
 * The draft an employee gets when they tap Mail. Deliberately plain: it
 * opens the composer, it does not send anything, so the sender edits the
 * middle before pressing send.
 */
export function defaultClientEmailBody(opts: {
  clientName?: string | null;
  senderName?: string | null;
}): string {
  const client = String(opts.clientName ?? "").trim();
  const sender = String(opts.senderName ?? "").trim();

  const greeting = client.length > 0 ? `Dear ${client},` : "Dear Sir/Madam,";
  const signature = sender.length > 0 ? `${sender}\nLogistics` : "Logistics";

  return (
    `${greeting}\n\n` +
    `Greetings from Logistics.\n\n` +
    `\n\n` +
    `Please let us know if you need anything further.\n\n` +
    `Best regards,\n${signature}`
  );
}


/* ---------------- who may contact a client directly ---------------- */

/**
 * The web admin has no restriction on contacting a party, so every
 * signed-in user gets call / WhatsApp / SMS / mail.
 */
export function useCanContactFully(): boolean {
  return true;
}
