// pages/home-page: financial-year stats for Leads → Enquiries → Quotations,
// pipeline, prospect split, monthly trend, recent activity, upcoming follow-ups.
// ApexCharts is replaced by plain native bars.

import { api } from "@/api/client";
import { fullName } from "@/api/admin";
import { Section, StatusPill, toneFor } from "@/components/ui/kit";
import { SelectField } from "@/components/ui/fields";
import { formatDate } from "@/lib/format";
import { useAuthStore } from "@/store/authStore";
import { useThemeColors } from "@/theme/ThemeProvider";
import type { ThemeColors } from "@/theme/tokens";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

function financialYears(): string[] {
  const now = new Date();
  const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const out: string[] = [];
  for (let y = start; y >= start - 4; y--) out.push(`${y}-${String(y + 1).slice(2)}`);
  return out;
}

const COLORS = { lead: "#0168dd", enq: "#6c757d", quot: "#198754", info: "#0dcaf0" };

export default function Dashboard() {
  const c = useThemeColors();
  const s = useMemo(() => makeStyles(c), [c]);
  const router = useRouter();
  const user = useAuthStore((st) => st.user);
  const can = useAuthStore((st) => st.can);
  const fys = useMemo(() => financialYears(), []);
  const [fy, setFy] = useState(fys[0]);
  const [leads, setLeads] = useState<any[]>([]);
  const [enqs, setEnqs] = useState<any[]>([]);
  const [quots, setQuots] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const start = Number(fy.split("-")[0]);
    const body = { limit: 1000, offset: 0, dateFrom: `${start}-04-01`, dateTo: `${start + 1}-03-31` };
    // each request falls back to empty so one failing module doesn't blank the dashboard
    const safe = (url: string, allowed: boolean) =>
      allowed ? api.post(url, body).then((r: any) => r?.data ?? []).catch(() => []) : Promise.resolve([]);
    const active = (arr: any[]) => (arr || []).filter((x) => Number(x.status) === 0 || Number(x.status) === 1);
    const [l, e, q] = await Promise.all([
      safe("lead/getLeads", can("leads")),
      safe("enquiry/getEnquiries", can("enquiry")),
      safe("quotation/getQuotations", can("quotation")),
    ]);
    setLeads(active(l));
    setEnqs(active(e));
    setQuots(active(q));
    setLoading(false);
  }, [fy, can]);

  useEffect(() => {
    void load();
  }, [load]);

  const today = new Date().toISOString().slice(0, 10);
  const followToday =
    leads.filter((x) => (x.nextFollowupDate || "") === today).length + enqs.filter((x) => (x.nextFollowupDate || "") === today).length;

  const max = Math.max(leads.length, enqs.length, quots.length, 1);
  const both = [...leads, ...enqs];
  const pcount = (v: string) => both.filter((x) => (x.prospect || x.enquiryProspect) === v).length;
  const prospects = [
    { label: "Hot", count: pcount("HOT"), color: "#dc3545" },
    { label: "Warm", count: pcount("WARM"), color: "#fd7e14" },
    { label: "Cold", count: pcount("COLD"), color: "#0dcaf0" },
  ];
  const prospectMax = Math.max(...prospects.map((p) => p.count), 1);

  const start = Number(fy.split("-")[0]);
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = (3 + i) % 12;
    const y = m >= 3 ? start : start + 1;
    const count = (arr: any[]) =>
      arr.filter((x) => {
        const d = new Date(x.createdAt);
        return d.getMonth() === m && d.getFullYear() === y;
      }).length;
    return { label: new Date(y, m, 1).toLocaleString("en", { month: "short" }), l: count(leads), e: count(enqs), q: count(quots) };
  });
  const monthMax = Math.max(...months.map((m) => Math.max(m.l, m.e, m.q)), 1);

  const recent = [
    ...leads.map((x) => ({ type: "Lead", title: x.companyName, createdAt: x.createdAt, status: x.status })),
    ...enqs.map((x) => ({ type: "Enquiry", title: `${x.enquiryNo || "Enquiry"} — ${x.company}`, createdAt: x.createdAt, status: x.status })),
    ...quots.map((x) => ({ type: "Quotation", title: `${x.quotationNo || "Quotation"} — ${x.company}`, createdAt: x.createdAt, status: x.status })),
  ]
    .sort((a, b) => `${b.createdAt || ""}`.localeCompare(`${a.createdAt || ""}`))
    .slice(0, 8);

  const upcoming = both
    .filter((x) => x.nextFollowupDate && x.nextFollowupDate >= today)
    .map((x) => ({ name: x.companyName || x.company, prospect: x.prospect || x.enquiryProspect, date: x.nextFollowupDate }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 6);

  const stats = [
    { label: "Total Leads", value: leads.length, icon: "people-outline" as const, color: COLORS.lead, route: "/leads", show: can("leads") },
    { label: "Enquiries", value: enqs.length, icon: "chatbubbles-outline" as const, color: COLORS.enq, route: "/enquiries", show: can("enquiry") },
    { label: "Quotations", value: quots.length, icon: "receipt-outline" as const, color: COLORS.quot, route: "/quotations", show: can("quotation") },
    { label: "Followups Today", value: followToday, icon: "calendar-outline" as const, color: COLORS.info, route: "/notifications", show: true },
  ].filter((x) => x.show);

  return (
    <ScrollView style={s.screen} contentContainerStyle={{ padding: 12, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}>
      <Text style={s.hello}>Welcome back, {fullName(user as any) || "Admin"}</Text>
      <SelectField label="Financial Year" value={fy} options={fys.map((f) => ({ label: `FY ${f}`, value: f }))} onChange={setFy} />

      <View style={s.tiles}>
        {stats.map((t) => (
          <Pressable key={t.label} style={s.tile} onPress={() => router.push(t.route as any)}>
            <View style={[s.tileIcon, { backgroundColor: t.color }]}>
              <Ionicons name={t.icon} size={20} color="#fff" />
            </View>
            <Text style={s.tileValue}>{loading ? "…" : t.value}</Text>
            <Text style={s.tileLabel}>{t.label}</Text>
          </Pressable>
        ))}
      </View>

      <Section title="Sales Pipeline">
        {[
          { label: "Leads", count: leads.length, color: COLORS.lead },
          { label: "Enquiries", count: enqs.length, color: COLORS.enq },
          { label: "Quotations", count: quots.length, color: COLORS.quot },
        ].map((p) => (
          <View key={p.label} style={{ marginBottom: 10 }}>
            <View style={s.barHead}>
              <Text style={s.barLabel}>{p.label}</Text>
              <Text style={s.barLabel}>{p.count}</Text>
            </View>
            <View style={s.track}>
              <View style={[s.fill, { width: `${Math.round((p.count / max) * 100)}%`, backgroundColor: p.color }]} />
            </View>
          </View>
        ))}
      </Section>

      <Section title="Monthly Trend">
        <View style={s.chart}>
          {months.map((m) => (
            <View key={m.label} style={s.month}>
              <View style={s.monthBars}>
                {[{ v: m.l, c: COLORS.lead }, { v: m.e, c: COLORS.enq }, { v: m.q, c: COLORS.quot }].map((b, i) => (
                  <View key={i} style={{ width: 5, height: Math.max(2, (b.v / monthMax) * 90), backgroundColor: b.c, borderRadius: 2 }} />
                ))}
              </View>
              <Text style={s.monthLabel}>{m.label}</Text>
            </View>
          ))}
        </View>
        <View style={s.legend}>
          {[["Leads", COLORS.lead], ["Enquiries", COLORS.enq], ["Quotations", COLORS.quot]].map(([l, col]) => (
            <View key={l} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: col }} />
              <Text style={s.monthLabel}>{l}</Text>
            </View>
          ))}
        </View>
      </Section>

      <Section title="Prospect Split">
        {prospects.map((p) => (
          <View key={p.label} style={{ marginBottom: 10 }}>
            <View style={s.barHead}>
              <Text style={s.barLabel}>{p.label}</Text>
              <Text style={s.barLabel}>{p.count}</Text>
            </View>
            <View style={s.track}>
              <View style={[s.fill, { width: `${Math.round((p.count / prospectMax) * 100)}%`, backgroundColor: p.color }]} />
            </View>
          </View>
        ))}
      </Section>

      <Section title="Upcoming Followups">
        {upcoming.length === 0 ? <Text style={s.muted}>No upcoming follow-ups</Text> : null}
        {upcoming.map((u, i) => (
          <View key={i} style={s.listRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.rowTitle}>{u.name}</Text>
              <Text style={s.muted}>{formatDate(u.date)}</Text>
            </View>
            {u.prospect ? <StatusPill label={u.prospect} tone={toneFor(u.prospect)} /> : null}
          </View>
        ))}
      </Section>

      <Section title="Recent Activity">
        {recent.length === 0 ? <Text style={s.muted}>Nothing yet this year</Text> : null}
        {recent.map((r, i) => (
          <View key={i} style={s.listRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.rowTitle} numberOfLines={1}>{r.title}</Text>
              <Text style={s.muted}>{r.type} · {formatDate(r.createdAt)}</Text>
            </View>
            <StatusPill label={Number(r.status) === 1 ? "Open" : "Closed"} tone={toneFor(r.status)} />
          </View>
        ))}
      </Section>
    </ScrollView>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    hello: { fontSize: 18, fontWeight: "600", color: c.text, marginBottom: 12 },
    tiles: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 12 },
    tile: { width: "48%", flexGrow: 1, backgroundColor: c.card, borderRadius: 10, borderWidth: 1, borderColor: c.border, padding: 12 },
    tileIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", marginBottom: 8 },
    tileValue: { fontSize: 22, fontWeight: "700", color: c.text },
    tileLabel: { fontSize: 13, color: c.muted },
    barHead: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
    barLabel: { fontSize: 13, color: c.text2 },
    track: { height: 8, backgroundColor: c.subtle, borderRadius: 4, overflow: "hidden" },
    fill: { height: 8, borderRadius: 4 },
    chart: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", height: 115 },
    month: { alignItems: "center", flex: 1 },
    monthBars: { flexDirection: "row", alignItems: "flex-end", gap: 1, height: 92 },
    monthLabel: { fontSize: 10, color: c.muted, marginTop: 4 },
    legend: { flexDirection: "row", gap: 14, justifyContent: "center", marginTop: 6 },
    listRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.line, gap: 8 },
    rowTitle: { fontSize: 14, color: c.text, fontWeight: "500" },
    muted: { fontSize: 12, color: c.muted },
  });
