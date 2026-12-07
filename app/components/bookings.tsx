"use client";
import Link from "next/link";
import { useState } from "react";
import { Data, itemName } from "../lib/data";
import { Booking, errorText, customerId, money, payments, rooms, shortCode, sources, statuses, trips, types, visas } from "../lib/model";
import { database } from "../lib/supabase";
import { actionSpace, Badge, card, control, Field, Header, inputSpace, Notice, primary, secondary, Sheet } from "./ui";

export function Select({ value, onChange, options, blank }: {
  value: string; onChange: (value: string) => void; options: Record<string, string>; blank?: string;
}) {
  return <select className={control} style={inputSpace} value={value} onChange={event => onChange(event.target.value)}>
    {blank && <option value="">{blank}</option>}
    {Object.entries(options).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
  </select>;
}

export function BookingList({ data, bookings, reload, group = true }: {
  data: Data; bookings: Booking[]; reload: () => void; group?: boolean;
}) {
  const [selected, setSelected] = useState("");
  const booking = data.bookings.find(row => row.id === selected);
  const groups = new Map<string, Booking[]>();
  for (const row of bookings) {
    const id = (group && row.order_id) || row.id;
    const entries = groups.get(id) || [];
    entries.push(row);
    groups.set(id, entries);
  }
  if (!bookings.length) return <Notice>لا توجد حجوزات.</Notice>;
  return <div className="grid gap-3">
    {[...groups].map(([id, entries]) => <section key={id} className={card} style={{ padding: 14 }}>
      <div className="flex flex-wrap items-center gap-2" style={{ marginBottom: 8 }}>
        <b dir="ltr" className="text-gold-light">#{shortCode(entries[0])}</b>
        {entries.length > 1 && <span className="text-sm text-muted">{entries.length} بنود في الطلب</span>}
      </div>
      {entries.map((row, index) => <button key={row.id} type="button" onClick={() => setSelected(row.id)}
        className={`grid min-h-11 w-full gap-2 break-words text-start hover:text-gold-light sm:grid-cols-3 ${index ? "border-t border-line" : ""}`} style={{ padding: "10px 0" }}>
        <span className="grid min-w-0 gap-1"><strong>{row.customer_name || "—"}</strong><span dir="ltr" className="w-fit text-sm text-muted">{row.customer_phone || "—"}</span><span><Badge source={row.source} /></span></span>
        <span className="grid min-w-0 gap-1"><strong>{itemName(data, row)}</strong><span className="text-sm text-muted">{types[row.booking_type]} · {statuses[row.status]}</span><span dir="ltr" className="w-fit text-sm">{row.start_date} ← {row.end_date}</span></span>
        <span className="grid min-w-0 gap-1"><strong>{money(row.total, row.currency)}</strong><span className="text-sm text-muted">المدفوع {money(row.amount_paid, row.currency)}</span><span className="text-sm">المتبقي {money(row.balance_due, row.currency)}</span></span>
      </button>)}
    </section>)}
    {booking && <BookingDetails key={booking.id} data={data} booking={booking} reload={reload} close={() => setSelected("")} />}
  </div>;
}

function BookingDetails({ data, booking: b, reload, close }: { data: Data; booking: Booking; reload: () => void; close: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const finance = data.finance.find(row => row.booking_id === b.id);
  const currency = (amount: number) => money(amount, b.currency);
  const location = /^https?:\/\//i.test(b.pickup_location_url || "") ? b.pickup_location_url : null;
  const fields: [string, React.ReactNode][] = [
    ["رقم الحجز", b.id], ["رقم الطلب", b.order_id], ["المصدر", <Badge key="source" source={b.source} />],
    ["العميل", b.customer_name], ["رقم العميل", b.user_id || b.system_customer_id], ["الهاتف", b.customer_phone && <a key="phone" className="inline-flex min-h-11 items-center text-gold-light" href={`tel:${b.customer_phone}`} dir="ltr">{b.customer_phone}</a>],
    ["الخدمة", types[b.booking_type]], ["البند", itemName(data, b)], ["رقم البند", b.car_id || b.apartment_id || b.airport_service_id],
    ["بداية الحجز", b.start_date], ["نهاية الحجز (غير مشمولة)", b.end_date], ["الأيام", b.days],
    ["الحالة", cancelled ? statuses.cancelled : statuses[b.status]], ["طريقة الدفع", payments[b.payment_option]],
    ["العملة", b.currency], ["سعر الصرف", b.exchange_rate], ["سعر الوحدة", currency(b.unit_price)],
    ["الإضافات", currency(b.extras_total)], ["الخصم", currency(b.discount_amount)], ["الإجمالي", currency(b.total)],
    ["الإجمالي بالجنيه", money(b.total_egp)], ["المدفوع", currency(b.amount_paid)], ["المتبقي", currency(b.balance_due)],
    ["نوع المشوار", b.trip_type && trips[b.trip_type]], ["من", b.pickup_address], ["إلى", b.dropoff_address],
    ["رابط موقع الاستلام", location ? <a key="map" className="inline-flex min-h-11 items-center text-gold-light underline" href={location} target="_blank" rel="noreferrer">فتح الموقع ↗</a> : b.pickup_location_url],
    ["المطار", b.airport_name], ["رقم الرحلة", b.flight_number], ["وقت الخدمة", b.service_time],
    ["الركاب", b.passengers], ["المرافقون", b.companions?.filter(Boolean).join("، ")], ["اسم اللافتة", b.sign_name],
    ["الحقائب", b.bags], ["مقعد طفل", b.child_seat == null ? null : b.child_seat ? "نعم" : "لا"],
    ["بلد المسافر", b.traveler_country], ["التأشيرة", b.visa_status && visas[b.visa_status]], ["المستندات", b.documents_notes],
    ["الفندق", b.hotel_name], ["الغرفة", b.room_type && rooms[b.room_type]], ["عدد الغرف", b.rooms],
    ["المنطقة", data.zones.find(zone => zone.id === b.zone_id)?.name_ar || b.zone_id], ["أيام المنطقة", b.zone_days], ["رسوم المنطقة", b.zone_fee == null ? null : currency(b.zone_fee)],
    ["رقم المالك", b.owner_id], ["نسبة العمولة", b.commission_percent == null ? null : `${b.commission_percent}%`],
    ["العمولة بالجنيه", b.commission_egp == null ? null : money(b.commission_egp)], ["حصة المالك", b.owner_share_egp == null ? null : money(b.owner_share_egp)],
    ["تكلفة الوحدة", finance && money(finance.unit_cost_egp)], ["تكلفة الإضافات", finance && money(finance.extras_cost_egp)], ["التكلفة الإجمالية", finance && money(finance.total_cost_egp)],
    ["ملاحظات", b.notes], ["تاريخ الإنشاء", new Date(b.created_at).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" })],
  ];
  return <Sheet title={`حجز #${shortCode(b)}`} onClose={close}>
    {b.source === "system" && <div className="flex flex-wrap gap-2" style={{ marginBottom: 14 }}>
      <Link href={`/bookings/${b.id}/edit`} className={primary} style={actionSpace}>تعديل الحجز</Link>
      {b.status !== "cancelled" && !cancelled && <button disabled={busy} className={secondary} style={actionSpace} onClick={() => setConfirm(true)}>إلغاء الحجز</button>}
    </div>}
    {confirm && <div className="grid gap-2" style={{ marginBottom: 14 }}>
      <p>تأكيد إلغاء هذا الحجز؟</p>
      <div className="flex gap-2">
        <button disabled={busy} className={primary} style={actionSpace} onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const { error } = await database().from("bookings").update({ status: "cancelled" }).eq("id", b.id).eq("source", "system").select("id").single();
            if (error) throw error;
            setCancelled(true);
            setConfirm(false);
            reload();
          } catch (failure) { setError(errorText(failure)); }
          finally { setBusy(false); }
        }}>{busy ? "جارٍ الإلغاء…" : "تأكيد الإلغاء"}</button>
        <button disabled={busy} className={secondary} style={actionSpace} onClick={() => setConfirm(false)}>رجوع</button>
      </div>
    </div>}
    {error && <Notice error>{error}</Notice>}
    <dl className="grid gap-2 sm:grid-cols-2">
      {fields.map(([label, value]) => <div className={card} style={{ padding: "8px 12px" }} key={label}>
        <dt className="text-sm text-muted">{label}</dt><dd className="whitespace-pre-wrap break-all">{value ?? "—"}</dd>
      </div>)}
    </dl>
  </Sheet>;
}

export function Bookings({ data, reload }: { data: Data; reload: () => void }) {
  const [filters, setFilters] = useState({ query: "", source: "", type: "", status: "", from: "", to: "" });
  const change = (key: keyof typeof filters, value: string) => setFilters(current => ({ ...current, [key]: value }));
  const query = filters.query.trim().toLowerCase();
  const codes = new Map(data.customers.filter(customer => customer.customer_code).map(customer => [customer.id, customer.customer_code]));
  const rows = data.bookings.filter(row =>
    (!filters.source || row.source === filters.source) && (!filters.type || row.booking_type === filters.type) &&
    (!filters.status || row.status === filters.status) && (!filters.from || row.start_date >= filters.from) &&
    (!filters.to || row.start_date <= filters.to) &&
    (!query || [row.customer_name, row.customer_phone, codes.get(customerId(row, "website") || ""), shortCode(row)].some(value => value?.toLowerCase().includes(query))));
  return <>
    <Header title="الحجوزات"><Link href="/bookings/new" className={primary} style={actionSpace}>حجز جديد ←</Link></Header>
    <div className={`${card} grid gap-3 sm:grid-cols-3`} style={{ padding: 14, marginBottom: 14 }}>
      <Field label="بحث بالاسم أو الهاتف أو كود العميل"><input className={control} style={inputSpace} value={filters.query} onChange={event => change("query", event.target.value)} /></Field>
      <Field label="المصدر"><Select value={filters.source} onChange={value => change("source", value)} options={sources} blank="الكل" /></Field>
      <Field label="الخدمة"><Select value={filters.type} onChange={value => change("type", value)} options={types} blank="الكل" /></Field>
      <Field label="الحالة"><Select value={filters.status} onChange={value => change("status", value)} options={statuses} blank="الكل" /></Field>
      <Field label="بداية الحجز من"><input type="date" className={control} style={inputSpace} value={filters.from} onChange={event => change("from", event.target.value)} /></Field>
      <Field label="بداية الحجز إلى"><input type="date" className={control} style={inputSpace} value={filters.to} onChange={event => change("to", event.target.value)} /></Field>
    </div>
    <BookingList data={data} bookings={rows} reload={reload} />
  </>;
}
