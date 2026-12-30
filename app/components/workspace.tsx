"use client";
import { useState } from "react";
import { Data, useData } from "../lib/data";
import { dateInCairo, money, toEgp } from "../lib/model";
import { BookingForm } from "./booking-form";
import { Bookings } from "./bookings";
import { CustomerDetails, Customers } from "./customers";
import { Dashboard, Reports } from "./overview";
import { actionSpace, card, control, Field, Header, inputSpace, Notice, secondary, Shell } from "./ui";

export type View = "dashboard" | "bookings" | "new" | "edit" | "customers" | "customer" | "reports";
const titles: Record<View, string> = {
  dashboard: "لوحة التحكم", bookings: "الحجوزات", new: "حجز جديد", edit: "تعديل الحجز",
  customers: "العملاء", customer: "العميل", reports: "التقارير",
};

function AllMoneySummary({ data }: { data: Data }) {
  const today = dateInCairo();
  const activeRows = data.bookings.filter(row => row.status !== "cancelled");
  const upcomingRows = activeRows.filter(row => row.start_date > today);

  const gross = activeRows.reduce((sum, row) => sum + Number(row.total_egp), 0);
  const expenses = activeRows.reduce((sum, row) => sum + Number(data.finance.find(f => f.booking_id === row.id)?.total_cost_egp ?? 0), 0);
  const net = gross - expenses;
  const paid = activeRows.reduce((sum, row) => sum + toEgp(row, Number(row.amount_paid)), 0);
  const balance = activeRows.reduce((sum, row) => sum + toEgp(row, Number(row.balance_due)), 0);

  const upcomingGross = upcomingRows.reduce((sum, row) => sum + Number(row.total_egp), 0);
  const upcomingExpenses = upcomingRows.reduce((sum, row) => sum + Number(data.finance.find(f => f.booking_id === row.id)?.total_cost_egp ?? 0), 0);
  const upcomingNet = upcomingGross - upcomingExpenses;

  return (
    <section className={card} style={{ padding: 16, marginBottom: 16 }}>
      <div className="flex flex-wrap items-center justify-between gap-2" style={{ marginBottom: 12 }}>
        <h2 className="font-bold text-gold-light">ملخص الفلوس الكلي (شامل الحجوزات القادمة)</h2>
        <span className="text-sm text-muted">
          إجمالي {activeRows.length} حجز نشط · منها {upcomingRows.length} حجز قادم
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="grid gap-1 rounded-xl border border-line bg-navy" style={{ padding: 10 }}>
          <span className="text-sm text-muted">الإجمالي الكلي (قبل المصاريف)</span>
          <strong className="text-lg text-gold-light">{money(gross)}</strong>
        </div>

        <div className="grid gap-1 rounded-xl border border-line bg-navy" style={{ padding: 10 }}>
          <span className="text-sm text-muted">إجمالي المصاريف</span>
          <strong className="text-lg">{money(expenses)}</strong>
        </div>

        <div className="grid gap-1 rounded-xl border border-line bg-navy" style={{ padding: 10 }}>
          <span className="text-sm text-muted">الصافي الكلي (بعد المصاريف)</span>
          <strong className="text-lg text-gold-light">{money(net)}</strong>
        </div>

        <div className="grid gap-1 rounded-xl border border-line bg-navy" style={{ padding: 10 }}>
          <span className="text-sm text-muted">إجمالي المحصل (المدفوع)</span>
          <strong className="text-lg">{money(paid)}</strong>
        </div>

        <div className="grid gap-1 rounded-xl border border-line bg-navy" style={{ padding: 10 }}>
          <span className="text-sm text-muted">إجمالي المتبقي</span>
          <strong className="text-lg">{money(balance)}</strong>
        </div>

        <div className="grid gap-1 rounded-xl border border-line bg-navy" style={{ padding: 10 }}>
          <span className="text-sm text-muted">الحجوزات القادمة ({upcomingRows.length} حجز)</span>
          <strong className="text-lg text-gold-light">{money(upcomingGross)}</strong>
          <span className="text-xs text-muted">صافي القادم بعد المصاريف: {money(upcomingNet)}</span>
        </div>
      </div>
    </section>
  );
}

function PercentCalculator({ data }: { data: Data }) {
  const [percent, setPercent] = useState("10");
  const [scope, setScope] = useState<"month" | "all">("month");

  const month = dateInCairo().slice(0, 7);
  const activeRows = data.bookings.filter(row => row.status !== "cancelled");
  const rows = scope === "month" ? activeRows.filter(row => row.start_date.startsWith(month)) : activeRows;

  const gross = rows.reduce((sum, row) => sum + Number(row.total_egp), 0);
  const expenses = rows.reduce((sum, row) => sum + Number(data.finance.find(f => f.booking_id === row.id)?.total_cost_egp ?? 0), 0);
  const net = gross - expenses;

  const pct = Math.max(0, Number(percent) || 0);
  const fromGross = (gross * pct) / 100;
  const fromNet = (net * pct) / 100;

  return (
    <section className={card} style={{ padding: 16, marginBottom: 16 }}>
      <div className="flex flex-wrap items-center justify-between gap-2" style={{ marginBottom: 12 }}>
        <h2 className="font-bold text-gold-light">حاسبة النسبة المئوية</h2>
        <div className="flex gap-2">
          <button type="button" className={secondary} style={{ ...actionSpace, opacity: scope === "month" ? 1 : 0.6 }}
            onClick={() => setScope("month")}>الشهر الحالي</button>
          <button type="button" className={secondary} style={{ ...actionSpace, opacity: scope === "all" ? 1 : 0.6 }}
            onClick={() => setScope("all")}>كل الحجوزات</button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="النسبة المئوية (%)">
          <input
            type="number"
            min="0"
            max="100"
            step="0.1"
            className={control}
            style={inputSpace}
            value={percent}
            onChange={event => setPercent(event.target.value)}
            placeholder="مثال: 10"
          />
        </Field>

        <div className="grid gap-1 rounded-xl border border-line bg-navy" style={{ padding: 10 }}>
          <span className="text-sm text-muted">{pct}% من الإجمالي (قبل المصاريف)</span>
          <strong className="text-lg text-gold-light">{money(fromGross)}</strong>
          <span className="text-xs text-muted">الإجمالي: {money(gross)}</span>
        </div>

        <div className="grid gap-1 rounded-xl border border-line bg-navy" style={{ padding: 10 }}>
          <span className="text-sm text-muted">{pct}% من الصافي (بعد المصاريف)</span>
          <strong className="text-lg text-gold-light">{money(fromNet)}</strong>
          <span className="text-xs text-muted">الصافي: {money(net)}</span>
        </div>
      </div>
    </section>
  );
}

export function Workspace({ view, id, source }: { view: View; id?: string; source?: string }) {
  const { data, error, reload } = useData();
  let content;
  if (!data) {
    content = <><Header title={titles[view]} />{!error && <Notice>جارٍ تحميل البيانات…</Notice>}</>;
  } else {
    switch (view) {
      case "dashboard": content = <Dashboard data={data} reload={reload} />; break;
      case "bookings": content = <Bookings data={data} reload={reload} />; break;
      case "new": content = <BookingForm data={data} reload={reload} />; break;
      case "edit": {
        const booking = data.bookings.find(row => row.id === id && row.source === "system");
        content = booking ? <BookingForm key={booking.id} data={data} booking={booking} reload={reload} /> :
          <><Header title={titles[view]} /><Notice>الحجز غير متاح للتعديل.</Notice></>;
        break;
      }
      case "customers": content = <Customers data={data} reload={reload} />; break;
      case "customer": content = <CustomerDetails key={source + "/" + id} data={data} reload={reload} source={source || ""} id={id || ""} />; break;
      case "reports": content = <Reports data={data} />; break;
    }
  }
  return <Shell>
    {error && <div className="grid gap-2" style={{ marginBottom: 14 }}>
      <Notice error>تعذر تحميل البيانات. {error}</Notice>
      <button className={secondary} style={actionSpace} onClick={reload}>إعادة المحاولة</button>
    </div>}
    {data && (view === "dashboard" || view === "reports") && <>
      <AllMoneySummary data={data} />
      <PercentCalculator data={data} />
    </>}
    {content}
  </Shell>;
}
