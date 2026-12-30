"use client";
import Link from "next/link";
import { useState } from "react";
import { Data, itemName } from "../lib/data";
import { Booking, addDays, dateInCairo, money, payments, shortCode, sources, statuses, toEgp, types } from "../lib/model";
import { BookingList } from "./bookings";
import { actionSpace, card, control, Field, Header, inputSpace, Notice, primary, secondary } from "./ui";

const total = (rows: Booking[]) => rows.reduce((sum, row) => sum + Number(row.total_egp), 0);
const paid = (rows: Booking[]) => rows.reduce((sum, row) => sum + toEgp(row, Number(row.amount_paid)), 0);
const balance = (rows: Booking[]) => rows.reduce((sum, row) => sum + toEgp(row, Number(row.balance_due)), 0);
const active = (rows: Booking[]) => rows.filter(row => row.status !== "cancelled");

const bookingCost = (data: Data, row: Booking) =>
  Number(data.finance.find(f => f.booking_id === row.id)?.total_cost_egp ?? 0);

const totalCost = (data: Data, rows: Booking[]) =>
  rows.reduce((sum, row) => sum + bookingCost(data, row), 0);

export function Dashboard({ data, reload }: { data: Data; reload: () => void }) {
  const today = dateInCairo();
  const nextWeek = addDays(today, 7);
  const month = today.slice(0, 7);
  const starting = active(data.bookings);
  const monthly = starting.filter(row => row.start_date.startsWith(month));
  const todayRows = starting.filter(row => row.start_date <= today && row.end_date > today);
const weekRows = starting
  .filter(row => row.start_date <= nextWeek && row.end_date > addDays(today, 1))
  .sort((a, b) => a.start_date.localeCompare(b.start_date) || (a.service_time || "").localeCompare(b.service_time || ""));

  const monthlyGross = total(monthly);
  const monthlyExpenses = totalCost(data, monthly);
  const monthlyNet = monthlyGross - monthlyExpenses;

  return <>
    <Header title="لوحة التحكم"><Link href="/bookings/new" className={primary} style={actionSpace}>حجز جديد ←</Link></Header>
    <div className={`${card} grid gap-4 sm:grid-cols-3`} style={{ padding: 18, marginBottom: 16 }}>
      {[
        ["حجوزات اليوم", todayRows.length],
        ["الأيام السبعة المقبلة", weekRows.length],
        ["إجمالي الشهر (قبل المصاريف)", money(monthlyGross)],
        ["المصاريف المخصومة (الشهر)", money(monthlyExpenses)],
        ["الصافي بعد المصاريف (الشهر)", money(monthlyNet)],
        ["المتبقي من حجوزات الشهر", money(balance(monthly))],
      ].map(([label, value]) =>
        <div key={label} className="grid gap-1">
          <span className="text-sm text-muted">{label}</span>
          <strong className="break-words text-xl text-gold-light">{value}</strong>
        </div>
      )}
      {Object.entries(sources).map(([source, name]) => {
        const rows = monthly.filter(row => row.source === source);
        const gross = total(rows);
        const expenses = totalCost(data, rows);
        const net = gross - expenses;
        return (
          <div className="grid gap-1" key={source}>
            <span className="text-sm text-muted">{name} · {rows.length} حجز هذا الشهر</span>
            <strong>قبل المصاريف: {money(gross)}</strong>
            <span className="text-sm text-muted">المصاريف: {money(expenses)}</span>
            <span className="text-sm font-bold text-gold-light">بعد الخصم: {money(net)}</span>
            <span className="text-sm text-muted">المتبقي {money(balance(rows))}</span>
          </div>
        );
      })}
    </div>
    <section className={card} style={{ padding: 16, marginBottom: 18 }}>
      <h2 className="font-bold" style={{ marginBottom: 10 }}>الحجوزات حسب الحالة</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {Object.entries(statuses).map(([status, name]) => <div key={status} className="rounded-xl border border-line" style={{ padding: 9 }}>
          <p className="text-sm text-muted">{name}</p><strong>{data.bookings.filter(row => row.status === status).length}</strong>
        </div>)}
      </div>
    </section>
    {[["حجوزات اليوم", todayRows], ["الأيام السبعة المقبلة", weekRows], ["أحدث الحجوزات", data.bookings.slice(0, 10)]].map(([label, rows]) => <section key={String(label)} style={{ marginBottom: 20 }}>
      <h2 className="text-xl font-bold" style={{ marginBottom: 10 }}>{String(label)}</h2><BookingList data={data} bookings={rows as Booking[]} reload={reload} />
    </section>)}
  </>;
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

export function Reports({ data }: { data: Data }) {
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
  return <>
    <Header title="التقارير"><button className={secondary} style={actionSpace} disabled={!rows.length} onClick={() => exportCsv(data, rows)}>تصدير CSV</button></Header>
    <div className={`${card} grid gap-3 sm:grid-cols-2`} style={{ padding: 14, marginBottom: 14 }}>
      <Field label="بداية الحجز من"><input type="date" className={control} style={inputSpace} value={from} onChange={event => setFrom(event.target.value)} /></Field>
      <Field label="بداية الحجز إلى"><input type="date" className={control} style={inputSpace} value={to} onChange={event => setTo(event.target.value)} /></Field>
    </div>
    {invalid && <Notice error>تاريخ البداية يجب أن يسبق تاريخ النهاية.</Notice>}
    {!invalid && !rows.length && <Notice>لا توجد حجوزات في الفترة المحددة.</Notice>}
    {!!rows.length && <div className="grid gap-4">
      {groups.map(({ label, entries }) => <section className={card} key={label} style={{ padding: 14 }}>
        <h2 className="text-lg font-bold" style={{ marginBottom: 8 }}>{label}</h2>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{entries.map(([name, bookings]) => {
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
        })}</div>
      </section>)}
    </div>}
  </>;
}
