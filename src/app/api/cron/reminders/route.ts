import { NextResponse } from "next/server";
import { authorizedCron } from "@/lib/cron";
import { adminClient } from "@/lib/supabase/admin";
import { mergePrefs } from "@/lib/prefs";
import { dayKey, goalProgress } from "@/lib/stats";
import { APP_NAME } from "@/lib/config";

export const dynamic = "force-dynamic";
type Note = { id: string; user_id: string; title: string; body: string; attempts: number };

/** Chame de hora em hora. A chave única (usuário, dia) impede avisos repetidos. */
export async function GET(req: Request) {
  if (!authorizedCron(req)) return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  const db = adminClient();
  const now = new Date();
  const report = { created: 0, sent: 0, failed: 0 };
  const { data: users, error } = await db.from("preferences").select("user_id,data");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  for (const u of users ?? []) {
    const p = mergePrefs(u.data);
    if (!p.notify.enabled) continue;
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: p.timezone, hour: "numeric", hourCycle: "h23", weekday: "short" }).formatToParts(now);
    const hour = Number(parts.find((x) => x.type === "hour")!.value);
    const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.find((x) => x.type === "weekday")!.value);
    // ">=" cobre execuções atrasadas no mesmo dia
    if (hour < p.notify.hour || !p.notify.days.includes(weekday)) continue;

    const lines: string[] = [];
    const today = dayKey(now, p.timezone);
    if (p.notify.review) {
      const { count } = await db.from("question_overview").select("id", { count: "exact", head: true }).eq("user_id", u.user_id).lte("due", now.toISOString());
      if (count) lines.push(`${count} revisões pendentes.`);
    }
    if (p.notify.goals) {
      const { data: goals } = await db.from("goals").select("*").eq("user_id", u.user_id).eq("kind", "daily_questions").is("subject_id", null);
      if (goals?.length) {
        const since = new Date(now.getTime() - 36 * 3600_000).toISOString();
        const { data: answers } = await db.from("answers").select("answered_at").eq("user_id", u.user_id).gte("answered_at", since).limit(1000);
        const done = goalProgress(goals[0], (answers ?? []).map((a) => ({ day: dayKey(new Date(a.answered_at), p.timezone), subject_id: "", total: 1, correct: 0, ms: 0 })), today);
        if (done < goals[0].target) lines.push(`Faltam ${goals[0].target - done} questões para a meta de hoje.`);
      }
    }
    if (!lines.length) continue;
    const { data: inserted } = await db.from("notifications").upsert(
      { user_id: u.user_id, kind: "reminder", title: "Hora de estudar", body: lines.join(" "), dedupe_key: `reminder:${today}`,
        email_status: p.notify.email ? "pending" : "none" },
      { onConflict: "user_id,dedupe_key", ignoreDuplicates: true }).select("id");
    report.created += inserted?.length ?? 0;
  }

  const key = process.env.RESEND_API_KEY, from = process.env.EMAIL_FROM;
  if (key && from) {
    const since = new Date(now.getTime() - 20 * 3600_000).toISOString(); // dentro da janela de idempotência do provedor
    const { data: queue } = await db.from("notifications").select("id,user_id,title,body,attempts")
      .in("email_status", ["pending", "failed", "sending"]).lt("attempts", 3).gte("created_at", since);
    for (const n of (queue ?? []) as Note[]) {
      // reserva o envio: só uma execução consegue incrementar a tentativa
      const { data: claimed } = await db.from("notifications").update({ email_status: "sending", attempts: n.attempts + 1 })
        .eq("id", n.id).eq("attempts", n.attempts).select("id");
      if (!claimed?.length) continue;
      try {
        const { data: user } = await db.auth.admin.getUserById(n.user_id);
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": n.id },
          body: JSON.stringify({ from, to: [user.user!.email], subject: `${APP_NAME}: ${n.title}`,
            text: `${n.body}\n\n${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/today` }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
        await db.from("notifications").update({ email_status: "sent", last_error: null }).eq("id", n.id);
        report.sent++;
      } catch (e) {
        await db.from("notifications").update({ email_status: "failed", last_error: (e as Error).message }).eq("id", n.id);
        report.failed++;
      }
    }
  }
  return NextResponse.json({ ...report, emailConfigured: !!(key && from) });
}
