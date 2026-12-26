import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/backup-storage.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
const { uploadBackupMedia } = await import(moduleUrl);

const items = [
  { path: "source/a.png", mime: "image/png", base64: "YQ==" },
  { path: "source/b.png", mime: "image/png", base64: "Yg==" },
];
const paths = new Map([
  ["source/a.png", "user/restore-1/a.png"],
  ["source/b.png", "user/restore-1/b.png"],
]);

test("uploads all media and returns the paths to clean up after an RPC failure", async () => {
  const uploaded = [];
  const result = await uploadBackupMedia(items, paths, async (_item, path) => {
    uploaded.push(path);
  }, async () => {});
  assert.deepEqual(uploaded, ["user/restore-1/a.png", "user/restore-1/b.png"]);
  assert.deepEqual(result, uploaded);
});

test("removes the attempted path when Storage may have stored an upload before its response failed", async () => {
  const removed = [];
  await assert.rejects(
    uploadBackupMedia(items, paths, async (_item, path) => {
      if (path.endsWith("b.png")) throw new Error("resposta de upload perdida");
    }, async attempted => { removed.push(...attempted); }),
    /resposta de upload perdida/,
  );
  assert.deepEqual(removed, ["user/restore-1/a.png", "user/restore-1/b.png"]);
});

test("reports both the upload failure and a cleanup failure", async () => {
  await assert.rejects(
    uploadBackupMedia(items, paths, async () => {
      throw new Error("falha de upload");
    }, async () => {
      throw new Error("falha de remoção");
    }),
    /falha de upload.*não puderam ser removidos: falha de remoção/,
  );
});

test("rejects missing path mappings without attempting an upload", async () => {
  let uploadCalled = false;
  await assert.rejects(
    uploadBackupMedia(items, new Map(), async () => { uploadCalled = true; }, async () => {}),
    /não possui registro correspondente/,
  );
  assert.equal(uploadCalled, false);
});
