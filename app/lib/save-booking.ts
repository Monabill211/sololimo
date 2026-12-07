import { database } from "./supabase";
import { type Booking, type Finance } from "./model";

export async function saveBooking(
  id: string,
  editing: boolean,
  values: Omit<Partial<Booking>, "source" | "id">,
  finance: Omit<Finance, "booking_id">,
  ownerApartment: boolean,
) {
  if (!values.status || !["reserved", "deposit_paid", "paid", "cancelled", "requested"].includes(values.status) ||
      (values.status === "requested" && values.booking_type !== "hotel")) {
    throw new Error("حالة الحجز غير متاحة لهذه الخدمة.");
  }
  const db = database();
  const table = db.from("bookings");
  // A stable ID makes retrying after a finance failure safe.
  const check = await table.select("id,source").eq("id", id).maybeSingle();
  if (check.error) throw check.error;
  if ((editing && !check.data) || (check.data && check.data.source !== "system")) {
    throw new Error("الحجز غير متاح للتعديل.");
  }
  const write = check.data
    ? table.update(values).eq("id", id).eq("source", "system")
    : table.insert({ ...values, id, source: "system" });
  const { data: saved, error } = await write.select("id,owner_id").single();
  if (error?.code === "23P01") throw new Error(`هذه الشقة محجوزة في هذه التواريخ — ${error.message}`);
  if (error) throw error;
  try {
    if (ownerApartment || saved.owner_id) {
      const existing = await db.from("booking_finance").select("booking_id").eq("booking_id", id).maybeSingle();
      if (existing.error) throw existing.error;
      if (existing.data) return;
      const created = await db.from("booking_finance").insert({ booking_id: id, ...finance });
      if (created.error) throw created.error;
      return;
    }
    const result = await db.from("booking_finance").upsert({ booking_id: id, ...finance }, { onConflict: "booking_id" });
    if (result.error) throw result.error;
  } catch (failure) {
    const message = typeof failure === "object" && failure && "message" in failure ? failure.message : String(failure);
    throw new Error(`تم حفظ الحجز، وتعذر حفظ التكاليف. أعد الضغط على حفظ لإكماله. — ${message}`);
  }
}
