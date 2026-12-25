import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Renova a sessão e exige usuário autenticado E autorizado em toda página privada. */
export async function proxy(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const db = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach((c) => req.cookies.set(c.name, c.value));
        res = NextResponse.next({ request: req });
        list.forEach((c) => res.cookies.set(c.name, c.value, c.options));
      },
    },
  });
  const { data: { user } } = await db.auth.getUser();
  const path = req.nextUrl.pathname;
  if (path.startsWith("/login") || path.startsWith("/auth/")) return res;
  const to = (p: string) => {
    const r = NextResponse.redirect(new URL(p, req.url));
    res.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };
  if (!user) return to("/login");
  const { data: ok } = await db.rpc("is_authorized");
  if (!ok) {
    await db.auth.signOut();
    return to("/login?error=unauthorized");
  }
  return res;
}

export const config = { matcher: ["/((?!_next/|api/cron|favicon|.*\\.(?:png|svg|ico)$).*)"] };
