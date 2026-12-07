"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { database } from "../lib/supabase";
import { errorText, sources, type Source } from "../lib/model";

export const card = "min-w-0 rounded-xl border border-line bg-navy-light";
export const control = "min-h-11 min-w-0 w-full rounded-xl border border-line bg-navy text-white";
export const inputSpace = { padding: "8px 12px" };
export const primary = "inline-flex min-h-11 items-center justify-center rounded-xl bg-gold font-bold text-navy hover:bg-gold-light disabled:opacity-50";
export const secondary = "inline-flex min-h-11 items-center justify-center rounded-xl border border-line text-gold-light hover:bg-navy disabled:opacity-50";
export const actionSpace = { padding: "8px 15px" };
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1 text-sm text-muted">{label}{children}</label>;
}
export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <p role={error ? "alert" : "status"} className={`${card} ${error ? "text-gold-light" : "text-muted"} break-words`} style={{ padding: 14 }}>{children}</p>;
}
export function Badge({ source }: { source: Source }) {
  return <span className={`rounded-full border border-line text-xs font-bold ${source === "website" ? "text-muted" : "text-gold-light"}`} style={{ padding: "3px 9px" }}>{sources[source]}</span>;
}
export function Header({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-3" style={{ marginBottom: 20 }}>
    <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>{children}
  </div>;
}
export function Actions({ children }: { children: ReactNode }) {
  return <div className="sticky bottom-0 z-10 flex flex-wrap gap-2 border-t border-line bg-navy" style={{ padding: "10px 0 max(10px, env(safe-area-inset-bottom))" }}>{children}</div>;
}
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);
  return <dialog ref={dialog} aria-label={title} onCancel={event => { event.preventDefault(); onClose(); }}
    className="fixed inset-0 h-dvh max-h-dvh w-full max-w-full overflow-auto bg-navy text-white backdrop:bg-navy/80 sm:h-fit sm:max-h-[85dvh] sm:max-w-2xl sm:rounded-xl sm:border sm:border-line"
    style={{ margin: "auto", padding: "max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom))" }}>
    <Header title={title}><button type="button" className={secondary} style={actionSpace} onClick={onClose}>إغلاق</button></Header>{children}
  </dialog>;
}

export function Logo() {
  const [missing, setMissing] = useState(false);
  return <div className="flex items-center gap-3">
    {!missing && <Image unoptimized src="/logo.png" alt="" width={44} height={44} className="size-11 object-contain" onError={() => setMissing(true)} />}
    <span className="text-xl font-bold text-gold-light">سولو ليمو</span>
  </div>;
}

const links = [
  ["/", "لوحة التحكم"], ["/bookings", "الحجوزات"], ["/customers", "العملاء"],
  ["/bookings/new", "حجز جديد"], ["/reports", "التقارير"],
];

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const [authError, setAuthError] = useState("");
  const active = links.find(([href]) => href === pathname)?.[0] ||
    links.find(([href]) => href !== "/" && pathname.startsWith(href + "/"))?.[0];
  const navigation = <nav aria-label="القائمة الرئيسية" className="grid gap-1">
    {links.map(([href, label]) => <Link key={href} href={href} aria-current={active === href ? "page" : undefined}
      onClick={() => setMenu(false)} className={`flex min-h-11 items-center rounded-xl font-semibold ${active === href ? "bg-gold text-navy" : "text-muted hover:bg-navy"}`}
      style={actionSpace}>{label}</Link>)}
    <button className={secondary} style={{ ...actionSpace, marginTop: 12 }} onClick={async () => {
      try {
        const { error } = await database().auth.signOut({ scope: "local" });
        if (error) throw error;
        window.location.replace("/login");
      } catch (failure) { setAuthError(errorText(failure)); }
    }}>تسجيل الخروج</button>
    {authError && <Notice error>{authError}</Notice>}
  </nav>;
  return <>
    <header className="sticky top-0 z-20 border-b border-line bg-navy lg:hidden" style={{ padding: "max(8px, env(safe-area-inset-top)) 16px 8px" }}>
      <div className="flex items-center justify-between"><Logo /><button type="button" aria-label="القائمة" aria-expanded={menu} className={secondary} style={actionSpace} onClick={() => setMenu(!menu)}>☰</button></div>
      {menu && <div style={{ paddingTop: 10 }}>{navigation}</div>}
    </header>
    <aside className="fixed inset-y-0 start-0 hidden w-64 overflow-auto border-e border-line bg-navy-light lg:block" style={{ padding: 20 }}>
      <div style={{ marginBottom: 28 }}><Logo /><p className="text-sm text-muted">نظام الإدارة</p></div>{navigation}
    </aside>
    <div className="grid min-w-0 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <main className="enter w-full min-w-0 max-w-7xl lg:col-start-2" style={{ marginInline: "auto", padding: "22px clamp(14px, 3vw, 40px) max(22px, env(safe-area-inset-bottom))" }}>{children}</main>
    </div>
  </>;
}
