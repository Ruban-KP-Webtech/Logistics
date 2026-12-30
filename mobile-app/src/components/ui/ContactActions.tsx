// src/components/ui/ContactActions.tsx
// The call / WhatsApp / SMS / mail row on a client, lead or document card.
//
// What each person sees depends on who they are — see useCanContactFully().
// Call, WhatsApp and SMS go out from the handset's own number, so an
// employee tapping them would be handing a client their personal number.
// They get Mail only, prefilled with a draft so there is something to edit.
// Admins and the FULL_CONTACT_EMAILS accounts get all four.

import {
  callNumber,
  defaultClientEmailBody,
  emailTo,
  smsNumber,
  useCanContactFully,
  whatsappNumber,
} from "@/lib/contact";
import { useAuthStore } from "@/store/authStore";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";
import { useMemo } from "react";
import { useThemeColors } from "@/theme/ThemeProvider";
import type { ThemeColors } from "@/theme/tokens";

export default function ContactActions(props: {
  phone?: string | null;
  email?: string | null;
  /** Prefilled WhatsApp / SMS text, e.g. "Hi Ramesh, this is Logistics…" */
  message?: string;
  emailSubject?: string;
  /** Overrides the default draft; pass "" for an empty composer. */
  emailBody?: string;
  /** Used to address the draft. Falls back to a neutral greeting. */
  clientName?: string | null;
}) {
  const c = useThemeColors();
  const styles = useMemo(() => makeStyles(c), [c]);
  const {
    phone,
    email,
    message,
    emailSubject,
    emailBody,
    clientName,
  } = props;

  const hasPhone = !!(phone ?? "").trim();
  const hasEmail = !!(email ?? "").trim();

  const user = useAuthStore((s) => s.user);
  const senderName = `${user?.firstname ?? ""} ${user?.lastname ?? ""}`.trim();

  // Everything that would expose the sender's own phone number.
  const canContactFully = useCanContactFully();

  const body = useMemo(() => {
    if (emailBody !== undefined) return emailBody;
    return defaultClientEmailBody({ clientName, senderName });
  }, [emailBody, clientName, senderName]);

  return (
    <View style={styles.row}>
      {hasPhone && canContactFully ? (
        <>
          <Pressable
            style={[styles.btn, styles.call]}
            onPress={() => callNumber(phone)}
            hitSlop={6}
            accessibilityLabel="Call"
          >
            <Ionicons name="call" size={17} color="#198754" />
          </Pressable>

          <Pressable
            style={[styles.btn, styles.whatsapp]}
            onPress={() => whatsappNumber(phone, message)}
            hitSlop={6}
            accessibilityLabel="WhatsApp"
          >
            <Ionicons name="logo-whatsapp" size={17} color="#25D366" />
          </Pressable>

          <Pressable
            style={[styles.btn, styles.sms]}
            onPress={() => smsNumber(phone, message)}
            hitSlop={6}
            accessibilityLabel="Send SMS"
          >
            <Ionicons
              name="chatbubble-ellipses-outline"
              size={16}
              color={c.primary}
            />
          </Pressable>
        </>
      ) : null}

      {/* Mail is for everyone — it sends from a mailbox, not from a phone. */}
      {hasEmail ? (
        <Pressable
          style={[styles.btn, styles.mail]}
          onPress={() => emailTo(email, emailSubject, body)}
          hitSlop={6}
          accessibilityLabel="Send email"
        >
          <Ionicons name="mail-outline" size={16} color="#f59e0b" />
        </Pressable>
      ) : null}
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
  row: { flexDirection: "row", gap: 8 },
  btn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  call: { backgroundColor: "#19875419" },
  whatsapp: { backgroundColor: "#25D36619" },
  sms: { backgroundColor: "#0168dd19" },
  mail: { backgroundColor: "#f59e0b19" },
});
