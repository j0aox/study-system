"use client";
import { must } from "@/components/app";
import { supabase } from "./supabase/client";
import { packBackup, readBackup, type BackupFile } from "./backup";

const toBase64 = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(",")[1]);
  r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});

/** Backup completo: todas as tabelas + as imagens, com soma de verificação. */
export async function createBackup(): Promise<BackupFile> {
  const db = supabase();
  const data = must(await db.rpc("export_backup")) as BackupFile["data"];
  const media: BackupFile["media"] = [];
  for (const f of data.tables.files as { path: string; mime: string }[]) {
    const r = await db.storage.from("media").download(f.path);
    if (r.error) throw new Error(`Não foi possível incluir a imagem ${f.path}; backup cancelado.`);
    media.push({ path: f.path, mime: f.mime, base64: await toBase64(r.data) });
  }
  return packBackup(data, media);
}

export async function restoreBackup(file: BackupFile, mode: "merge" | "replace", userId: string) {
  const db = supabase();
  // imagens primeiro: se falharem, o banco não é alterado. Os caminhos passam para a conta atual.
  let data = file.data;
  const owners = new Set(file.media.map((m) => m.path.split("/")[0]).filter((o) => o !== userId));
  for (const o of owners) {
    if (!/^[0-9a-f-]{36}$/.test(o)) throw new Error("Caminho de imagem inválido no backup.");
    data = JSON.parse(JSON.stringify(data).replaceAll(`${o}/`, `${userId}/`));
  }
  for (const m of file.media) {
    const path = `${userId}/${m.path.split("/").pop()}`;
    const bytes = Uint8Array.from(atob(m.base64), (c) => c.charCodeAt(0));
    const r = await db.storage.from("media").upload(path, new Blob([bytes], { type: m.mime }), { contentType: m.mime, upsert: true });
    if (r.error) throw new Error("Falha ao restaurar imagens: " + r.error.message);
  }
  return must(await db.rpc("restore_backup", { p: data, p_mode: mode }));
}

export { readBackup };

export function download(name: string, content: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
