import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

// Transpila o módulo real em memória para manter compatibilidade com Node 20.19+.
const source = await readFile(new URL("../src/lib/backup.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
const { packBackup, readBackup } = await import(moduleUrl);

const tableNames = [
  "profiles", "preferences", "subjects", "events", "topics", "imports",
  "questions", "tags", "question_versions", "card_states", "review_logs",
  "study_sessions", "exams", "exam_items", "exam_templates", "answers",
  "goals", "achievements", "notifications", "drafts", "files", "activity_log",
];

const makeTables = () => Object.fromEntries(tableNames.map(name => [name, []]));
const makeData = (tables) => ({
  app: "study-system",
  version: 1,
  exported_at: "2026-12-26T00:00:00.000Z",
  tables,
});

test("accepts a complete current backup", async () => {
  const backup = await packBackup(makeData(makeTables()), []);
  const restored = await readBackup(JSON.stringify(backup));
  assert.deepEqual(restored.data.tables, makeTables());
});

test("rejects a current backup missing a required table", async () => {
  const tables = makeTables();
  delete tables.questions;
  const backup = await packBackup(makeData(tables), []);
  await assert.rejects(
    readBackup(JSON.stringify(backup)),
    /Tabelas ausentes: questions/,
  );
});

test("keeps events optional for pre-agenda compatibility", async () => {
  const tables = makeTables();
  delete tables.events;
  const backup = await packBackup(makeData(tables), []);
  const restored = await readBackup(JSON.stringify(backup));
  assert.deepEqual(restored.data.tables.events, []);
});

test("rejects unknown tables", async () => {
  const tables = makeTables();
  tables.unexpected = [];
  const backup = await packBackup(makeData(tables), []);
  await assert.rejects(readBackup(JSON.stringify(backup)), /tabela desconhecida/);
});

test("rejects a backup whose content no longer matches its checksum", async () => {
  const backup = await packBackup(makeData(makeTables()), []);
  backup.data.tables.questions = [{ statement: "alterada" }];
  await assert.rejects(readBackup(JSON.stringify(backup)), /Falha de integridade/);
});

test("converts the legacy envelope and fills absent tables", async () => {
  const legacy = {
    app: "Study System",
    version: 1,
    exported_at: "2026-12-26T00:00:00.000Z",
    data: { profiles: [] },
  };
  const restored = await readBackup(JSON.stringify(legacy));
  assert.deepEqual(restored.data.tables.profiles, []);
  assert.deepEqual(restored.data.tables.events, []);
  assert.equal(Object.keys(restored.data.tables).length, tableNames.length);
});
