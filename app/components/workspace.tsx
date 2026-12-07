"use client";
import { useData } from "../lib/data";
import { BookingForm } from "./booking-form";
import { Bookings } from "./bookings";
import { CustomerDetails, Customers } from "./customers";
import { Dashboard, Reports } from "./overview";
import { actionSpace, Header, Notice, secondary, Shell } from "./ui";

export type View = "dashboard" | "bookings" | "new" | "edit" | "customers" | "customer" | "reports";
const titles: Record<View, string> = {
  dashboard: "لوحة التحكم", bookings: "الحجوزات", new: "حجز جديد", edit: "تعديل الحجز",
  customers: "العملاء", customer: "العميل", reports: "التقارير",
};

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
    {content}
  </Shell>;
}
