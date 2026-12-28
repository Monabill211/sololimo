"use client";
import Link from "next/link";
import { useState } from "react";
import { Data, itemName } from "../lib/data";
import { Booking, addDays, customerId, errorText, money, payments, rooms, shortCode, sources, statuses, trips, types, visas } from "../lib/model";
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

const inclusiveEnd = (row: Booking) => (row.days <= 1 ? row.start_date : addDays(row.end_date, -1));
const round = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;

function parseManualExpenseEgp(b: Booking, maxCostEgp: number) {
  const match = b.notes?.match(/\[مصاريف(?:\s+مخصومة)?:\s*([^\]]+)\]/);
  if (!match) return 0;
  const normalized = match[1]
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660))
    .replace(/٬/g, "")
    .replace(/٫/g, ".");
  const numMatch = normalized.replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  if (!numMatch) return 0;
  const amount = Number(numMatch[0]);
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const egp = b.currency === "USD" ? amount * Number(b.exchange_rate || 1) : amount;
  return Math.min(round(egp), maxCostEgp);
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
        <span className="grid min-w-0 gap-1">
          <strong>{row.customer_name || "—"}</strong>
          <span dir="ltr" className="w-fit text-sm text-muted">{row.customer_phone || "—"}</span>
          <span><Badge source={row.source} /></span>
        </span>
        <span className="grid min-w-0 gap-1">
          <strong>{itemName(data, row)}</strong>
          <span className="text-sm text-muted">{types[row.booking_type]} · {statuses[row.status]}</span>
          <span dir="ltr" className="w-fit text-sm">
            {row.days <= 1 ? row.start_date : `${row.start_date} ← ${inclusiveEnd(row)}`}
          </span>
        </span>
        <span className="grid min-w-0 gap-1">
          <strong>{money(row.total, row.currency)}</strong>
          <span className="text-sm text-muted">المدفوع {money(row.amount_paid, row.currency)}</span>
          <span className="text-sm">المتبقي {money(row.balance_due, row.currency)}</span>
        </span>
      </button>)}
    </section>)}
    {booking && <BookingDetails key={booking.id} data={data} booking={booking} reload={reload} close={() => setSelected("")} />}
  </div>;
}

type FieldItem = [string, React.ReactNode];

function FieldGrid({ items }: { items: FieldItem[] }) {
  const visible = items.filter(([, value]) => value !== null && value !== undefined && value !== "");
  if (!visible.length) return null;
  return (
    <dl className="grid gap-2 sm:grid-cols-2">
      {visible.map(([label, value]) => (
        <div className={card} style={{ padding: "8px 12px" }} key={label}>
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="whitespace-pre-wrap break-words font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function BookingDetails({ data, booking: b, reload, close }: { data: Data; booking: Booking; reload: () => void; close: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<"cancel" | "delete" | null>(null);
  const [cancelled, setCancelled] = useState(false);

  const finance = data.finance.find(row => row.booking_id === b.id);
  const currency = (amount: number) => money(amount, b.currency);
  const location = /^https?:\/\//i.test(b.pickup_location_url || "") ? b.pickup_location_url : null;
  const endDisplay = inclusiveEnd(b);

  const grossEgp = Number(b.total_egp);
  const totalCostEgp = Number(finance?.total_cost_egp ?? 0);
  const manualCostEgp = parseManualExpenseEgp(b, totalCostEgp);
  const dbCostEgp = Math.max(0, round(totalCostEgp - manualCostEgp));
  const dbExtrasCostEgp = Math.max(0, round(Number(finance?.extras_cost_egp ?? 0) - manualCostEgp));
  const netEgp = round(grossEgp - totalCostEgp);

  const cleanNotes = b.notes
    ?.replace(/\s*\|\s*\[مصاريف(?:\s+مخصومة)?:[^\]]+\]/g, "")
    .replace(/\[مصاريف(?:\s+مخصومة)?:[^\]]+\]\s*\|?\s*/g, "")
    .trim() || null;

  const mainFields: FieldItem[] = [
    ["العميل", b.customer_name || "—"],
    ["الهاتف", b.customer_phone && <a key="phone" className="inline-flex min-h-8 items-center text-gold-light" href={`tel:${b.customer_phone}`} dir="ltr">{b.customer_phone}</a>],
    ["الخدمة والبند", `${types[b.booking_type]} — ${itemName(data, b)}`],
    ["الحالة", cancelled ? statuses.cancelled : statuses[b.status]],
    ["التاريخ", b.days <= 1 ? `${b.start_date} (يوم واحد)` : `${b.start_date} ← ${endDisplay} (${b.days} أيام)`],
    ["وقت الخدمة", b.service_time?.slice(0, 5)],
    ["ملاحظات", cleanNotes],
  ];

  const moneyFields: FieldItem[] = [
    ["الإجمالي (قبل المصاريف)", b.currency === "EGP" ? money(grossEgp) : `${currency(b.total)} (${money(grossEgp)})`],
    ["المدفوع", currency(b.amount_paid)],
    ["المتبقي", currency(b.balance_due)],
    ["طريقة الدفع", payments[b.payment_option]],
    ["مصاريف  (تكلفة التجارية)", dbCostEgp > 0 ? money(dbCostEgp) : null],
    ["مصاريف ساعة الحجز", manualCostEgp > 0 ? money(manualCostEgp) : null],
    ["إجمالي المصاريف المخصومة", dbCostEgp > 0 && manualCostEgp > 0 ? money(totalCostEgp) : null],
    ["الصافي بعد المصاريف", totalCostEgp > 0 ? <span key="net" className="font-bold text-gold-light">{money(netEgp)}</span> : null],
  ];

  const serviceFields: FieldItem[] = [
    ["نوع المشوار", b.trip_type && trips[b.trip_type]],
    ["عنوان السكن", b.pickup_address],
    ["رابط موقع السكن", location ? <a key="map" className="inline-flex min-h-8 items-center text-gold-light underline" href={location} target="_blank" rel="noreferrer">فتح الموقع ↗</a> : b.pickup_location_url],
    ["المطار", b.airport_name],
    ["رقم الرحلة", b.flight_number],
    ["الركاب", b.passengers],
    ["الحقائب", b.bags != null && b.bags > 0 ? b.bags : null],
    ["اسم اللافتة", b.sign_name],
    ["المنطقة", data.zones.find(zone => zone.id === b.zone_id)?.name_ar],
    ["أيام المنطقة", b.zone_days && b.zone_days > 0 ? b.zone_days : null],
    ["رسوم المنطقة", b.zone_fee && Number(b.zone_fee) > 0 ? currency(b.zone_fee) : null],
    ["الفندق", b.hotel_name],
    ["الغرفة", b.room_type && rooms[b.room_type]],
    ["عدد الغرف", b.rooms],
    ["بلد المسافر", b.traveler_country],
    ["التأشيرة", b.visa_status && visas[b.visa_status]],
    ["ملاحظات المستندات", b.documents_notes],
  ];

  const extraFields: FieldItem[] = [
    ["المصدر", <Badge key="source" source={b.source} />],
    ["سعر الوحدة", currency(b.unit_price)],
    ["الإضافات", Number(b.extras_total) > 0 ? currency(b.extras_total) : null],
    ["الخصم", Number(b.discount_amount) > 0 ? currency(b.discount_amount) : null],
    ["سعر الصرف", b.currency === "USD" ? b.exchange_rate : null],
    ["تكلفة الوحدة ( السعر التجاري)", finance && Number(finance.unit_cost_egp) > 0 ? money(finance.unit_cost_egp) : null],
    ["تكلفة الإضافات ", dbExtrasCostEgp > 0 ? money(dbExtrasCostEgp) : null],
    ["نسبة العمولة", b.commission_percent != null ? `${b.commission_percent}%` : null],
    ["العمولة بالجنيه", b.commission_egp != null ? money(b.commission_egp) : null],
    ["حصة المالك", b.owner_share_egp != null ? money(b.owner_share_egp) : null],
    ["تاريخ الإنشاء", new Date(b.created_at).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" })],
  ];

  return <Sheet title={`حجز #${shortCode(b)}`} onClose={close}>
    <div className="flex flex-wrap gap-2" style={{ marginBottom: 14 }}>
      {b.source === "system" && (
        <Link href={`/bookings/${b.id}/edit`} className={primary} style={actionSpace}>تعديل الحجز</Link>
      )}
      {b.source === "system" && b.status !== "cancelled" && !cancelled && (
        <button disabled={busy} className={secondary} style={actionSpace} onClick={() => setConfirm("cancel")}>إلغاء الحجز</button>
      )}
      <button disabled={busy} className={`${secondary} text-red-400`} style={actionSpace} onClick={() => setConfirm("delete")}>حذف الحجز</button>
    </div>

    {confirm === "cancel" && <div className="grid gap-2" style={{ marginBottom: 14 }}>
      <p>تأكيد إلغاء هذا الحجز؟</p>
      <div className="flex gap-2">
        <button disabled={busy} className={primary} style={actionSpace} onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const { error } = await database().from("bookings").update({ status: "cancelled" }).eq("id", b.id).eq("source", "system").select("id").single();
            if (error) throw error;
            setCancelled(true);
            setConfirm(null);
            reload();
          } catch (failure) { setError(errorText(failure)); }
          finally { setBusy(false); }
        }}>{busy ? "جارٍ الإلغاء…" : "تأكيد الإلغاء"}</button>
        <button disabled={busy} className={secondary} style={actionSpace} onClick={() => setConfirm(null)}>رجوع</button>
      </div>
    </div>}

    {confirm === "delete" && <div className="grid gap-2" style={{ marginBottom: 14 }}>
      <p className="text-red-400">تأكيد حذف هذا الحجز نهائياً؟ لا يمكن التراجع عن هذا الإجراء.</p>
      <div className="flex gap-2">
        <button disabled={busy} className={`${primary} bg-red-600 text-white`} style={actionSpace} onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const { error } = await database().from("bookings").delete().eq("id", b.id).select("id").single();
            if (error) throw error;
            reload();
            close();
          } catch (failure) { setError(errorText(failure)); }
          finally { setBusy(false); }
        }}>{busy ? "جارٍ الحذف…" : "تأكيد الحذف"}</button>
        <button disabled={busy} className={secondary} style={actionSpace} onClick={() => setConfirm(null)}>رجوع</button>
      </div>
    </div>}

    {error && <Notice error>{error}</Notice>}

    <div className="grid gap-4">
      <section className="grid gap-2">
        <h3 className="text-sm font-bold text-gold-light">البيانات الأساسية</h3>
        <FieldGrid items={mainFields} />
      </section>

      <section className="grid gap-2">
        <h3 className="text-sm font-bold text-gold-light">الحساب والمصاريف</h3>
        <FieldGrid items={moneyFields} />
      </section>

      {serviceFields.some(([, v]) => v !== null && v !== undefined && v !== "") && (
        <section className="grid gap-2">
          <h3 className="text-sm font-bold text-gold-light">تفاصيل الخدمة</h3>
          <FieldGrid items={serviceFields} />
        </section>
      )}

      <details className="rounded-xl border border-line" style={{ padding: 10 }}>
        <summary className="cursor-pointer text-sm font-semibold text-muted">تفاصيل إضافية (السعر، العمولة، الإنشاء)</summary>
        <div style={{ marginTop: 10 }}>
          <FieldGrid items={extraFields} />
        </div>
      </details>
    </div>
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