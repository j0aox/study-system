export type BackupFile = {
  format: "study-system-backup"; checksum: string;
  data: { app: string; version: number; exported_at: string; tables: Record<string, unknown[]> };
  media: { path: string; mime: string; base64: string }[];
};

export async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function packBackup(data: BackupFile["data"], media: BackupFile["media"]): Promise<BackupFile> {
  return { format: "study-system-backup", checksum: await sha256(JSON.stringify([data, media])), data, media };
}

/** Valida estrutura, versão e integridade antes de qualquer escrita. */
export async function readBackup(text: string): Promise<BackupFile> {
  let f: BackupFile;
  try { f = JSON.parse(text); } catch { throw new Error("Arquivo de backup corrompido (JSON inválido)."); }
  if (f?.format !== "study-system-backup" || !f.data?.tables || !Array.isArray(f.media))
    throw new Error("Este arquivo não é um backup completo do sistema.");
  if (f.data.version !== 1) throw new Error("Versão de backup não suportada.");
  if ((await sha256(JSON.stringify([f.data, f.media]))) !== f.checksum)
    throw new Error("Falha de integridade: o arquivo foi alterado ou está incompleto.");
  return f;
}
