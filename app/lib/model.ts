export const types = { car: "سيارة بسائق", apartment: "شقة فندقية", airport: "خدمة مطار", hotel: "طلب فندق" };
export const statuses = { pending: "قيد الانتظار", reserved: "مؤكد", deposit_paid: "عربون مدفوع", paid: "مدفوع", cancelled: "ملغى", requested: "طلب حجز" };
export const sources = { website: "الموقع", system: "السيستم" };
export const trips = { arrival: "وصول", departure: "مغادرة", private: "مشوار خاص", daily: "إيجار يومي" };
export const payments = { full: "كامل المبلغ", deposit: "عربون ٥٠٪", on_arrival: "عند الوصول" };
export const visas = { has_visa: "لديه تأشيرة", needs_visa_on_arrival: "تأشيرة عند الوصول", not_required: "غير مطلوبة", not_sure: "غير محدد" };
export const rooms = { single: "فردية", double: "مزدوجة", twin: "سريران", triple: "ثلاثية", suite: "جناح", other: "أخرى" };
export type Source = keyof typeof sources;
export type Kind = keyof typeof types;
export type Status = keyof typeof statuses;
export type Currency = "EGP" | "USD";
export interface Customer {
  id: string; full_name: string; phone: string | null; source: Source;
  customer_code?: string | null; email?: string | null; notes?: string | null;
}
export interface Booking {
  id: string; source: Source; user_id: string | null; system_customer_id: string | null;
  booking_type: Kind; car_id: string | null; apartment_id: string | null; airport_service_id: string | null;
  start_date: string; end_date: string; days: number; customer_name: string; customer_phone: string | null;
  notes: string | null; currency: Currency; exchange_rate: number; unit_price: number;
  extras_total: number; discount_amount: number; total: number; total_egp: number; status: Status;
  payment_option: keyof typeof payments; amount_paid: number; balance_due: number; order_id: string | null;
  trip_type: keyof typeof trips | null; airport_name: string | null; pickup_address: string | null;
  pickup_location_url: string | null; dropoff_address: string | null; flight_number: string | null;
  service_time: string | null; passengers: number | null; sign_name: string | null; bags: number | null;
  child_seat: boolean | null; companions: string[] | null; traveler_country: string | null;
  visa_status: keyof typeof visas | null; documents_notes: string | null; hotel_name: string | null;
  room_type: keyof typeof rooms | null; rooms: number | null; zone_id: string | null; zone_days: number | null;
  zone_fee: number | null; owner_id: string | null; commission_percent: number | null;
  commission_egp: number | null; owner_share_egp: number | null; created_at: string;
}
export interface Item { id: string; name_ar: string; active: boolean; price_egp: number; price_usd: number; owner_id?: string | null }
export interface Extra extends Item { applies_to: Kind | null; per_day: boolean }
export interface Zone { id: string; name_ar: string; active: boolean; fee_egp: number; fee_usd: number }
export interface Cost { car_id: string | null; apartment_id: string | null; airport_service_id: string | null; extra_id: string | null; cost_egp: number }
export interface Finance { booking_id: string; unit_cost_egp: number; extras_cost_egp: number; total_cost_egp: number }
export const itemFields = { car: "car_id", apartment: "apartment_id", airport: "airport_service_id" } as const;
export const money = (value: number, currency: Currency = "EGP") =>
  new Intl.NumberFormat("ar-EG", { style: "currency", currency }).format(value);
export const shortCode = (booking: Booking) => (booking.order_id || booking.id).slice(0, 8);
export const toEgp = (booking: Booking, amount: number) => amount * (booking.currency === "USD" ? Number(booking.exchange_rate) : 1);
export const dateInCairo = (date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(date);
export const addDays = (date: string, days: number) => {
  const time = Date.parse(date);
  return Number.isFinite(time) ? new Date(time + days * 86400000).toISOString().slice(0, 10) : "";
};
export const daysBetween = (start: string, end: string) => (Date.parse(end) - Date.parse(start)) / 86400000 || 0;
export const customerId = (booking: Booking, source: Source) => source === "website" ? booking.user_id : booking.system_customer_id;
export function errorText(error: unknown) {
  if (typeof error === "object" && error && "message" in error) return String(error.message);
  return String(error);
}
