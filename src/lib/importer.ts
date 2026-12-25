import Papa from "papaparse";
import type { Option, QType } from "./types";

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_ITEMS = 5000;

export type Raw = Record<string, unknown>;
export type Item = {
  type: QType; statement: string; back: string; topic: string; options: Option[]; correct_option: string | null;
  explanation: string; tags: string[]; difficulty: number; errors: string[];
};
export type Field = "statement" | "back" | "topic" | "options" | "answer" | "explanation" | "tags" | "difficulty"
  | "optA" | "optB" | "optC" | "optD" | "optE";
export type Mapping = Partial<Record<Field, string>>;

export const FIELD_LABELS: Record<Field, string> = {
  statement: "Enunciado / frente", back: "Verso (flashcard)", topic: "Assunto / tema", options: "Lista de alternativas",
  answer: "Resposta correta", explanation: "Explicação", tags: "Etiquetas", difficulty: "Dificuldade",
  optA: "Alternativa A", optB: "Alternativa B", optC: "Alternativa C", optD: "Alternativa D", optE: "Alternativa E",
};

const ALIASES: Record<Field, string[]> = {
  statement: ["question", "pergunta", "enunciado", "statement", "front", "frente", "f", "termo", "term", "prompt"],
  topic: ["topic", "assunto", "tema", "thema", "topico", "topicos", "subjecttopic"],
  back: ["back", "verso", "b", "definition", "definicao"],
  options: ["answeroptions", "options", "alternativas", "choices", "alternatives", "opcoes"],
  answer: ["answer", "correct", "resposta", "correctanswer", "gabarito", "respostacorreta", "correctindex", "correctoption"],
  explanation: ["explanation", "explicacao", "rationale", "justificativa", "comentario"],
  tags: ["tags", "etiquetas"],
  difficulty: ["difficulty", "dificuldade"],
  optA: ["a", "alternativaa", "optiona"], optB: ["alternativab", "optionb"], optC: ["c", "alternativac", "optionc"],
  optD: ["d", "alternativad", "optiond"], optE: ["e", "alternativae", "optione"],
};

export const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
/** Chave para detectar duplicatas: ignora caixa, acentos, pontuação e espaços. */
export const dedupeKey = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}+\-*/=<>%]+/gu, "").slice(0, 2000);

/** Remove HTML perigoso já na entrada (a exibição também é sanitizada). */
export const clean = (v: unknown) =>
  String(v ?? "")
    .replace(/<(script|style|iframe|object|embed)\b[\s\S]*?(<\/\1\s*>|$)/gi, "")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/\u0000/g, "")
    .trim()
    .slice(0, 20000);

function findRecords(data: unknown, depth = 0): Raw[] | null {
  if (Array.isArray(data)) {
    if (data.every((x) => Array.isArray(x))) return (data as unknown[][]).map((r) => ({ front: r[0], back: r[1] }));
    const objs = data.filter((x): x is Raw => !!x && typeof x === "object" && !Array.isArray(x));
    return objs.length ? objs : null;
  }
  if (data && typeof data === "object" && depth < 4) {
    const entries = Object.entries(data as Raw);
    const preferred = ["questions", "cards", "flashcards", "quiz", "items", "questoes", "data"];
    entries.sort(([a], [b]) => (preferred.indexOf(norm(a)) + 99) % 100 - (preferred.indexOf(norm(b)) + 99) % 100);
    for (const [, v] of entries) {
      const found = findRecords(v, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

export function parseFile(name: string, text: string): { format: "json" | "csv"; records: Raw[] } {
  if (new Blob([text]).size > MAX_FILE_BYTES) throw new Error("Arquivo maior que 5 MB.");
  const body = text.replace(/^\uFEFF/, "");
  let records: Raw[] | null;
  let format: "json" | "csv";
  if (/\.json$/i.test(name)) {
    format = "json";
    try { records = findRecords(JSON.parse(body)); } catch { throw new Error("JSON inválido ou incompleto."); }
  } else if (/\.(csv|tsv|txt)$/i.test(name)) {
    format = "csv";
    const res = Papa.parse<string[]>(body, { skipEmptyLines: "greedy" });
    const bad = res.errors.find((e) => e.type === "Quotes");
    if (bad) throw new Error(`CSV com aspas não fechadas (linha ${(bad.row ?? 0) + 1}).`);
    const rows = res.data;
    if (!rows.length) records = null;
    else {
      // há cabeçalho quando alguma célula da 1ª linha é um nome conhecido de enunciado/frente
      const hasHeader = rows[0].some((h) => h.trim().length > 1 && ALIASES.statement.includes(norm(h)));
      const header = hasHeader ? rows[0].map((h) => h.trim())
        : rows[0].map((_, i) => ["front", "back"][i] ?? `coluna${i + 1}`);
      records = rows.slice(hasHeader ? 1 : 0).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
    }
  } else throw new Error("Envie um arquivo .json ou .csv.");
  if (!records?.length) throw new Error("Nenhum registro encontrado no arquivo.");
  if (records.length > MAX_ITEMS) throw new Error(`Máximo de ${MAX_ITEMS} registros por arquivo.`);
  return { format, records };
}

export const fieldNames = (records: Raw[]) => [...new Set(records.slice(0, 200).flatMap((r) => Object.keys(r)))];

export function guessMapping(records: Raw[]): Mapping {
  const names = fieldNames(records);
  const map: Mapping = {};
  for (const [field, aliases] of Object.entries(ALIASES) as [Field, string[]][]) {
    for (const a of aliases) {
      const hit = names.find((n) => norm(n) === a && !Object.values(map).includes(n));
      if (hit) { map[field] = hit; break; }
    }
  }
  // "a".."e" só são alternativas quando ao menos A e B existem
  if (map.optA && !names.some((n) => ["b", "alternativab", "optionb"].includes(norm(n)))) delete map.optA;
  else if (map.optA) {
    const b = names.find((n) => norm(n) === "b");
    if (b) { map.optB = b; if (map.back === b) delete map.back; }
  }
  return map;
}

const truthy = (v: unknown) => v === true || /^(true|1|sim|verdadeiro|correct|correta)$/i.test(String(v));

export function convert(record: Raw, map: Mapping): Item {
  const get = (f: Field) => (map[f] ? record[map[f]!] : undefined);
  const errors: string[] = [];
  const statement = clean(get("statement"));
  const topic = clean(get("topic")).slice(0, 160);
  let explanation = clean(get("explanation"));
  const rawTags = get("tags");
  const tags = (Array.isArray(rawTags) ? rawTags : String(rawTags ?? "").split(/[;,|]/))
    .map((t) => clean(t).slice(0, 60)).filter(Boolean);
  const d = norm(String(get("difficulty") ?? ""));
  const difficulty = /^(1|facil|easy)$/.test(d) ? 1 : /^(3|dificil|hard)$/.test(d) ? 3 : 2;

  // alternativas: lista (strings ou objetos) ou colunas A–E
  let list: unknown = get("options");
  if (typeof list === "string" && list.trim()) {
    try { list = JSON.parse(list); } catch { list = (list as string).split(/\s*(?:\||;|\n)\s*/); }
  }
  if (list && !Array.isArray(list) && typeof list === "object") list = Object.values(list as Raw);
  if (!Array.isArray(list) || !list.length) {
    list = (["optA", "optB", "optC", "optD", "optE"] as Field[]).map(get).filter((v) => clean(v) !== "");
  }
  const flagged: number[] = [];
  const options: Option[] = (list as unknown[]).map((o, i) => {
    const id = "abcdefghij"[i] ?? `o${i}`;
    if (o && typeof o === "object") {
      const r = o as Raw;
      if (truthy(r.isCorrect ?? r.is_correct ?? r.correct ?? r.correta)) {
        flagged.push(i);
        explanation ||= clean(r.rationale ?? r.explanation);
      }
      return { id, text: clean(r.text ?? r.texto ?? r.option ?? r.value) };
    }
    return { id, text: clean(o) };
  });

  const type: QType = options.length ? "mcq" : "flashcard";
  if (!statement) errors.push("Enunciado vazio");
  let back = clean(get("back"));
  let correct: string | null = null;

  if (type === "mcq") {
    if (options.length < 2) errors.push("Menos de 2 alternativas");
    if (options.some((o) => !o.text)) errors.push("Alternativa vazia");
    let idx = -1;
    if (flagged.length > 1) errors.push("Mais de uma alternativa marcada como correta");
    else if (flagged.length === 1) idx = flagged[0];
    else {
      const ans = get("answer") ?? get("back");
      const s = clean(ans);
      const col = map.answer ? norm(map.answer) : "";
      idx = options.findIndex((o) => s !== "" && norm(o.text) === norm(s) && o.text.trim().toLowerCase() === s.toLowerCase());
      if (idx < 0 && /^[a-j]$/i.test(s)) idx = "abcdefghij".indexOf(s.toLowerCase());
      // número: só aceito quando a base é explícita (correctIndex é base 0)
      if (idx < 0 && col === "correctindex" && /^\d+$/.test(s)) idx = Number(s);
      else if (idx < 0 && /^\d+$/.test(s)) errors.push("Resposta numérica ambígua: use a letra ou o texto");
    }
    if (idx >= 0 && idx < options.length) correct = options[idx].id;
    else if (!errors.some((e) => e.includes("correta") || e.includes("ambígua"))) errors.push("Resposta correta não identificada");
    back = "";
  } else {
    back ||= clean(get("answer"));
    if (!back && !/\{\{c\d+::/.test(statement)) errors.push("Flashcard sem verso");
  }
  return { type, statement, back, topic, options, correct_option: correct, explanation, tags, difficulty, errors };
}

export function revalidate(it: Item): Item {
  const errors: string[] = [];
  if (!it.statement.trim()) errors.push("Enunciado vazio");
  if (it.type === "mcq") {
    if (it.options.length < 2) errors.push("Menos de 2 alternativas");
    if (it.options.some((o) => !o.text.trim())) errors.push("Alternativa vazia");
    if (!it.options.some((o) => o.id === it.correct_option)) errors.push("Resposta correta não identificada");
  } else if (!it.back.trim() && !/\{\{c\d+::/.test(it.statement)) errors.push("Flashcard sem verso");
  return { ...it, errors };
}
