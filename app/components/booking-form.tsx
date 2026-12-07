"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { airports } from "../lib/airports";
import { Data } from "../lib/data";
import { saveBooking } from "../lib/save-booking";
import { Booking, Customer, Kind, addDays, dateInCairo, daysBetween, errorText, itemFields, money, payments, rooms, statuses, trips, types, visas } from "../lib/model";
import { Select } from "./bookings";
import { CustomerForm, matchesCustomer } from "./customers";
import { actionSpace, Actions, Badge, card, control, Field, Header, inputSpace, Notice, primary, secondary } from "./ui";

function initial(booking?: Booking) {
  return {
    kind: booking?.booking_type || "car" as Kind,
    item: booking && booking.booking_type !== "hotel" ? booking[itemFields[booking.booking_type]] || "" : "",
    trip: booking?.trip_type || "private",
    start: booking?.start_date || dateInCairo(), end: booking?.end_date || "",
    airport: booking?.airport_name || "", pickup: booking?.pickup_address || "",
    map: booking?.pickup_location_url || "", dropoff: booking?.dropoff_address || "",
    flight: booking?.flight_number || "", time: booking?.service_time?.slice(0, 5) || "",
    passengers: String(booking?.passengers ?? 1), bags: String(booking?.bags ?? 0), sign: booking?.sign_name || "",
    child: booking?.child_seat ?? false, companions: booking?.companions || [],
    zone: booking?.zone_id || "", zoneDays: String(booking?.zone_days ?? 1),
    country: booking?.traveler_country || "", visa: (booking?.visa_status || "") as NonNullable<Booking["visa_status"]> | "",
    documents: booking?.documents_notes || "", notes: booking?.notes || "",
    hotel: booking?.hotel_name || "", room: booking?.room_type || "double", roomCount: String(booking?.rooms ?? 1),
    currency: booking?.currency || "EGP", override: booking ? String(booking.total) : "",
    unit: booking ? String(booking.unit_price) : "", paid: String(booking?.amount_paid ?? 0),
    payment: booking?.payment_option || "on_arrival", status: booking?.status || "reserved",
    extras: [] as string[], keepExtras: Boolean(booking),
  };
}
type Draft = ReturnType<typeof initial>;
type TextKey = { [K in keyof Draft]: Draft[K] extends string ? K : never }[keyof Draft];

function AirportInput({ value, setValue }: { value: string; setValue: (value: string) => void }) {
  const [search, setSearch] = useState("");
  const [other, setOther] = useState(Boolean(value && !airports.some(airport => airport.label === value)));
  const filtered = airports.filter(airport => airport.key === "other" || airport.label.toLowerCase().includes(search.trim().toLowerCase()) || airport.label === value);
  return <>
    <Field label="بحث في مطارات مصر"><input className={control} style={inputSpace} value={search} onChange={event => setSearch(event.target.value)} placeholder="اسم المطار أو الرمز" /></Field>
    <Field label="المطار"><Select blank="اختر المطار" options={Object.fromEntries(filtered.map(airport => [airport.key, airport.label]))}
      value={other ? "other" : airports.find(airport => airport.label === value)?.key || ""}
      onChange={key => { setOther(key === "other"); setValue(airports.find(airport => airport.key === key && key !== "other")?.label || ""); }} /></Field>
    {other && <Field label="اسم المطار الآخر"><input required className={control} style={inputSpace} value={value} onChange={event => setValue(event.target.value)} /></Field>}
  </>;
}

export function BookingForm({ data, booking, reload }: { data: Data; booking?: Booking; reload: () => void }) {
  const router = useRouter();
  const [draft, setDraft] = useState(() => initial(booking));
  const [step, setStep] = useState(booking ? 3 : 1);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<Customer>();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const id = useRef(booking?.id);
  function change<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft(current => ({ ...current, [key]: value }));
  }
  const d = draft;
  const car = d.kind === "car";
  const airport = d.kind === "airport";
  const hotel = d.kind === "hotel";
  const arrival = car && d.trip === "arrival";
  const departure = car && d.trip === "departure";
  const single = airport || (car && d.trip !== "daily");
  const end = single ? addDays(d.start, 1) : d.end;
  const days = daysBetween(d.start, end);
  const itemField = d.kind !== "hotel" ? itemFields[d.kind] : null;
  const catalog = d.kind === "hotel" ? [] : data.catalog[d.kind].filter(item => item.active || item.id === d.item);
  const item = catalog.find(item => item.id === d.item);
  const zone = data.zones.find(zone => car && zone.id === d.zone);
  const usd = d.currency === "USD";
  const rate = usd ? (booking?.currency === "USD" ? Number(booking.exchange_rate) : data.rate) : 1;
  const zoneDays = zone ? Number(d.zoneDays) : 0;
  const zoneTotal = zone ? Number(usd ? zone.fee_usd : zone.fee_egp) * zoneDays : 0;
  const validExtras = data.extras.filter(extra => extra.active && (!extra.applies_to || extra.applies_to === d.kind));
  const selectedExtras = validExtras.filter(extra => d.extras.includes(extra.id));
  const extras = d.keepExtras && booking ? Number(booking.extras_total) :
    selectedExtras.reduce((sum, extra) => sum + Number(usd ? extra.price_usd : extra.price_egp) * (extra.per_day ? days : 1), 0);
  const existingFinance = data.finance.find(row => row.booking_id === booking?.id);
  const extrasCost = d.keepExtras && booking ? Number(existingFinance?.extras_cost_egp ?? 0) :
    selectedExtras.reduce((sum, extra) => sum + Number(data.costs.find(cost => cost.extra_id === extra.id)?.cost_egp ?? 0) * (extra.per_day ? days : 1), 0);
  const unit = d.unit === "" ? Number((usd ? item?.price_usd : item?.price_egp) ?? 0) : Number(d.unit);
  const unitCost = Number(existingFinance?.unit_cost_egp ?? (itemField && data.costs.find(cost => cost[itemField] === item?.id)?.cost_egp) ?? 0);
  const discount = booking?.currency === d.currency ? Number(booking.discount_amount) : 0;
  const round = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;
  const estimate = round(unit * days + extras + zoneTotal - discount);
  const total = d.override.trim() === "" ? estimate : Number(d.override);
  const paid = Number(d.paid);
  const companionsCount = Math.max(0, Math.min(99, Math.floor(Number(d.passengers) || 1) - 1));

  function text(label: string, key: TextKey, type = "text", required = false, limits?: { min: number; max?: number; step?: string }) {
    return <Field label={label}><input className={control} style={inputSpace} type={type} required={required} {...limits}
      value={d[key]} onChange={event => change(key, event.target.value as Draft[typeof key])} /></Field>;
  }
  function notes(label: string, key: "documents" | "notes") {
    return <Field label={label}><textarea className={control} style={inputSpace} rows={3} value={d[key]} onChange={event => change(key, event.target.value)} /></Field>;
  }
  function validateDetails() {
    if (days < 1) return "يجب أن يكون تاريخ النهاية بعد البداية.";
    if ((arrival || departure || airport) && !d.airport.trim()) return "اختر المطار.";
    if (car && ((!arrival && !d.pickup.trim()) || (!departure && !d.dropoff.trim()))) return "أدخل عنوان الاستلام وعنوان الوصول.";
    if (car && d.map && !/^https?:\/\//i.test(d.map)) return "أدخل رابط موقع يبدأ بـ https أو http.";
    if (zone && (!Number.isInteger(zoneDays) || zoneDays < 1 || zoneDays > days)) return "أيام المنطقة يجب أن تكون ضمن مدة الحجز.";
    if (hotel && !d.hotel.trim()) return "اسم الفندق مطلوب.";
    return "";
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const problem = step === 1 && !chosen ? "اختر العميل أولاً." :
      step === 2 && !hotel && !item ? "اختر بند الخدمة." :
      step >= 3 ? validateDetails() : "";
    if (problem) { setError(problem); return; }
    if (step < 4) { setStep(value => value + 1); return; }
    if (!hotel && !item) { setError("اختر بند الخدمة."); return; }
    if (!Number.isFinite(rate) || rate <= 0) { setError("سعر صرف الدولار غير متاح في الإعدادات."); return; }
    if (![total, paid, unit, extras, zoneTotal].every(value => Number.isFinite(value) && value >= 0) || paid > total) {
      setError("تحقق من المبالغ. المبلغ المدفوع يجب ألا يتجاوز الإجمالي."); return;
    }
    if (!booking && !chosen) return;
    setBusy(true);
    try {
      id.current ??= crypto.randomUUID();
      const customer = booking ? {} : {
        user_id: chosen?.source === "website" ? chosen.id : null,
        system_customer_id: chosen?.source === "system" ? chosen.id : null,
        customer_name: chosen?.full_name || "", customer_phone: chosen?.phone || null,
      };
      await saveBooking(id.current, Boolean(booking), {
        ...customer, booking_type: d.kind,
        car_id: car ? d.item : null, apartment_id: d.kind === "apartment" ? d.item : null, airport_service_id: airport ? d.item : null,
        start_date: d.start, end_date: end, notes: d.notes.trim() || null,
        currency: d.currency, exchange_rate: rate, unit_price: unit, extras_total: round(extras), discount_amount: discount,
        total: round(total), status: d.status, payment_option: d.payment, amount_paid: round(paid),
        trip_type: car ? d.trip : null, airport_name: arrival || departure || airport ? d.airport.trim() : null,
        pickup_address: car ? (arrival ? d.airport : d.pickup).trim() : null,
        dropoff_address: car ? (departure ? d.airport : d.dropoff).trim() : null,
        pickup_location_url: car ? d.map.trim() || null : null,
        flight_number: arrival || departure || airport ? d.flight.trim() || null : null,
        service_time: car || airport ? d.time || null : null,
        passengers: car || airport ? Number(d.passengers) : null,
        sign_name: car || airport ? d.sign.trim() || null : null, bags: car || airport ? Number(d.bags) : null,
        child_seat: car ? d.child : null,
        companions: car ? Array.from({ length: companionsCount }, (_, index) => d.companions[index]?.trim() || "").filter(Boolean) : [],
        traveler_country: airport ? d.country.trim() || null : null,
        visa_status: airport ? d.visa || null : null, documents_notes: airport ? d.documents.trim() || null : null,
        hotel_name: hotel ? d.hotel.trim() : null, room_type: hotel ? d.room : null, rooms: hotel ? Number(d.roomCount) : null,
        zone_id: zone?.id || null, zone_days: zoneDays, zone_fee: round(zoneTotal),
      }, { unit_cost_egp: unitCost, extras_cost_egp: round(extrasCost), total_cost_egp: round(unitCost * days + extrasCost) }, Boolean(item?.owner_id));
      router.replace("/bookings");
    } catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }

  const customers = data.customers.filter(customer => matchesCustomer(customer, query.trim().toLowerCase()));
  return <>
    <Link href="/bookings" className="inline-flex min-h-11 items-center text-gold-light">→ الحجوزات</Link>
    <Header title={booking ? "تعديل الحجز" : "حجز جديد"} />
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="خطوات الحجز" style={{ marginBottom: 14 }}>
      {["العميل", "الخدمة", "التفاصيل", "السعر"].map((label, index) => <span key={label} aria-current={step === index + 1 ? "step" : undefined}
        className={`rounded-xl border border-line text-center text-sm font-semibold ${step === index + 1 ? "bg-gold text-navy" : "text-muted"}`} style={{ padding: 8 }}>{label}</span>)}
    </div>
    <form className="grid gap-3" onSubmit={submit}>
      <fieldset disabled={busy} className={`${card} grid gap-3`} style={{ padding: 14 }}>
        {step === 1 && <>
          <Field label="بحث بالاسم أو الهاتف أو كود العميل"><input className={control} style={inputSpace} value={query} onChange={event => setQuery(event.target.value)} /></Field>
          {chosen && <div className="flex flex-wrap items-center gap-2 text-gold-light">العميل المختار <b>{chosen.full_name}</b><Badge source={chosen.source} /></div>}
          <div className="grid max-h-64 gap-1 overflow-y-auto">
            {customers.map(customer => <button key={customer.source + customer.id} type="button" onClick={() => setChosen(customer)}
              className={`${secondary} flex-wrap justify-between gap-2 text-start`} style={actionSpace}>
              <span className="min-w-0 break-words">{customer.full_name || "—"} <bdi className="text-sm text-muted">{customer.phone || customer.customer_code}</bdi></span><Badge source={customer.source} />
            </button>)}
            {!customers.length && <Notice>لا يوجد عملاء مطابقون.</Notice>}
          </div>
          <button type="button" className={secondary} style={actionSpace} onClick={() => setAdding(true)}>إضافة عميل للسيستم</button>
        </>}
        {step === 2 && <>
          <Field label="نوع الخدمة"><Select options={types} value={d.kind} onChange={value => setDraft(current => ({
            ...current, kind: value as Kind, item: "", extras: [], unit: "", override: "", status: value === "hotel" ? "requested" : "reserved",
          }))} /></Field>
          {!hotel && <Field label="البند"><Select value={d.item} blank="اختر بند الخدمة" onChange={value => change("item", value)}
            options={Object.fromEntries(catalog.map(entry => [entry.id, entry.name_ar]))} /></Field>}
          {!hotel && !catalog.length && <Notice>لا توجد بنود نشطة لهذه الخدمة.</Notice>}
        </>}
        {step === 3 && <div className="grid gap-3 sm:grid-cols-2">
          {car && <Field label="نوع المشوار"><Select options={trips} value={d.trip} onChange={value => change("trip", value as Draft["trip"])} /></Field>}
          {text(hotel ? "تاريخ الوصول" : "تاريخ البداية", "start", "date", true)}
          {!single && text("تاريخ النهاية (غير مشمول)", "end", "date", true)}
          {(arrival || departure || airport) && <>
            <AirportInput key={d.kind + d.trip} value={d.airport} setValue={value => change("airport", value)} />
            {text("رقم الرحلة", "flight")}
          </>}
          {(car || airport) && text("وقت الخدمة", "time", "time")}
          {car && <>
            {!arrival && text("عنوان الاستلام", "pickup", "text", true)}
            {!departure && text("عنوان الوصول", "dropoff", "text", true)}
            {text("رابط موقع الاستلام", "map", "url")}
          </>}
          {(car || airport) && <>
            {text("عدد الركاب", "passengers", "number", true, { min: 1, max: 100 })}
            {text("اسم اللافتة", "sign")}{text("عدد الحقائب", "bags", "number", true, { min: 0 })}
          </>}
          {car && <>
            {Array.from({ length: companionsCount }, (_, index) => <Field key={index} label={`اسم المرافق ${index + 1}`}>
              <input className={control} style={inputSpace} value={d.companions[index] || ""} onChange={event => {
                const names = [...d.companions]; names[index] = event.target.value; change("companions", names);
              }} />
            </Field>)}
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-gold" checked={d.child} onChange={event => change("child", event.target.checked)} />مقعد طفل</label>
            <Field label="منطقة خارج القاهرة"><Select value={d.zone} blank="بدون رسوم منطقة" onChange={value => change("zone", value)}
              options={Object.fromEntries(data.zones.filter(entry => entry.active || entry.id === d.zone).map(entry => [entry.id, entry.name_ar]))} /></Field>
            {zone && text("أيام المنطقة", "zoneDays", "number", true, { min: 1, max: Math.max(1, days) })}
          </>}
          {airport && <>
            {text("بلد المسافر", "country")}
            <Field label="حالة التأشيرة"><Select value={d.visa} blank="اختر الحالة" options={visas} onChange={value => change("visa", value as Draft["visa"])} /></Field>
            {notes("ملاحظات المستندات", "documents")}
          </>}
          {hotel && <>
            {text("اسم الفندق", "hotel", "text", true)}
            <Field label="نوع الغرفة"><Select value={d.room} options={rooms} onChange={value => change("room", value as Draft["room"])} /></Field>
            {text("عدد الغرف", "roomCount", "number", true, { min: 1 })}
          </>}
          {notes("ملاحظات الحجز", "notes")}
        </div>}
        {step === 4 && <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="العملة"><Select options={{ EGP: "جنيه مصري", USD: "دولار أمريكي" }} value={d.currency} onChange={value => setDraft(current => ({
              ...current, currency: value as Draft["currency"], unit: "", override: "", paid: "0",
              keepExtras: Boolean(booking && value === booking.currency && current.keepExtras),
            }))} /></Field>
            <Field label={`سعر الوحدة (سعر القائمة ${money(Number((usd ? item?.price_usd : item?.price_egp) ?? 0), d.currency)})`}>
              <input className={control} style={inputSpace} type="number" min="0" step="0.01" value={d.unit}
                onChange={event => change("unit", event.target.value)} placeholder={String(unit)} />
            </Field>
            {text("إجمالي يدوي (اختياري)", "override", "number", false, { min: 0, step: "0.01" })}
            {text("المبلغ المدفوع", "paid", "number", true, { min: 0, step: "0.01" })}
            <Field label="خيار الدفع"><Select options={payments} value={d.payment} onChange={value => change("payment", value as Draft["payment"])} /></Field>
            <Field label="الحالة"><Select options={Object.fromEntries(Object.entries(statuses).filter(([key]) => key !== "pending" && (key !== "requested" || hotel)))}
              value={d.status} onChange={value => change("status", value as Draft["status"])} /></Field>
          </div>
          {d.keepExtras && booking && <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" className="size-5 accent-gold" checked onChange={() => change("keepExtras", false)} />الاحتفاظ بإجمالي الإضافات المحفوظ
          </label>}
          {!d.keepExtras && validExtras.length > 0 && <div className="grid gap-1">
            <h2 className="font-bold">الإضافات</h2>
            {validExtras.map(extra => <label key={extra.id} className="flex min-h-11 items-center gap-2">
              <input type="checkbox" className="size-5 accent-gold" checked={d.extras.includes(extra.id)}
                onChange={event => change("extras", event.target.checked ? [...d.extras, extra.id] : d.extras.filter(id => id !== extra.id))} />
              <span>{extra.name_ar} · {money(usd ? extra.price_usd : extra.price_egp, d.currency)}{extra.per_day ? " / يوم" : ""}</span>
            </label>)}
          </div>}
          <div className="grid gap-1 rounded-xl border border-line bg-navy text-sm" style={{ padding: 12 }}>
            <p>{days} يوم · الإضافات {money(extras, d.currency)} · رسوم المنطقة {money(zoneTotal, d.currency)}</p>
            {usd && <p className="text-muted">سعر الصرف {rate || "غير متاح"} جنيه للدولار</p>}
            <p>السعر المحسوب {money(estimate, d.currency)}</p>
            <p className="font-bold text-gold-light">الإجمالي {money(total, d.currency)} · المتبقي {money(round(total - paid), d.currency)}</p>
          </div>
        </>}
      </fieldset>
      {error && <Notice error>{error}</Notice>}
      <Actions>
        {step > (booking ? 3 : 1) && <button type="button" className={secondary} style={actionSpace} disabled={busy}
          onClick={() => { setError(""); setStep(value => value - 1); }}>→ السابق</button>}
        <button type="submit" className={primary} style={actionSpace} disabled={busy}>{busy ? "جارٍ الحفظ…" : step === 4 ? "حفظ الحجز" : "التالي ←"}</button>
      </Actions>
    </form>
    {adding && <CustomerForm close={() => setAdding(false)} saved={customer => { setChosen(customer); setAdding(false); reload(); }} />}

  </>;
}
