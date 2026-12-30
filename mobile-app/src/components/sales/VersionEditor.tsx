// Quotation version (#versionModal) + charge line (#versionItemModal) +
// "Get rates from contract" (#contractRatesModal).

import { errorMessage } from "@/api/client";
import { getChargeTypes, type ChargeType } from "@/api/exports";
import { CATEGORY_TYPES, CONTAINER_TYPES, CURRENCIES, UNIT_OPTIONS, VERSION_STATUSES, opts } from "@/api/masters";
import {
  ROUNDING_MODES,
  blankCharge,
  calcCharge,
  contractsForQuotation,
  needsExRate,
  saveVersion,
  totalsOf,
  type ChargeLine,
  type Quotation,
  type QuotationVersion,
} from "@/api/sales";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { Button, Col, EmptyState, FormModal, IconButton, InfoRow, LoadingState, RecordCard, Row, Section } from "@/components/ui/kit";
import { CheckboxField, SelectField, TextField } from "@/components/ui/fields";
import { NumberField, PickerField, YmdField } from "@/components/ui/pickers";
import { numberToWords } from "@/lib/billing";
import { formatMoney } from "@/lib/format";
import { printHtml, quotationHtml, shareHtmlAsPdf } from "@/lib/print";
import { toast } from "@/store/toastStore";
import { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";

const today = () => new Date().toISOString().slice(0, 10);

function withTotals(v: QuotationVersion): QuotationVersion {
  const t = totalsOf(v.charges, v.roundingMode);
  return { ...v, ...t, amountInWords: numberToWords(Math.round(t.grossTotal)) + " ONLY" };
}

export default function VersionEditor(props: {
  visible: boolean;
  quotation: Quotation;
  version: QuotationVersion | null;
  /** Latest saved version, for "Copy Prev Quotation". */
  previous: QuotationVersion | null;
  containers: { containerType: string; noOfContainer: number | string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { visible, quotation, version, previous, onClose, onSaved } = props;
  const [v, setV] = useState<QuotationVersion>({ charges: [] });
  const [saving, setSaving] = useState(false);
  const [item, setItem] = useState<{ line: ChargeLine; index: number | null } | null>(null);
  const [chargeTypes, setChargeTypes] = useState<ChargeType[]>([]);
  const [contractOpen, setContractOpen] = useState(false);
  const [confirmCopy, setConfirmCopy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setV(
      withTotals({
        versionDate: today(),
        versionStatus: "DRAFT",
        printFormat: "QUOTATION DETAILED",
        roundingMode: "NONE",
        ...(version ?? {}),
        quotationId: quotation.id,
        charges: (version?.charges ?? []).map((c) => ({ ...c })),
      }),
    );
    getChargeTypes().then(setChargeTypes).catch(() => setChargeTypes([]));
  }, [visible, version, quotation.id]);

  const set = (k: keyof QuotationVersion) => (val: any) => setV((x) => withTotals({ ...x, [k]: val }));

  const onValidityDays = (days: string) => {
    const n = +days || 0;
    setV((x) => {
      const next: QuotationVersion = { ...x, validityDays: days };
      if (n) {
        const base = x.versionDate ? new Date(x.versionDate) : new Date();
        base.setDate(base.getDate() + n);
        next.validityDate = base.toISOString().slice(0, 10);
      }
      return next;
    });
  };

  const copyPrev = () => {
    if (!previous) return;
    setV((x) =>
      withTotals({
        ...x,
        charges: previous.charges.map((c) => {
          const y: any = JSON.parse(JSON.stringify(c));
          delete y.id;
          delete y.versionId;
          return y;
        }),
        validityDays: previous.validityDays ?? "",
        remark: previous.remark || "",
        approvedBy: previous.approvedBy || "",
        printFormat: previous.printFormat || "QUOTATION DETAILED",
        roundingMode: previous.roundingMode || "NONE",
      }),
    );
    toast.success(`Copied ${previous.charges.length} charge line(s) from version ${previous.versionNo ?? ""}`);
  };

  const save = async () => {
    const bad = v.charges.find(needsExRate);
    if (bad) {
      toast.error(`Check Exchange Rate (${bad.chargeType || bad.categoryType || "a charge"})`);
      return;
    }
    setSaving(true);
    try {
      await saveVersion(v);
      toast.success(v.id ? "Version updated..!" : "Version added..!");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const print = async (share: boolean) => {
    try {
      const html = quotationHtml(quotation, v, v.charges);
      if (share) await shareHtmlAsPdf(html, `Quotation ${quotation.quotationNo ?? ""}`);
      else await printHtml(html);
    } catch (e) {
      toast.error(errorMessage(e, "Could not print"));
    }
  };

  return (
    <FormModal
      visible={visible}
      title={v.id ? `Version ${v.versionNo ?? ""}` : "New Version"}
      subtitle={quotation.quotationNo}
      onClose={onClose}
      actionLabel="Save"
      onAction={() => void save()}
      busy={saving}
      footer={
        <>
          <Button label="Print" icon="print-outline" small variant="outline" onPress={() => void print(false)} />
          <Button label="PDF" icon="share-outline" small variant="outline" onPress={() => void print(true)} />
        </>
      }
    >
      <Section title="Version">
        <Row>
          <Col>
            <TextField label="Version No" value={String(v.versionNo ?? "")} onChangeText={() => {}} editable={false} placeholder="Auto" />
          </Col>
          <Col>
            <YmdField label="Version Date" value={v.versionDate} onChange={set("versionDate")} />
          </Col>
        </Row>
        <Row>
          <Col>
            <NumberField label="Validity Days" value={v.validityDays} onChange={onValidityDays} />
          </Col>
          <Col>
            <YmdField label="Validity Date" value={v.validityDate} onChange={set("validityDate")} />
          </Col>
        </Row>
        <SelectField label="Status" value={v.versionStatus ?? "DRAFT"} options={opts(VERSION_STATUSES)} onChange={set("versionStatus")} />
        <TextField label="Approved By" value={v.approvedBy ?? ""} onChangeText={set("approvedBy")} />
        <SelectField label="Rounding" value={v.roundingMode ?? "NONE"} options={opts(ROUNDING_MODES)} onChange={set("roundingMode")} />
        <TextField label="Remark" multiline value={v.remark ?? ""} onChangeText={set("remark")} />
      </Section>

      <Section
        title={`Charges (${v.charges.length})`}
        right={<Button label="Add" icon="add" small variant="outline" onPress={() => setItem({ line: blankCharge(), index: null })} />}
      >
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
          <Button label="Rates from Contract" icon="document-lock-outline" small variant="outline" onPress={() => setContractOpen(true)} />
          {previous ? <Button label="Copy Prev" icon="copy-outline" small variant="outline" onPress={() => (v.charges.length ? setConfirmCopy(true) : copyPrev())} /> : null}
        </View>
        {v.charges.length === 0 ? <Text style={{ color: "#9ca3af" }}>No charges yet</Text> : null}
        {v.charges.map((c, i) => (
          <RecordCard
            key={i}
            title={c.chargeType || c.categoryType || `Charge ${i + 1}`}
            subtitle={[c.categoryType, c.unit, c.containerType].filter(Boolean).join(" · ")}
            lines={[
              `${c.noOfUnits} × ${c.currency} ${formatMoney(c.sellingRate)} @ ${c.exRate} = ₹${formatMoney(c.sellingAmount)}`,
              `Buy ₹${formatMoney(c.buyingAmount)} · P/L ₹${formatMoney(c.pl)}${c.gst ? ` · GST ${c.gstPer}% ₹${formatMoney(c.gstAmount)}` : ""}`,
              needsExRate(c) ? "⚠ Check exchange rate" : null,
            ]}
            onPress={() => setItem({ line: { ...c }, index: i })}
            right={<IconButton icon="trash-outline" color="#dc3545" label="Remove" onPress={() => setV((x) => withTotals({ ...x, charges: x.charges.filter((_, n) => n !== i) }))} />}
          />
        ))}
      </Section>

      <Section title="Totals">
        <InfoRow label="Net Total" value={`₹ ${formatMoney(v.netTotal)}`} />
        <InfoRow label="GST Total" value={`₹ ${formatMoney(v.gstTotal)}`} />
        <InfoRow label="Gross Total" value={`₹ ${formatMoney(v.grossTotal)}`} />
        <InfoRow label="In Words" value={v.amountInWords} />
      </Section>

      <ChargeLineEditor
        state={item}
        chargeTypes={chargeTypes}
        onClose={() => setItem(null)}
        onSave={(line, index, again) => {
          setV((x) => {
            const charges = [...x.charges];
            if (index === null) charges.push(line);
            else charges[index] = line;
            return withTotals({ ...x, charges });
          });
          setItem(again ? { line: blankCharge(), index: null } : null);
        }}
      />

      <ContractRates
        visible={contractOpen}
        quotation={quotation}
        date={v.versionDate || today()}
        existing={v.charges}
        containers={props.containers}
        onClose={() => setContractOpen(false)}
        onAdd={(lines) => setV((x) => withTotals({ ...x, charges: [...x.charges, ...lines] }))}
      />

      <ConfirmDialog
        visible={confirmCopy}
        title="Copy previous version"
        message={`Replace the ${v.charges.length} charge line(s) here with version ${previous?.versionNo ?? ""}'s?`}
        confirmLabel="Replace"
        onCancel={() => setConfirmCopy(false)}
        onConfirm={() => {
          setConfirmCopy(false);
          copyPrev();
        }}
      />
    </FormModal>
  );
}

function ChargeLineEditor(props: {
  state: { line: ChargeLine; index: number | null } | null;
  chargeTypes: ChargeType[];
  onClose: () => void;
  onSave: (line: ChargeLine, index: number | null, again: boolean) => void;
}) {
  const { state, chargeTypes } = props;
  const [it, setIt] = useState<ChargeLine>(blankCharge());
  useEffect(() => {
    if (!state) return;
    const line = { ...state.line };
    if (!line.chargeTypeId && line.chargeType) {
      const ct = chargeTypes.find((t) => t.chargeName === line.chargeType);
      if (ct) line.chargeTypeId = ct.id;
    }
    setIt(calcCharge(line));
  }, [state, chargeTypes]);

  const set = (k: keyof ChargeLine) => (val: any) => setIt((x) => calcCharge({ ...x, [k]: val }));

  const pickType = (id: string) => {
    const ct = chargeTypes.find((t) => String(t.id) === id);
    if (!ct) return;
    setIt((x) =>
      calcCharge({
        ...x,
        chargeTypeId: ct.id,
        chargeType: ct.chargeName,
        chargeDescription: x.chargeDescription || ct.chargeDescription || ct.chargeName,
        currency: ct.currency || x.currency,
        sellingRate: ct.defaultRate && !+x.sellingRate ? +ct.defaultRate : x.sellingRate,
        gst: !!ct.gstApplicable,
        gstPer: ct.gstApplicable ? +(ct.gstPercent ?? 18) || 18 : 0,
      }),
    );
  };

  const save = (again: boolean) => {
    if (!state) return;
    if (needsExRate(it)) {
      toast.error("Check Exchange Rate");
      return;
    }
    props.onSave(calcCharge(it), state.index, again);
  };

  const typeOptions = chargeTypes.map((t) => ({ label: t.chargeName, value: String(t.id), sub: t.chargeCode }));

  return (
    <FormModal
      visible={!!state}
      title={state?.index === null ? "Add Charge" : "Edit Charge"}
      onClose={props.onClose}
      actionLabel="OK"
      onAction={() => save(false)}
      footer={state?.index === null ? <Button label="Save & Add" icon="add" small variant="outline" onPress={() => save(true)} /> : undefined}
    >
      <PickerField label="Category Type" value={it.categoryType} options={CATEGORY_TYPES} onChange={set("categoryType")} />
      <PickerField label="Charge Type" required value={it.chargeTypeId ? String(it.chargeTypeId) : ""} options={typeOptions} onChange={pickType} />
      <TextField label="Charge Description" value={it.chargeDescription ?? ""} onChangeText={set("chargeDescription")} />
      <Row>
        <Col>
          <PickerField label="Unit" value={it.unit} options={UNIT_OPTIONS} allowFreeText onChange={set("unit")} />
        </Col>
        <Col>
          <PickerField label="Container" value={it.containerType} options={CONTAINER_TYPES} onChange={set("containerType")} />
        </Col>
      </Row>
      <Row>
        <Col>
          <SelectField label="Currency" value={it.currency ?? "INR"} options={opts(CURRENCIES)} onChange={set("currency")} />
        </Col>
        <Col>
          <NumberField label="Ex. Rate" value={it.exRate} onChange={set("exRate")} />
        </Col>
      </Row>
      <Row>
        <Col>
          <NumberField label="No Of Units" value={it.noOfUnits} onChange={set("noOfUnits")} />
        </Col>
        <Col>
          <NumberField label="Buying Rate" value={it.buyingRate} onChange={set("buyingRate")} />
        </Col>
        <Col>
          <NumberField label="Selling Rate" value={it.sellingRate} onChange={set("sellingRate")} />
        </Col>
      </Row>
      <CheckboxField label="GST" value={!!it.gst} onChange={set("gst")} />
      {it.gst ? <NumberField label="GST %" value={it.gstPer} onChange={set("gstPer")} /> : null}
      <CheckboxField label="At Actuals" value={!!it.atActuals} onChange={set("atActuals")} />
      <CheckboxField label="If Applicable" value={!!it.ifApplicable} onChange={set("ifApplicable")} />
      <TextField label="Remarks" multiline value={it.remarks ?? ""} onChangeText={set("remarks")} />
      <Section title="Amounts (INR)">
        <InfoRow label="Buying Amount" value={formatMoney(it.buyingAmount)} />
        <InfoRow label="Selling Amount" value={formatMoney(it.sellingAmount)} />
        <InfoRow label="P/L" value={formatMoney(it.pl)} />
        <InfoRow label="GST Amount" value={formatMoney(it.gstAmount)} />
      </Section>
      {needsExRate(it) ? <Text style={{ color: "#dc3545" }}>Check Exchange Rate — a foreign-currency line needs a rate other than 0 or 1.</Text> : null}
    </FormModal>
  );
}

function ContractRates(props: {
  visible: boolean;
  quotation: Quotation;
  date: string;
  existing: ChargeLine[];
  containers: { containerType: string; noOfContainer: number | string }[];
  onClose: () => void;
  onAdd: (lines: ChargeLine[]) => void;
}) {
  const { visible, quotation: q, existing, containers } = props;
  const [date, setDate] = useState(props.date);
  const [all, setAll] = useState(false);
  const [list, setList] = useState<any[]>([]);
  const [totalOnDate, setTotalOnDate] = useState(0);
  const [loading, setLoading] = useState(false);
  const [pick, setPick] = useState<any | null>(null);
  const [lines, setLines] = useState<any[]>([]);
  const [rates, setRates] = useState<Record<string, string>>({});

  useEffect(() => {
    if (visible) {
      setDate(props.date);
      setAll(false);
      setPick(null);
      setLines([]);
      setRates({});
    }
  }, [visible, props.date]);

  /** contractQty(): a container line takes the shipment's count of that type. */
  const qtyFor = (l: any) => {
    if (l.unit !== "CONTAINER" || !containers.length) return { qty: 1, inShipment: true };
    if (!l.containerType) return { qty: containers.reduce((s, c) => s + (+c.noOfContainer || 0), 0) || 1, inShipment: true };
    const m = containers.find((c) => `${c.containerType}`.toUpperCase() === `${l.containerType}`.toUpperCase());
    return m ? { qty: +m.noOfContainer || 1, inShipment: true } : { qty: 1, inShipment: false };
  };

  const choose = (c: any) => {
    setPick(c);
    const already = new Set(existing.map((x) => `${x.chargeType}|${x.containerType || ""}|${x.contractNo || ""}`));
    setLines(
      (c.lines || []).map((l: any) => {
        const { qty, inShipment } = qtyFor(l);
        const dup = already.has(`${l.chargeType}|${l.containerType || ""}|${c.contractNo}`);
        return { ...l, qty, inShipment, dup, pick: inShipment && !dup };
      }),
    );
  };

  useEffect(() => {
    if (!visible) return;
    if (!q.company) return;
    setLoading(true);
    contractsForQuotation({ company: q.company, shipmentType: q.shipmentType, originPort: q.originPort, destinationPort: q.destinationPort, date, all })
      .then((r) => {
        setList(r.list);
        setTotalOnDate(r.totalOnDate);
        if (r.list.length === 1) choose(r.list[0]);
      })
      .catch((e) => toast.error(errorMessage(e)))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, date, all, q.company]);

  const currencies = useMemo(
    () => Array.from(new Set(lines.filter((l) => l.pick).map((l) => `${l.currency || "INR"}`.toUpperCase()).filter((c) => c !== "INR"))),
    [lines],
  );

  const add = () => {
    const picked = lines.filter((l) => l.pick);
    if (!picked.length) {
      toast.error("Tick at least one rate line");
      return;
    }
    const missing = currencies.filter((c) => {
      const r = +rates[c] || 0;
      return r <= 0 || r === 1;
    });
    if (missing.length) {
      toast.error(`Enter the exchange rate for ${missing.join(", ")}`);
      return;
    }
    const c = pick;
    const out = picked.map((l) => {
      const cur = `${l.currency || "INR"}`.toUpperCase();
      const item: ChargeLine = {
        ...blankCharge(),
        chargeTypeId: l.chargeTypeId || "",
        categoryType: l.categoryType || "",
        chargeType: l.chargeType,
        chargeDescription: l.chargeDescription || l.chargeType,
        unit: l.unit || "CONTAINER",
        containerType: l.containerType || "",
        currency: cur,
        exRate: cur === "INR" ? 1 : +rates[cur],
        buyingRate: +l.buyingRate || 0,
        sellingRate: +l.sellingRate || 0,
        noOfUnits: +l.qty || 1,
        gst: !!l.gst,
        gstPer: l.gst ? +l.gstPer || 0 : 0,
        contractId: c.id,
        contractNo: c.contractNo,
        remarks: [l.remarks, `Contract ${c.contractNo} (valid ${c.validFrom} to ${c.validTo})`].filter(Boolean).join(" · "),
      };
      if (item.unit === "CONTAINER" && item.containerType) {
        item.containerSplit = [{
          contType: item.containerType, quantity: item.noOfUnits,
          buyingRate: item.buyingRate, buyingAmount: item.buyingRate * item.noOfUnits,
          sellingRate: item.sellingRate, sellingAmount: item.sellingRate * item.noOfUnits,
        }];
      }
      return calcCharge(item);
    });
    props.onAdd(out);
    toast.success(`${out.length} rate line${out.length > 1 ? "s" : ""} added from ${c.contractNo}`);
    props.onClose();
  };

  return (
    <FormModal visible={visible} title="Get Rates From Contract" onClose={props.onClose} actionLabel={pick ? "Add" : undefined} onAction={add}>
      {!q.company ? <EmptyState title="Select the quotation company first" /> : null}
      <Row>
        <Col>
          <YmdField label="Rates valid on" value={date} onChange={setDate} />
        </Col>
      </Row>
      <CheckboxField label="Show all contracts of this company" value={all} onChange={setAll} />
      {loading ? <LoadingState /> : null}
      {!loading && q.company && list.length === 0 ? (
        <EmptyState title="No matching contract" hint={totalOnDate ? `${totalOnDate} contract(s) valid on this date for other routes — tick "Show all".` : undefined} />
      ) : null}
      {list.map((c) => (
        <RecordCard
          key={c.id}
          title={`${c.contractNo ?? ""} ${c.contractName ?? ""}`.trim()}
          subtitle={[c.originPort, c.destinationPort].filter(Boolean).join(" → ")}
          lines={[`Valid ${c.validFrom} to ${c.validTo}`, `${(c.lines || []).length} rate line(s)`]}
          selected={pick?.id === c.id}
          onPress={() => choose(c)}
        />
      ))}
      {pick ? (
        <Section title="Rate lines" style={{ marginTop: 12 }}>
          {lines.map((l, i) => (
            <View key={i} style={{ marginBottom: 6 }}>
              <CheckboxField
                label={`${l.chargeType}${l.containerType ? ` (${l.containerType})` : ""} — ${l.currency} ${l.sellingRate} × ${l.qty}${l.dup ? " · already added" : ""}${!l.inShipment ? " · not in shipment" : ""}`}
                value={!!l.pick}
                onChange={(on) => setLines((ls) => ls.map((x, n) => (n === i ? { ...x, pick: on } : x)))}
              />
            </View>
          ))}
          {currencies.map((cur) => (
            <NumberField key={cur} label={`Exchange rate ${cur} → INR`} value={rates[cur] ?? ""} onChange={(val) => setRates((r) => ({ ...r, [cur]: val }))} />
          ))}
        </Section>
      ) : null}
    </FormModal>
  );
}
