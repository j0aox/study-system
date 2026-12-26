import { supabase } from "./supabase";
import { uploadBackupMedia } from "./backup-storage";
import {
  packBackup,
  readBackup,
  type BackupData,
  type BackupFile,
  type BackupMedia,
} from "./backup";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getClient() {
  if (!supabase) throw new Error("O Supabase não está configurado neste ambiente.");
  return supabase;
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const separator = result.indexOf(",");
      if (separator < 0) reject(new Error("Não foi possível codificar uma mídia do backup."));
      else resolve(result.slice(separator + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Falha ao ler uma mídia."));
    reader.readAsDataURL(blob);
  });
}

function getOwnedPath(path: string, userId: string): string {
  const parts = path.split("/");
  if (parts.length < 2 || !UUID_PATTERN.test(parts[0]) ||
    parts.some(part => !part || part === "." || part === "..")) {
    throw new Error("O backup contém um caminho de mídia inválido.");
  }
  return `${userId}/${parts.slice(1).join("/")}`;
}

/** Exporta todas as tabelas pelo RPC autorizado e incorpora os objetos do Storage. */
export async function createBackup(): Promise<BackupFile> {
  const db = getClient();
  const { data: payload, error } = await db.rpc("export_backup");
  if (error) throw new Error(`Falha ao exportar os dados: ${error.message}`);
  if (!isRecord(payload) || payload.app !== "study-system" || payload.version !== 1 ||
    typeof payload.exported_at !== "string" || !isRecord(payload.tables)) {
    throw new Error("O Supabase retornou um formato de backup inesperado.");
  }

  const tables = payload.tables as Record<string, unknown[]>;
  const fileRows = tables.files ?? [];
  if (!Array.isArray(fileRows)) throw new Error("A lista de arquivos do banco está inválida.");

  const media: BackupMedia[] = [];
  for (const row of fileRows) {
    if (!isRecord(row) || typeof row.path !== "string" || typeof row.mime !== "string") {
      throw new Error("Existe um registro de mídia inválido no banco.");
    }
    const { data: blob, error: downloadError } = await db.storage.from("media").download(row.path);
    if (downloadError || !blob) {
      throw new Error(`Não foi possível incluir a mídia "${row.path}". O backup foi cancelado.`);
    }
    media.push({ path: row.path, mime: row.mime, base64: await toBase64(blob) });
  }

  const backupData: BackupData = {
    app: "study-system",
    version: 1,
    exported_at: payload.exported_at,
    tables,
  };
  return packBackup(backupData, media);
}

/** Restaura mídias em caminhos exclusivos antes de chamar o RPC transacional do banco. */
export type RestoreBackupResult = { counts: unknown; cleanupWarning?: string };

export async function restoreBackup(file: BackupFile, mode: "merge" | "replace"): Promise<RestoreBackupResult> {
  const db = getClient();
  const { data: authData, error: authError } = await db.auth.getUser();
  if (authError || !authData.user) {
    throw new Error("É necessário estar autenticado para restaurar um backup.");
  }
  const userId = authData.user.id;
  let previousMediaPaths: string[] = [];
  if (mode === "replace") {
    const { data: existingFiles, error: filesError } = await db.from("files").select("path");
    if (filesError) throw new Error(`Não foi possível verificar as mídias atuais: ${filesError.message}`);
    previousMediaPaths = (existingFiles ?? [])
      .map(row => row.path)
      .filter((path): path is string => typeof path === "string" && path.length > 0);
  }
  const restoreId = crypto.randomUUID();
  const pathMap = new Map<string, string>();
  const fileRows = file.data.tables.files ?? [];
  if (!Array.isArray(fileRows)) throw new Error("A lista de arquivos do backup está inválida.");

  for (const row of fileRows) {
    if (!isRecord(row) || typeof row.path !== "string" || typeof row.mime !== "string") {
      throw new Error("O backup contém um registro de arquivo inválido.");
    }
    const ownedPath = getOwnedPath(row.path, userId);
    const relativePath = ownedPath.slice(userId.length + 1);
    pathMap.set(row.path, `${userId}/restore-${restoreId}/${relativePath}`);
  }

  if (pathMap.size !== file.media.length || file.media.some(item => !pathMap.has(item.path))) {
    throw new Error("As mídias e os registros de arquivos do backup não correspondem.");
  }

  const restoredData: BackupData = {
    ...file.data,
    tables: {
      ...file.data.tables,
      files: fileRows.map(row => {
        if (!isRecord(row) || typeof row.path !== "string") return row;
        return { ...row, path: pathMap.get(row.path) };
      }),
    },
  };

  const uploadedPaths = await uploadBackupMedia(
    file.media,
    pathMap,
    async (item, targetPath) => {
      const bytes = Uint8Array.from(atob(item.base64), character => character.charCodeAt(0));
      const { error: uploadError } = await db.storage.from("media").upload(
        targetPath,
        new Blob([bytes], { type: item.mime }),
        { contentType: item.mime, upsert: false },
      );
      if (uploadError) throw new Error(`Falha ao restaurar uma mídia: ${uploadError.message}`);
    },
    async paths => {
      const { error: cleanupError } = await db.storage.from("media").remove(paths);
      if (cleanupError) throw new Error(cleanupError.message);
    },
  );

  try {

    const { data, error } = await db.rpc("restore_backup", { p: restoredData, p_mode: mode });
    if (error) throw new Error(`Falha ao restaurar os dados: ${error.message}`);

    if (mode === "replace" && previousMediaPaths.length) {
      const { error: cleanupError } = await db.storage.from("media").remove(previousMediaPaths);
      if (cleanupError) {
        return {
          counts: data,
          cleanupWarning: `Dados restaurados, mas ${previousMediaPaths.length} mídia(s) antiga(s) não puderam ser removidas: ${cleanupError.message}`,
        };
      }
    }
    return { counts: data };
  } catch (error) {
    if (uploadedPaths.length) {
      const { error: cleanupError } = await db.storage.from("media").remove(uploadedPaths);
      if (cleanupError) {
        throw new Error(`${error instanceof Error ? error.message : "Falha ao restaurar o backup."} Os arquivos enviados parcialmente também não puderam ser removidos: ${cleanupError.message}`);
      }
    }
    throw error;
  }
}

export { readBackup };

export function download(name: string, content: string, type: string) {
  const blobUrl = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = blobUrl;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}
