"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Data, itemName, useData } from "../lib/data";
import { Booking, addDays, dateInCairo, money, payments, shortCode, sources, statuses, toEgp, types } from "../lib/model";
import { BookingForm } from "./booking-form";
import { BookingList, Bookings } from "./bookings";
import { CustomerDetails, Customers } from "./customers";
import { actionSpace, card, control, Field, Header, inputSpace, Notice, primary, secondary, Shell } from "./ui";

export type View = "dashboard" | "bookings" | "new" | "edit" | "customers" | "customer" | "reports";
const titles: Record<View, string> = {
  dashboard: "لوحة التحكم", bookings: "الحجوزات", new: "حجز جديد", edit: "تعديل الحجز",
  customers: "العملاء", customer: "العميل", reports: "التقارير",
};

const total = (rows: Booking[]) => rows.reduce((sum, row) => sum + Number(row.total_egp), 0);
const paid = (rows: Booking[]) => rows.reduce((sum, row) => sum + toEgp(row, Number(row.amount_paid)), 0);
const balance = (rows: Booking[]) => rows.reduce((sum, row) => sum + toEgp(row, Number(row.balance_due)), 0);
const active = (rows: Booking[]) => rows.filter(row => row.status !== "cancelled");
const bookingCost = (data: Data, row: Booking) =>
  Number(data.finance.find(f => f.booking_id === row.id)?.total_cost_egp ?? 0);
const totalCost = (data: Data, rows: Booking[]) =>
  rows.reduce((sum, row) => sum + bookingCost(data, row), 0);

function AllMoneySummary({ data }: { data: Data }) {
  const today = dateInCairo();
  const activeRows = active(data.bookings);
  const upcomingRows = activeRows.filter(row => row.start_date > today);

  const gross = total(activeRows);
  const expenses = totalCost(data, activeRows);
  const net = gross - expenses;
  const totalPaid = paid(activeRows);
  const totalBalance = balance(activeRows);

  const upcomingGross = total(upcomingRows);
  const upcomingExpenses = totalCost(data, upcomingRows);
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
          <strong className="text-lg">{money(totalPaid)}</strong>
        </div>

        <div className="grid gap-1 rounded-xl border border-line bg-navy" style={{ padding: 10 }}>
          <span className="text-sm text-muted">إجمالي المتبقي</span>
          <strong className="text-lg">{money(totalBalance)}</strong>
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
  const activeRows = active(data.bookings);
  const rows = scope === "month" ? activeRows.filter(row => row.start_date.startsWith(month)) : activeRows;

  const gross = total(rows);
  const expenses = totalCost(data, rows);
  const net = gross - expenses;

  const pct = Math.max(0, Number(percent) || 0);
  const fromGross = (gross * pct) / 100;
  const fromNet = (net * pct) / 100;

  return (
    <section className={card} style={{ padding: 16, marginBottom: 16 }}>
      <div className="flex flex-wrap items-center justify-between gap-2" style={{ marginBottom: 12 }}>
        <h2 className="font-bold text-gold-light">حاسبة النسبة المئوية</h2>
        <div className="flex gap-2">
          <button
            type="button"
            className={secondary}
            style={{ ...actionSpace, opacity: scope === "month" ? 1 : 0.6 }}
            onClick={() => setScope("month")}
          >
            الشهر الحالي
          </button>
          <button
            type="button"
            className={secondary}
            style={{ ...actionSpace, opacity: scope === "all" ? 1 : 0.6 }}
            onClick={() => setScope("all")}
          >
            كل الحجوزات
          </button>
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

function DashboardView({ data, reload }: { data: Data; reload: () => void }) {
  const today = dateInCairo();
  const nextWeek = addDays(today, 7);
  const starting = active(data.bookings);
  const todayRows = starting.filter(row => row.start_date <= today && row.end_date > today);
  const weekRows = starting
    .filter(row => row.start_date <= nextWeek && row.end_date > addDays(today, 1))
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || (a.service_time || "").localeCompare(b.service_time || ""));

  const sections: { label: string; rows: Booking[] }[] = [
    { label: "حجوزات اليوم", rows: todayRows },
    { label: "الأيام السبعة المقبلة", rows: weekRows },
    { label: "أحدث الحجوزات", rows: data.bookings.slice(0, 10) },
  ];

  return (
    <>
      <Header title="لوحة التحكم">
        <Link href="/bookings/new" className={primary} style={actionSpace}>حجز جديد ←</Link>
      </Header>
      <AllMoneySummary data={data} />
      <PercentCalculator data={data} />
      <section className={card} style={{ padding: 16, marginBottom: 18 }}>
        <h2 className="font-bold" style={{ marginBottom: 10 }}>الحجوزات حسب الحالة</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {Object.entries(statuses).map(([status, name]) => (
            <div key={status} className="rounded-xl border border-line" style={{ padding: 9 }}>
              <p className="text-sm text-muted">{name}</p>
              <strong>{data.bookings.filter(row => row.status === status).length}</strong>
            </div>
          ))}
        </div>
      </section>
      {sections.map(({ label, rows }) => (
        <section key={label} style={{ marginBottom: 20 }}>
          <h2 className="text-xl font-bold" style={{ marginBottom: 10 }}>{label}</h2>
          <BookingList data={data} bookings={rows} reload={reload} />
        </section>
      ))}
    </>
  );
}

function csvCell(value: unknown) {
  const text = String(value ?? "");
  const safe = typeof value === "string" && /^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function exportCsv(data: Data, rows: Booking[]) {
  const contents = [
    ["الكود", "العميل", "الهاتف", "الخدمة", "البند", "المصدر", "البداية", "النهاية", "الحالة", "الدفع", "العملة", "الإجمالي", "المدفوع", "المتبقي", "قبل المصاريف بالجنيه", "المصاريف بالجنيه", "الصافي بعد المصاريف بالجنيه", "المدفوع بالجنيه", "المتبقي بالجنيه"],
    ...rows.map(row => {
      const grossEgp = Number(row.total_egp);
      const costEgp = bookingCost(data, row);
      const netEgp = grossEgp - costEgp;
      return [
        shortCode(row), row.customer_name, row.customer_phone, types[row.booking_type], itemName(data, row),
        sources[row.source], row.start_date, row.end_date, statuses[row.status], payments[row.payment_option],
        row.currency, Number(row.total), Number(row.amount_paid), Number(row.balance_due),
        grossEgp, costEgp, netEgp, toEgp(row, Number(row.amount_paid)), toEgp(row, Number(row.balance_due)),
      ];
    }),
  ].map(row => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", contents], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `solo-limo-${dateInCairo()}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ReportsView({ data }: { data: Data }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const invalid = Boolean(from && to && from > to);
  const rows = invalid ? [] : data.bookings.filter(row => (!from || row.start_date >= from) && (!to || row.start_date <= to));
  const months = [...new Set(rows.map(row => row.start_date.slice(0, 7)))].sort().reverse();
  const groups = [
    { label: "حسب الشهر", entries: months.map(month => [month, rows.filter(row => row.start_date.startsWith(month))] as const) },
    { label: "حسب الخدمة", entries: Object.entries(types).map(([key, label]) => [label, rows.filter(row => row.booking_type === key)] as const) },
    { label: "حسب المصدر", entries: Object.entries(sources).map(([key, label]) => [label, rows.filter(row => row.source === key)] as const) },
  ];

  return (
    <>
      <Header title="التقارير">
        <button className={secondary} style={actionSpace} disabled={!rows.length} onClick={() => exportCsv(data, rows)}>
          تصدير CSV
        </button>
      </Header>
      <AllMoneySummary data={data} />
      <PercentCalculator data={data} />
      <div className={`${card} grid gap-3 sm:grid-cols-2`} style={{ padding: 14, marginBottom: 14 }}>
        <Field label="بداية الحجز من">
          <input type="date" className={control} style={inputSpace} value={from} onChange={event => setFrom(event.target.value)} />
        </Field>
        <Field label="بداية الحجز إلى">
          <input type="date" className={control} style={inputSpace} value={to} onChange={event => setTo(event.target.value)} />
        </Field>
      </div>
      {invalid && <Notice error>تاريخ البداية يجب أن يسبق تاريخ النهاية.</Notice>}
      {!invalid && !rows.length && <Notice>لا توجد حجوزات في الفترة المحددة.</Notice>}
      {!!rows.length && (
        <div className="grid gap-4">
          {groups.map(({ label, entries }) => (
            <section className={card} key={label} style={{ padding: 14 }}>
              <h2 className="text-lg font-bold" style={{ marginBottom: 8 }}>{label}</h2>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {entries.map(([name, bookings]) => {
                  const activeRows = active(bookings);
                  const gross = total(activeRows);
                  const expenses = totalCost(data, activeRows);
                  const net = gross - expenses;
                  return (
                    <div key={name} className="rounded-xl border border-line" style={{ padding: 12 }}>
                      <h3 className="font-bold text-gold-light">{name}</h3>
                      <p>{bookings.length} حجز</p>
                      <p className="text-sm">قبل المصاريف: {money(gross)}</p>
                      <p className="text-sm text-muted">المصاريف المخصومة: {money(expenses)}</p>
                      <p className="text-sm font-bold text-gold-light">بعد الخصم (الصافي): {money(net)}</p>
                      <p className="text-sm text-muted">الإيراد المحصل {money(paid(bookings))}</p>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

export function Workspace({ view, id, source }: { view: View; id?: string; source?: string }) {
  const { data, error, reload } = useData();
  let content: ReactNode = null;
  if (!data) {
    content = (
      <>
        <Header title={titles[view]} />
        {!error && <Notice>جارٍ تحميل البيانات…</Notice>}
      </>
    );
  } else {
    switch (view) {
      case "dashboard":
        content = <DashboardView data={data} reload={reload} />;
        break;
      case "bookings":
        content = <Bookings data={data} reload={reload} />;
        break;
      case "new":
        content = <BookingForm data={data} reload={reload} />;
        break;
      case "edit": {
        const booking = data.bookings.find(row => row.id === id && row.source === "system");
        content = booking ? (
          <BookingForm key={booking.id} data={data} booking={booking} reload={reload} />
        ) : (
          <>
            <Header title={titles[view]} />
            <Notice>الحجز غير متاح للتعديل.</Notice>
          </>
        );
        break;
      }
      case "customers":
        content = <Customers data={data} reload={reload} />;
        break;
      case "customer":
        content = <CustomerDetails key={`${source || ""}/${id || ""}`} data={data} reload={reload} source={source || ""} id={id || ""} />;
        break;
      case "reports":
        content = <ReportsView data={data} />;
        break;
    }
  }
  return (
    <Shell>
      {error && (
        <div className="grid gap-2" style={{ marginBottom: 14 }}>
          <Notice error>تعذر تحميل البيانات. {error}</Notice>
          <button className={secondary} style={actionSpace} onClick={reload}>إعادة المحاولة</button>
        </div>
      )}
      {content}
    </Shell>
  );
}
