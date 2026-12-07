import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  function redirect(error?: string) {
    const url = new URL("/login", request.url);
    if (error) url.searchParams.set("error", error);
    const result = NextResponse.redirect(url);
    response.cookies.getAll().forEach(cookie => result.cookies.set(cookie));
    result.headers.set("Cache-Control", "private, no-store");
    return result;
  }

  if (request.nextUrl.pathname === "/login") return response;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return redirect();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookies) {
        cookies.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (!user) return redirect(authError?.name === "AuthSessionMissingError" ? undefined : authError?.message);
  const { data, error } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (error) return redirect(error.message);
  if (data?.role !== "admin") {
    await supabase.auth.signOut({ scope: "local" });
    return redirect("الدخول متاح لحسابات الإدارة فقط");
  }
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|manifest.webmanifest|logo.png|favicon.ico).*)"],
};
