"use client";
import { useEffect, useState } from "react";
import { database } from "./supabase";
import { Booking, Cost, Customer, Extra, Finance, Item, Zone, errorText, itemFields } from "./model";

const catalogTables = { car: "cars", apartment: "apartments", airport: "airport_services" } as const;
export async function loadData() {
  const db = database();
  async function rows<T>(table: string, columns = "*", role?: string) {
    const result: T[] = [];
    for (let offset = 0; ; offset += 500) {
      let query = db.from(table).select(columns);
      if (role) query = query.eq("role", role);
      const order = table === "booking_finance" ? "booking_id" : table === "costs" ? "car_id" : "id";
      query = query.order(order);
      if (table === "costs") query = query.order("apartment_id").order("airport_service_id").order("extra_id");
      const { data, error } = await query.range(offset, offset + 499);
      if (error) throw error;
      result.push(...data as unknown as T[]);
      if (data.length < 500) return result;
    }
  }

  const [bookings, website, system, car, apartment, airport, extras, zones, costs, finance, settings] = await Promise.all([
    rows<Booking>("bookings"),
    rows<Customer>("profiles", "id,full_name,phone,customer_code", "customer"),
    rows<Customer>("system_customers"),
    rows<Item>(catalogTables.car), rows<Item>(catalogTables.apartment), rows<Item>(catalogTables.airport),
    rows<Extra>("extras"), rows<Zone>("service_zones"), rows<Cost>("costs"), rows<Finance>("booking_finance"),
    db.from("settings").select("value").eq("key", "usd_egp_rate").maybeSingle(),
  ]);
  if (settings.error) throw settings.error;
  return {
    bookings: bookings.sort((a, b) => b.created_at.localeCompare(a.created_at)),
    customers: [
      ...website.map(customer => ({ ...customer, source: "website" as const })),
      ...system.map(customer => ({ ...customer, source: "system" as const })),
    ].sort((a, b) => (a.full_name || "").localeCompare(b.full_name || "", "ar")),
    catalog: { car, apartment, airport }, extras, zones, costs, finance,
    rate: Number(settings.data?.value ?? 0),
  };
}

export type Data = Awaited<ReturnType<typeof loadData>>;
export function itemName(data: Data, booking: Booking) {
  const kind = booking.booking_type;
  if (kind === "hotel") return booking.hotel_name || "—";
  return data.catalog[kind].find(item => item.id === booking[itemFields[kind]])?.name_ar || "—";
}

export function useData() {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    let loading = false;
    let queued = false;
    let unsubscribe: (() => void) | undefined;
    async function refresh() {
      if (!active) return;
      if (loading) { queued = true; return; }
      loading = true;
      try {
        const result = await loadData();
        if (active) {
          setData(result);
          setError("");
        }
      } catch (failure) {
        if (active) setError(errorText(failure));
      } finally {
        loading = false;
        if (queued && active) { queued = false; void refresh(); }
      }
    }
    void refresh();
    try {
      const db = database();
      const channel = db.channel("solo-limo-" + crypto.randomUUID());
      for (const table of ["bookings", "booking_finance", "profiles", "system_customers"]) {
        channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
      }
      channel.subscribe();
      unsubscribe = () => { void db.removeChannel(channel); };
    } catch {
      // The initial read reports configuration failures. Polling remains available without Realtime.
    }
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      unsubscribe?.();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [revision]);

  return { data, error, reload: () => setRevision(value => value + 1) };
}
