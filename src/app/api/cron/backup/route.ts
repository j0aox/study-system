import { NextResponse } from "next/server";
import { authorizedCron } from "@/lib/cron";
import { adminClient } from "@/lib/supabase/admin";
import { mergePrefs } from "@/lib/prefs";
import { packBackup } from "@/lib/backup";

export const dynamic = "force-dynamic";
const KEEP = 30;

/** Chame uma vez por dia; respeita a frequência escolhida (diária ou semanal). */
export async function GET(req: Request) {
  if (!authorizedCron(req)) return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  const db = adminClient();
  const { data: users, error } = await db.from("preferences").select("user_id,data");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  let created = 0;
  const failures: string[] = [];
  for (const u of users ?? []) {
    const freq = mergePrefs(u.data).autoBackup;
    if (freq === "off") continue;
    const minAge = (freq === "daily" ? 20 : 24 * 7 - 4) * 3600_000;
    const { data: last } = await db.from("backups").select("created_at").eq("user_id", u.user_id).order("created_at", { ascending: false }).limit(1);
    if (last?.[0] && Date.now() - new Date(last[0].created_at).getTime() < minAge) continue;
    try {
      const { data, error } = await db.rpc("export_backup", { p_user: u.user_id });
      if (error) throw new Error(error.message);
      const body = JSON.stringify(await packBackup(data, [])); // imagens permanecem no bucket "media"
      const path = `${u.user_id}/auto-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      const up = await db.storage.from("backups").upload(path, body, { contentType: "application/json" });
      if (up.error) throw new Error(up.error.message);
      const ins = await db.from("backups").insert({ user_id: u.user_id, storage_path: path, checksum: JSON.parse(body).checksum, size: body.length });
      if (ins.error) throw new Error(ins.error.message);
      created++;
      const { data: old } = await db.from("backups").select("id,storage_path").eq("user_id", u.user_id).order("created_at", { ascending: false }).range(KEEP, KEEP + 100);
      if (old?.length) {
        await db.storage.from("backups").remove(old.map((o) => o.storage_path));
        await db.from("backups").delete().in("id", old.map((o) => o.id));
      }
    } catch (e) {
      failures.push((e as Error).message);
      await db.from("notifications").upsert({ user_id: u.user_id, kind: "backup", title: "Falha no backup automático", body: (e as Error).message,
        dedupe_key: `backup-fail:${new Date().toISOString().slice(0, 10)}` }, { onConflict: "user_id,dedupe_key", ignoreDuplicates: true });
    }
  }
  return NextResponse.json({ created, failures }, { status: failures.length ? 500 : 200 });
}
