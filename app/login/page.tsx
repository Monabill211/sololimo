import { Suspense } from "react";
import LoginForm from "./login-form";
import { Notice } from "../components/ui";

async function Login({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  return <LoginForm initialError={typeof error === "string" ? error : ""} />;
}

export default function Page(props: PageProps<"/login">) {
  return <Suspense fallback={<Notice>جارٍ التحميل…</Notice>}><Login {...props} /></Suspense>;
}
