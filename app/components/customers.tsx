"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Data } from "../lib/data";
import { Customer, customerId, errorText, money, sources, toEgp } from "../lib/model";
import { database } from "../lib/supabase";
import { BookingList } from "./bookings";
import { actionSpace, Actions, Badge, card, control, Field, Header, inputSpace, Notice, primary, secondary, Sheet } from "./ui";

export function CustomerForm({ customer, saved, close }: { customer?: Customer; saved: (customer: Customer) => void; close: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const name = String(fields.get("name")).trim();
    if (!name) { setError("اسم العميل مطلوب."); return; }
    const details = {
      full_name: name, phone: String(fields.get("phone")).trim() || null,
      email: String(fields.get("email")).trim() || null, notes: String(fields.get("notes")).trim() || null,
    };
    setBusy(true);
    setError("");
    try {
      const table = database().from("system_customers");
      if (customer && customer.source !== "system") throw new Error("بيانات عملاء الموقع للعرض فقط.");
      const query = customer ? table.update(details).eq("id", customer.id) : table.insert(details);
      const { data, error } = await query.select().single();
      if (error) throw error;
      saved({ ...data, source: "system" } as Customer);
    } catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }

  return <Sheet title={customer ? "تعديل عميل" : "إضافة عميل"} onClose={() => { if (!busy) close(); }}>
    <form className="grid gap-3" onSubmit={save}>
      <Field label="الاسم"><input className={control} style={inputSpace} name="name" defaultValue={customer?.full_name} required /></Field>
      <Field label="الهاتف"><input className={control} style={inputSpace} name="phone" type="tel" dir="ltr" defaultValue={customer?.phone || ""} /></Field>
      <Field label="البريد الإلكتروني"><input className={control} style={inputSpace} name="email" type="email" dir="ltr" defaultValue={customer?.email || ""} /></Field>
      <Field label="ملاحظات"><textarea className={control} style={inputSpace} name="notes" rows={3} defaultValue={customer?.notes || ""} /></Field>
      {error && <Notice error>{error}</Notice>}
      <Actions><button className={primary} style={actionSpace} disabled={busy}>{busy ? "جارٍ الحفظ…" : "حفظ العميل"}</button></Actions>
    </form>
  </Sheet>;
}

export const matchesCustomer = (customer: Customer, query: string) =>
  [customer.full_name, customer.phone, customer.customer_code].some(value => value?.toLowerCase().includes(query));

export function Customers({ data, reload }: { data: Data; reload: () => void }) {
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<Customer>();
  const totals = new Map<string, { count: number; paid: number }>();
  for (const booking of data.bookings) {
    const key = booking.user_id ? `website/${booking.user_id}` : `system/${booking.system_customer_id}`;
    const total = totals.get(key) || { count: 0, paid: 0 };
    total.count++;
    total.paid += toEgp(booking, Number(booking.amount_paid));
    totals.set(key, total);
  }
  const customers = added && !data.customers.some(customer => customer.id === added.id) ? [added, ...data.customers] : data.customers;
  const filtered = customers.filter(customer => !query.trim() || matchesCustomer(customer, query.trim().toLowerCase()));
  return <>
    <Header title="العملاء"><button className={primary} style={actionSpace} onClick={() => setAdding(true)}>إضافة عميل</button></Header>
    <div style={{ marginBottom: 14 }}><Field label="بحث بالاسم أو الهاتف أو كود العميل"><input className={control} style={inputSpace} value={query} onChange={event => setQuery(event.target.value)} /></Field></div>
    {!filtered.length && <Notice>لا يوجد عملاء.</Notice>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {filtered.map(customer => {
        const key = `${customer.source}/${customer.id}`;
        const total = totals.get(key);
        return <Link key={key} href={`/customers/${key}`} className={`${card} grid gap-2 break-words hover:border-gold`} style={{ padding: 14 }}>
          <div className="flex flex-wrap items-center justify-between gap-2"><strong>{customer.full_name || "—"}</strong><Badge source={customer.source} /></div>
          <span className="text-muted"><bdi>{customer.phone || "—"}</bdi>{customer.customer_code && <> · <bdi>{customer.customer_code}</bdi></>}</span>
          <span className="text-sm">{total?.count || 0} حجز · المدفوع {money(total?.paid || 0)}</span>
        </Link>;
      })}
    </div>
    {adding && <CustomerForm close={() => setAdding(false)} saved={customer => { setAdded(customer); setAdding(false); reload(); }} />}
  </>;
}

export function CustomerDetails({ data, reload, source, id }: { data: Data; reload: () => void; source: string; id: string }) {
  const router = useRouter();
  const base = data.customers.find(customer => customer.source === source && customer.id === id);
  const [updated, setUpdated] = useState<Customer>();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const customer = updated || base;
  if (!customer) return <><Header title="العميل" /><Notice>العميل غير موجود.</Notice></>;
  const bookings = data.bookings.filter(row => customerId(row, customer.source) === customer.id);
  async function remove() {
    setBusy(true);
    setError("");
    try {
      const db = database();
      const check = await db.from("bookings").select("id").eq("system_customer_id", id).limit(1);
      if (check.error) throw check.error;
      if (check.data.length) throw new Error("لا يمكن حذف عميل مرتبط بحجوزات.");
      const { error } = await db.from("system_customers").delete().eq("id", id).select("id").single();
      if (error) throw error;
      router.replace("/customers");
    } catch (failure) { setError(errorText(failure)); setBusy(false); }
  }
  return <>
    <Link href="/customers" className="inline-flex min-h-11 items-center text-gold-light">→ العملاء</Link>
    <Header title={customer.full_name || "العميل"}><Badge source={customer.source} /></Header>
    <section className={`${card} grid gap-2 break-words`} style={{ padding: 16, marginBottom: 18 }}>
      <p>الهاتف <bdi>{customer.phone || "—"}</bdi></p>
      <p>المصدر {sources[customer.source]}</p>
      {customer.customer_code && <p>كود العميل <bdi>{customer.customer_code}</bdi></p>}
      {customer.source === "system" && <>
        <p>البريد الإلكتروني <bdi>{customer.email || "—"}</bdi></p>
        <p className="whitespace-pre-wrap">ملاحظات {customer.notes || "—"}</p>
        <div className="flex flex-wrap gap-2">
          <button className={secondary} style={actionSpace} onClick={() => setEditing(true)} disabled={busy}>تعديل العميل</button>
          {!bookings.length && <button className={secondary} style={actionSpace} onClick={() => setConfirm(true)} disabled={busy}>حذف العميل</button>}
        </div>
      </>}
    </section>
    <h2 className="text-xl font-bold" style={{ marginBottom: 12 }}>حجوزات العميل</h2>
    <BookingList data={data} bookings={bookings} reload={reload} />
    {editing && <CustomerForm customer={customer} close={() => setEditing(false)} saved={row => { setUpdated(row); setEditing(false); reload(); }} />}
    {confirm && <Sheet title="حذف العميل" onClose={() => { if (!busy) setConfirm(false); }}>
      <p style={{ marginBottom: 14 }}>هل تريد حذف بيانات هذا العميل؟</p>
      {error && <Notice error>{error}</Notice>}
      <button className={primary} style={actionSpace} onClick={remove} disabled={busy || Boolean(bookings.length)}>{busy ? "جارٍ الحذف…" : "تأكيد الحذف"}</button>
    </Sheet>}
  </>;
}
