// pages/export-module/export (Export Booking)
import { fetchBookings, type Booking, type BookingFilters } from "@/api/exports";
import { SHIPMENT_TYPES, opts, typeLabel } from "@/api/masters";
import BookingFormModal from "@/components/exports/BookingFormModal";
import Guard from "@/components/shared/Guard";
import ListScreen from "@/components/ui/ListScreen";
import { FilterSheet, RecordCard, toneFor } from "@/components/ui/kit";
import { TextField } from "@/components/ui/fields";
import { PickerField, YmdField } from "@/components/ui/pickers";
import { formatDate } from "@/lib/format";
import { countFilters, usePagedList } from "@/lib/usePagedList";
import { useDebounce } from "@/lib/useDebounce";
import { useState } from "react";

const STATUS_CHIPS: { label: string; value: number | null }[] = [
  { label: "All", value: null },
  { label: "Open", value: 1 },
  { label: "Closed", value: 0 },
];

type ExtraFilters = Omit<BookingFilters, "bookingNo" | "status">;

export default function BookingsScreen() {
  return (
    <Guard module="exp-booking">
      <Bookings />
    </Guard>
  );
}

function Bookings() {
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 400);
  const [status, setStatus] = useState<number | null>(null);
  const [filters, setFilters] = useState<ExtraFilters>({});
  const [draft, setDraft] = useState<ExtraFilters>({});
  const [showFilters, setShowFilters] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const list = usePagedList<Booking>((page, limit) => fetchBookings(page, limit, { ...filters, bookingNo: q, status }), [q, status, filters]);
  const d = (k: keyof ExtraFilters) => (v: any) => setDraft((x) => ({ ...x, [k]: v }));

  return (
    <>
      <ListScreen<Booking, number | null>
        list={list}
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search booking no"
        chips={{ options: STATUS_CHIPS, value: status, onChange: setStatus }}
        onFilterPress={() => {
          setDraft(filters);
          setShowFilters(true);
        }}
        filterCount={countFilters(filters)}
        onAdd={() => {
          setOpenId(null);
          setFormOpen(true);
        }}
        emptyTitle="No bookings"
        keyOf={(b, i) => String(b.id ?? i)}
        renderItem={(b) => (
          <RecordCard
            title={`${b.bookingNo || "Booking"}${b.bookingRef ? ` · ${b.bookingRef}` : ""}`}
            subtitle={[b.shipper, b.consignee].filter(Boolean).join(" → ")}
            status={{ label: b.bookingStatus || "DRAFT", tone: toneFor(b.bookingStatus || "DRAFT") }}
            lines={[
              [formatDate(b.bookingDate), typeLabel(b.shipmentType)].filter(Boolean).join(" · "),
              [b.originPort, b.destinationPort].filter(Boolean).join(" → ") || null,
              b.invoiceNo ? `Invoice ${b.invoiceNo}` : null,
            ]}
            onPress={() => {
              setOpenId(b.id ?? null);
              setFormOpen(true);
            }}
          />
        )}
      />

      <FilterSheet
        visible={showFilters}
        onClose={() => setShowFilters(false)}
        onApply={() => {
          setFilters(draft);
          setShowFilters(false);
        }}
        onClear={() => {
          setDraft({});
          setFilters({});
          setShowFilters(false);
        }}
      >
        <TextField label="Booking Ref" value={draft.bookingRef ?? ""} onChangeText={d("bookingRef")} />
        <TextField label="Invoice No" value={draft.invoiceNo ?? ""} onChangeText={d("invoiceNo")} />
        <TextField label="Container No" value={draft.cntrNo ?? ""} onChangeText={d("cntrNo")} autoCapitalize="characters" />
        <TextField label="SB No" value={draft.sbNo ?? ""} onChangeText={d("sbNo")} />
        <TextField label="HBL / HAWB No" value={draft.hblHawbNo ?? ""} onChangeText={d("hblHawbNo")} autoCapitalize="characters" />
        <TextField label="MBL / MAWB No" value={draft.mblMawbNo ?? ""} onChangeText={d("mblMawbNo")} autoCapitalize="characters" />
        <PickerField label="Shipment Type" value={draft.shipmentType} options={opts(SHIPMENT_TYPES)} onChange={d("shipmentType")} />
        <YmdField label="Booking From" value={draft.dateFrom} onChange={d("dateFrom")} />
        <YmdField label="Booking To" value={draft.dateTo} onChange={d("dateTo")} />
      </FilterSheet>

      <BookingFormModal visible={formOpen} bookingId={openId} onClose={() => setFormOpen(false)} onChanged={() => void list.refresh()} />
    </>
  );
}
