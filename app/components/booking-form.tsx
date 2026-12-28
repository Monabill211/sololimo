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

const round = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;

function initial(booking?: Booking) {
  return {
    kind: booking?.booking_type || ("car" as Kind),
    item: booking && booking.booking_type !== "hotel" ? booking[itemFields[booking.booking_type]] || "" : "",
    trip: booking?.trip_type || "private",
    start: booking?.start_date || dateInCairo(),
    end: booking?.end_date ? addDays(booking.end_date, -1) : "",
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

function calcService(d: Draft, data: Data, booking?: Booking) {
  const car = d.kind === "car";
  const airport = d.kind === "airport";
  const hotel = d.kind === "hotel";
  const arrival = car && d.trip === "arrival";
  const departure = car && d.trip === "departure";
  const single = airport || (car && d.trip !== "daily");
  const end = single ? addDays(d.start, 1) : (d.end ? addDays(d.end, 1) : "");
  const days = end ? daysBetween(d.start, end) : 0;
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
  const estimate = round(unit * days + extras + zoneTotal - discount);

  return {
    car, airport, hotel, arrival, departure, single, end, days,
    catalog, item, zone, usd, rate, zoneDays, zoneTotal,
    validExtras, extras, extrasCost, unit, unitCost, discount, estimate,
  };
}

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
  const [services, setServices] = useState<Draft[]>([]);
  const [expenses, setExpenses] = useState("0");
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
  const currentCalc = calcService(d, data, booking);
  const {
    car, airport, hotel, arrival, departure, single, days,
    catalog, item, zone, usd, rate, zoneDays, zoneTotal,
    validExtras, extras, extrasCost, unit, unitCost, estimate,
  } = currentCalc;

  const previousCalcs = services.map(s => ({ draft: s, calc: calcService({ ...s, currency: d.currency }, data) }));
  const previousTotal = previousCalcs.reduce((sum, s) => sum + s.calc.estimate, 0);
  const expensesAmount = Math.max(0, Number(expenses) || 0);
  const expensesCostEgp = usd ? round(expensesAmount * rate) : round(expensesAmount);

  // التكاليف القادمة من قاعدة البيانات (تكلفة الوحدة × الأيام + تكلفة الإضافات) لكل الخدمات
  const previousDbCostEgp = previousCalcs.reduce((sum, s) => sum + s.calc.unitCost * s.calc.days + s.calc.extrasCost, 0);
  const dbCostEgp = round(previousDbCostEgp + unitCost * days + extrasCost);
  const totalCostsEgp = round(dbCostEgp + expensesCostEgp);

  // الإجمالي على العميل بدون إضافة المصاريف
  const grandEstimate = round(previousTotal + estimate);
  const total = d.override.trim() === "" ? grandEstimate : Number(d.override);
  const totalEgp = usd ? round(total * rate) : round(total);
  const netProfitEgp = round(totalEgp - totalCostsEgp);
  const paid = Number(d.paid);

  function text(label: string, key: TextKey, type = "text", required = false, limits?: { min: number; max?: number; step?: string }) {
    return <Field label={label}><input className={control} style={inputSpace} type={type} required={required} {...limits}
      value={d[key]} onChange={event => change(key, event.target.value as Draft[typeof key])} /></Field>;
  }
  function notes(label: string, key: "documents" | "notes") {
    return <Field label={label}><textarea className={control} style={inputSpace} rows={3} value={d[key]} onChange={event => change(key, event.target.value)} /></Field>;
  }
  function validateDetails() {
    if (!single && !d.end) return "أدخل تاريخ النهاية.";
    if (days < 1) return "يجب أن يكون تاريخ النهاية مساوياً أو بعد تاريخ البداية.";
    if ((arrival || departure || airport) && !d.airport.trim()) return "اختر المطار.";
    if (car && !arrival && !d.pickup.trim()) return "أدخل عنوان السكن.";
    if (car && d.map && !/^https?:\/\//i.test(d.map)) return "أدخل رابط موقع يبدأ بـ https أو http.";
    if (zone && (!Number.isInteger(zoneDays) || zoneDays < 1 || zoneDays > days)) return "أيام المنطقة يجب أن تكون ضمن مدة الحجز.";
    if (hotel && !d.hotel.trim()) return "اسم الفندق مطلوب.";
    return "";
  }

  function addAnotherService() {
    setError("");
    const problem = !hotel && !item ? "اختر بند الخدمة." : validateDetails();
    if (problem) { setError(problem); return; }

    setServices(prev => [...prev, d]);
    setDraft(prev => ({
      ...initial(),
      currency: prev.currency,
      payment: prev.payment,
    }));
    setStep(2);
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
    if (![total, paid, unit, extras, zoneTotal, expensesAmount].every(value => Number.isFinite(value) && value >= 0) || paid > total) {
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

      const allDrafts = booking ? [d] : [...services, d];
      let remainingPaid = round(paid);

      for (let i = 0; i < allDrafts.length; i++) {
        const s = allDrafts[i];
        const isLast = i === allDrafts.length - 1;
        const c = calcService({ ...s, currency: d.currency }, data, booking);

        const serviceExpenses = isLast ? expensesAmount : 0;
        const serviceExpensesCostEgp = isLast ? expensesCostEgp : 0;
        const serviceTotal = isLast && d.override.trim() !== ""
          ? round(Math.max(0, Number(d.override) - previousTotal))
          : round(c.estimate);

        const servicePaid = isLast ? remainingPaid : Math.min(remainingPaid, serviceTotal);
        remainingPaid = round(remainingPaid - servicePaid);

        const bookingId = booking ? id.current! : crypto.randomUUID();
        const expenseNote = serviceExpenses > 0 ? `[مصاريف مخصومة: ${money(serviceExpenses, d.currency)}]` : "";
        const combinedNotes = [s.notes.trim(), expenseNote].filter(Boolean).join(" | ") || null;

        await saveBooking(
          bookingId,
          Boolean(booking),
          {
            ...customer,
            booking_type: s.kind,
            car_id: c.car ? s.item : null,
            apartment_id: s.kind === "apartment" ? s.item : null,
            airport_service_id: c.airport ? s.item : null,
            start_date: s.start,
            end_date: c.end,
            notes: combinedNotes,
            currency: d.currency,
            exchange_rate: c.rate,
            unit_price: c.unit,
            extras_total: round(c.extras),
            discount_amount: c.discount,
            total: serviceTotal,
            status: d.status,
            payment_option: d.payment,
            amount_paid: servicePaid,
            trip_type: c.car ? s.trip : null,
            airport_name: c.arrival || c.departure || c.airport ? s.airport.trim() : null,
            pickup_address: c.car ? (c.arrival ? s.airport : s.pickup).trim() : null,
            pickup_location_url: c.car ? s.map.trim() || null : null,
            flight_number: c.arrival || c.departure || c.airport ? s.flight.trim() || null : null,
            service_time: c.car || c.airport ? s.time || null : null,
            passengers: c.car || c.airport ? Number(s.passengers) : null,
            sign_name: c.car || c.airport ? s.sign.trim() || null : null,
            bags: c.car || c.airport ? Number(s.bags) : null,
            companions: c.car
              ? Array.from({ length: Math.max(0, Math.min(99, Math.floor(Number(s.passengers) || 1) - 1)) }, (_, idx) => s.companions[idx]?.trim() || "").filter(Boolean)
              : [],
            traveler_country: c.airport ? s.country.trim() || null : null,
            visa_status: c.airport ? s.visa || null : null,
            documents_notes: c.airport ? s.documents.trim() || null : null,
            hotel_name: c.hotel ? s.hotel.trim() : null,
            room_type: c.hotel ? s.room : null,
            rooms: c.hotel ? Number(s.roomCount) : null,
            zone_id: c.zone?.id || null,
            zone_days: c.zoneDays,
            zone_fee: round(c.zoneTotal),
          },
          {
            unit_cost_egp: c.unitCost,
            extras_cost_egp: round(c.extrasCost + serviceExpensesCostEgp),
            total_cost_egp: round(c.unitCost * c.days + c.extrasCost + serviceExpensesCostEgp),
          },
          Boolean(c.item?.owner_id)
        );
      }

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
          {services.length > 0 && (
            <div className="rounded-xl border border-line bg-navy/50 text-sm text-gold-light" style={{ padding: 10 }}>
              تمت إضافة {services.length} {services.length === 1 ? "خدمة" : "خدمات"} — اختر الخدمة التالية:
            </div>
          )}
          <Field label="نوع الخدمة"><Select options={types} value={d.kind} onChange={value => setDraft(current => ({
            ...current, kind: value as Kind, item: "", extras: [], unit: "", override: "", status: value === "hotel" ? "requested" : "reserved",
          }))} /></Field>
          {!hotel && <Field label="البند"><Select value={d.item} blank="اختر بند الخدمة" onChange={value => change("item", value)}
            options={Object.fromEntries(catalog.map(entry => [entry.id, entry.name_ar]))} /></Field>}
          {!hotel && !catalog.length && <Notice>لا توجد بنود نشطة لهذه الخدمة.</Notice>}
        </>}
        {step === 3 && <>
          <div className="grid gap-3 sm:grid-cols-2">
            {car && <Field label="نوع المشوار"><Select options={trips} value={d.trip} onChange={value => change("trip", value as Draft["trip"])} /></Field>}
            {text(hotel ? "تاريخ الوصول" : "تاريخ البداية", "start", "date", true)}
            {!single && text("تاريخ النهاية (مشمول)", "end", "date", true)}
            {(arrival || departure || airport) && <>
              <AirportInput key={d.kind + d.trip} value={d.airport} setValue={value => change("airport", value)} />
              {text("رقم الرحلة", "flight")}
            </>}
            {(car || airport) && text("وقت الخدمة", "time", "time")}
            {car && <>
              {!arrival && text("عنوان السكن", "pickup", "text", true)}
              {text("رابط موقع السكن", "map", "url")}
            </>}
            {(car || airport) && <>
              {text("عدد الركاب", "passengers", "number", true, { min: 1, max: 100 })}
              {text("اسم اللافتة", "sign")}{text("عدد الحقائب", "bags", "number", true, { min: 0 })}
            </>}
            {car && <>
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
          </div>
          {!booking && (
            <button type="button" className={secondary} style={actionSpace} onClick={addAnotherService}>
              + إضافة خدمة أخرى لنفس الحجز
            </button>
          )}
        </>}
        {step === 4 && <>
          {services.length > 0 && (
            <div className="grid gap-1 rounded-xl border border-line bg-navy/50 text-sm" style={{ padding: 10 }}>
              <p className="font-bold text-gold-light">الخدمات في هذا الحجز ({services.length + 1}):</p>
              {previousCalcs.map(({ draft: s, calc }, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2">
                  <span>
                    {types[s.kind]} — {s.hotel || calc.item?.name_ar} ({calc.days} يوم) · {money(calc.estimate, d.currency)}
                  </span>
                  <button
                    type="button"
                    className="text-xs text-red-400 underline"
                    onClick={() => setServices(prev => prev.filter((_, i) => i !== idx))}
                  >
                    حذف
                  </button>
                </div>
              ))}
              <div className="text-muted">
                الخدمة الحالية: {types[d.kind]} — {d.hotel || item?.name_ar} ({days} يوم) · {money(estimate, d.currency)}
              </div>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="العملة"><Select options={{ EGP: "جنيه مصري", USD: "دولار أمريكي" }} value={d.currency} onChange={value => setDraft(current => ({
              ...current, currency: value as Draft["currency"], unit: "", override: "", paid: "0",
              keepExtras: Boolean(booking && value === booking.currency && current.keepExtras),
            }))} /></Field>
            <Field label={`سعر الوحدة (سعر القائمة ${money(Number((usd ? item?.price_usd : item?.price_egp) ?? 0), d.currency)})`}>
              <input className={control} style={inputSpace} type="number" min="0" step="0.01" value={d.unit}
                onChange={event => change("unit", event.target.value)} placeholder={String(unit)} />
            </Field>
            <Field label="مصاريف إضافية (تُخصم كتكلفة)">
              <input className={control} style={inputSpace} type="number" min="0" step="0.01" value={expenses}
                onChange={event => setExpenses(event.target.value)} />
            </Field>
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
            <p>السعر المحسوب {money(grandEstimate, d.currency)}</p>
            <p className="font-bold text-gold-light">
              الإجمالي {money(total, d.currency)} · المتبقي {money(round(total - paid), d.currency)}
            </p>
            <div className="border-t border-line" style={{ marginTop: 6, paddingTop: 6 }}>
              <p className="text-muted">تكلفة الخدمات (من قاعدة البيانات): {money(dbCostEgp)}</p>
              {expensesCostEgp > 0 && <p className="text-muted">مصاريف إضافية مخصومة: {money(expensesCostEgp)}</p>}
              <p className="text-muted">إجمالي التكاليف والمصاريف: {money(totalCostsEgp)}</p>
              <p className="font-bold text-gold-light">الصافي بعد خصم المصاريف: {money(netProfitEgp)}</p>
            </div>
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