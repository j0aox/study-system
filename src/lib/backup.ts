export type BackupData = {
  app: "study-system";
  version: 1;
  exported_at: string;
  tables: Record<string, unknown[]>;
};

export type BackupMedia = {
  path: string;
  mime: string;
  base64: string;
};

export type BackupFile = {
  format: "study-system-backup";
  checksum: string;
  data: BackupData;
  media: BackupMedia[];
};

export const MAX_BACKUP_FILE_BYTES = 150 * 1024 * 1024;

const BACKUP_TABLE_NAMES = [
  "profiles", "preferences", "subjects", "events", "topics", "imports",
  "questions", "tags", "question_versions", "card_states", "review_logs",
  "study_sessions", "exams", "exam_items", "exam_templates", "answers",
  "goals", "achievements", "notifications", "drafts", "files", "activity_log",
] as const;

const BACKUP_TABLES = new Set<string>(BACKUP_TABLE_NAMES);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function completeTables(tables: Record<string, unknown[]>): Record<string, unknown[]> {
  return Object.fromEntries(BACKUP_TABLE_NAMES.map(name => [name, tables[name] ?? []]));
}

function validateTables(value: unknown): Record<string, unknown[]> {
  if (!isRecord(value)) throw new Error("A estrutura das tabelas do backup é inválida.");
  const result: Record<string, unknown[]> = {};
  for (const [name, rows] of Object.entries(value)) {
    if (!BACKUP_TABLES.has(name)) throw new Error(`O backup contém uma tabela desconhecida: "${name}".`);
    if (!Array.isArray(rows)) throw new Error(`A tabela "${name}" não contém uma lista válida.`);
    result[name] = rows;
  }
  return result;
}

function validateMedia(value: unknown): BackupMedia[] {
  if (!Array.isArray(value)) throw new Error("A lista de mídias do backup é inválida.");
  const paths = new Set<string>();
  return value.map((item, index) => {
    if (!isRecord(item) || typeof item.path !== "string" || typeof item.mime !== "string" || typeof item.base64 !== "string") {
      throw new Error(`O item de mídia ${index + 1} está incompleto.`);
    }
    const parts = item.path.split("/");
    if (parts.length < 2 || !UUID_PATTERN.test(parts[0]) || parts.some(part => !part || part === "." || part === "..")) {
      throw new Error("O backup contém um caminho de mídia inválido.");
    }
    if (!/^[\w.+-]+\/[\w.+-]+$/.test(item.mime)) throw new Error("O backup contém um tipo de mídia inválido.");
    if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(item.base64) || !item.base64) {
      throw new Error("O conteúdo de uma mídia está corrompido.");
    }
    if (paths.has(item.path)) throw new Error("O backup contém caminhos de mídia duplicados.");
    paths.add(item.path);
    return { path: item.path, mime: item.mime, base64: item.base64 };
  });
}

function validateMediaReferences(tables: Record<string, unknown[]>, media: BackupMedia[]) {
  const rows = tables.files ?? [];
  const filePaths = new Set<string>();
  for (const row of rows) {
    if (!isRecord(row) || typeof row.path !== "string" || typeof row.mime !== "string") {
      throw new Error("A tabela de arquivos do backup contém um registro inválido.");
    }
    if (filePaths.has(row.path)) throw new Error("A tabela de arquivos contém caminhos duplicados.");
    filePaths.add(row.path);
    const item = media.find(entry => entry.path === row.path);
    if (!item || item.mime !== row.mime) {
      throw new Error(`A mídia associada ao arquivo "${row.path}" está ausente ou inconsistente.`);
    }
  }
  if (media.some(item => !filePaths.has(item.path))) {
    throw new Error("O backup contém uma mídia sem registro correspondente na tabela de arquivos.");
  }
}

export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function packBackup(data: BackupData, media: BackupMedia[]): Promise<BackupFile> {
  return {
    format: "study-system-backup",
    checksum: await sha256(JSON.stringify([data, media])),
    data,
    media,
  };
}

/** Lê o formato atual e migra o backup legado para o envelope atual, sem gravar dados. */
export async function readBackup(text: string): Promise<BackupFile> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Arquivo de backup corrompido (JSON inválido).");
  }
  if (!isRecord(parsed)) throw new Error("Este arquivo não contém um backup válido.");

  if (parsed.format === "study-system-backup") {
    if (!isRecord(parsed.data) || parsed.data.app !== "study-system" || parsed.data.version !== 1 ||
      typeof parsed.data.exported_at !== "string" || typeof parsed.checksum !== "string") {
      throw new Error("O cabeçalho do backup está inválido ou usa uma versão não suportada.");
    }
    const originalTables = validateTables(parsed.data.tables);
    const media = validateMedia(parsed.media);
    const originalData = {
      app: "study-system",
      version: 1,
      exported_at: parsed.data.exported_at,
      tables: originalTables,
    } as BackupData;
    if (await sha256(JSON.stringify([originalData, media])) !== parsed.checksum) {
      throw new Error("Falha de integridade: o arquivo foi alterado ou está incompleto.");
    }
    // Em backups atuais, ausência de uma tabela não significa que ela esteja vazia.
    // Só events permanece opcional para compatibilidade com exportações anteriores à agenda.
    const missingTables = BACKUP_TABLE_NAMES.filter(
      name => name !== "events" && !Object.hasOwn(originalTables, name),
    );
    if (missingTables.length) {
      throw new Error(`O backup está incompleto. Tabelas ausentes: ${missingTables.join(", ")}.`);
    }
    const data = { ...originalData, tables: completeTables(originalTables) };
    validateMediaReferences(data.tables, media);
    return packBackup(data, media);
  }

  // Formato antigo: { app: "Study System", version: 1, exported_at, data: { tabela: [] } }.
  if (parsed.app === "Study System" && parsed.version === 1 && typeof parsed.exported_at === "string") {
    const legacyTables = validateTables(parsed.data);
    const data: BackupData = {
      app: "study-system",
      version: 1,
      exported_at: parsed.exported_at,
      tables: completeTables(legacyTables),
    };
    validateMediaReferences(data.tables, []);
    return packBackup(data, []);
  }

  throw new Error("Este arquivo não é um backup compatível do Study System.");
}
