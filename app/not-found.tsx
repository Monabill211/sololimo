import Link from "next/link";

export default function NotFound() {
  return <main style={{ padding: 20 }}>
    <h1 className="text-2xl font-bold">الصفحة غير موجودة</h1>
    <Link className="inline-flex min-h-11 items-center text-gold-light" href="/">→ لوحة التحكم</Link>
  </main>;
}
