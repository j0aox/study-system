export type BackupMediaUpload = { path: string; mime: string; base64: string };

/**
 * Uploads backup media and tracks each attempted path before awaiting Storage.
 * This also cleans up the current path when an upload fails ambiguously
 * (for example, the server stored the object but the response was lost).
 */
export async function uploadBackupMedia(
  items: BackupMediaUpload[],
  pathMap: Map<string, string>,
  upload: (item: BackupMediaUpload, targetPath: string) => Promise<void>,
  remove: (paths: string[]) => Promise<void>,
): Promise<string[]> {
  const attemptedPaths: string[] = [];

  try {
    for (const item of items) {
      const targetPath = pathMap.get(item.path);
      if (!targetPath) {
        throw new Error(`A mídia "${item.path}" não possui registro correspondente.`);
      }

      // Register before awaiting: a rejected request may still have reached Storage.
      attemptedPaths.push(targetPath);
      await upload(item, targetPath);
    }

    return attemptedPaths;
  } catch (error) {
    if (attemptedPaths.length) {
      try {
        await remove(attemptedPaths);
      } catch (cleanupError) {
        const originalMessage = error instanceof Error ? error.message : "Falha ao restaurar o backup.";
        const cleanupMessage = cleanupError instanceof Error ? cleanupError.message : "erro desconhecido";
        throw new Error(`${originalMessage} Os arquivos enviados parcialmente também não puderam ser removidos: ${cleanupMessage}`);
      }
    }
    throw error;
  }
}
