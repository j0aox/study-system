import { onColor } from "../src/lib/color";
import { describe, expect, it } from "vitest";
import { affectsSchedule, review } from "../src/lib/fsrs";
import { DEFAULT_PREFS, mergePrefs } from "../src/lib/prefs";
import { buildReviewQueue } from "../src/lib/session";
import { convert, dedupeKey, guessMapping, parseFile } from "../src/lib/importer";
import { goalProgress, mastery, streak } from "../src/lib/stats";
import { renderMarkdown } from "../src/lib/markdown";
import { packBackup, readBackup } from "../src/lib/backup";
import type { CardRow } from "../src/lib/types";

const load = (name: string, text: string) => {
  const { records } = parseFile(name, text);
  const m = guessMapping(records);
  return records.map((r) => convert(r, m));
};
const now = new Date("2026-05-10T12:00:00Z");
const row = (c: ReturnType<typeof review>["card"]): CardRow =>
  ({ ...c, question_id: "q", due: c.due.toISOString(), last_review: c.last_review!.toISOString() });

describe("FSRS", () => {
  it("cartão novo avança e Fácil agenda mais longe que Errei", () => {
    const again = review(null, 1, DEFAULT_PREFS.fsrs, now);
    const easy = review(null, 4, DEFAULT_PREFS.fsrs, now);
    expect(easy.card.due > again.card.due).toBe(true);
    expect(again.card.reps).toBe(1);
    expect(again.log.state).toBe(0);
  });
  it("erro em cartão em revisão vai para reaprendizagem e conta lapso", () => {
    const a = review(null, 4, DEFAULT_PREFS.fsrs, now);
    const later = new Date(a.card.due.getTime() + 1000);
    const b = review(row(a.card), 1, DEFAULT_PREFS.fsrs, later);
    expect(b.card.state).toBe(3);
    expect(b.card.lapses).toBe(1);
    expect(b.expectedReps).toBe(1);
  });
  it("passo de aprendizagem repetido na sessão conta para o agendamento", () => {
    const c = row(review(null, 1, DEFAULT_PREFS.fsrs, now).card);
    expect(c.state).toBe(1);
    expect(affectsSchedule("review", c, now)).toBe(true);
  });
  it("praticar antes do vencimento não altera o agendamento", () => {
    const c = row(review(null, 4, DEFAULT_PREFS.fsrs, now).card);
    expect(affectsSchedule("review", c, now)).toBe(false);
    expect(affectsSchedule("free", null, now)).toBe(false);
    expect(affectsSchedule("review", null, now)).toBe(true);
  });
});

describe("fila de revisão", () => {
  it("respeita limites diários, por matéria e prioridade", () => {
    const due = "2026-05-09T00:00:00Z";
    const q = buildReviewQueue(
      [{ id: "n1", subject_id: "a", state: 0, due: null }, { id: "n2", subject_id: "b", state: 0, due: null },
       { id: "r1", subject_id: "a", state: 2, due }, { id: "r2", subject_id: "b", state: 2, due },
       { id: "fut", subject_id: "a", state: 2, due: "2027-01-01T00:00:00Z" }],
      { session: 10, newPerDay: 1, reviewsPerDay: 10, newDone: 0, reviewsDone: 0,
        subject: { a: { limit: 1, priority: 0, done: 0 }, b: { limit: null, priority: 5, done: 0 } } }, now);
    expect(q).toEqual(["r2", "r1", "n2"]);
  });
});

describe("importação", () => {
  it("quiz no formato answerOptions", () => {
    const [q] = load("q.json", JSON.stringify({ title: "t", questions: [{ question: "2+2?",
      answerOptions: [{ text: "3", isCorrect: false }, { text: "4", isCorrect: true, rationale: "soma" }] }] }));
    expect(q).toMatchObject({ type: "mcq", correct_option: "b", explanation: "soma", errors: [] });
  });
  it("flashcards JSON e CSV sem cabeçalho", () => {
    expect(load("f.json", '{"cards":[{"f":"A","b":"B"}]}')[0]).toMatchObject({ type: "flashcard", statement: "A", back: "B", errors: [] });
    expect(load("f.csv", '"O que é, afinal?",Resposta\nQ2,R2')).toHaveLength(2);
  });
  it("CSV com colunas A–D e gabarito por letra", () => {
    const [q] = load("m.csv", "pergunta,a,b,c,d,gabarito\nX?,um,dois,tres,quatro,C");
    expect(q).toMatchObject({ type: "mcq", correct_option: "c", errors: [] });
  });
  it("não adivinha resposta numérica", () => {
    expect(load("m.json", '[{"question":"x","options":["2","5"],"answer":1}]')[0].errors.length).toBeGreaterThan(0);
  });
  it("remove scripts e recusa arquivos inválidos", () => {
    expect(load("x.json", '[{"front":"a<script>alert(1)</script>","back":"b"}]')[0].statement).toBe("a");
    expect(() => parseFile("x.json", "{oops")).toThrow();
    expect(() => parseFile("x.exe", "a")).toThrow();
    expect(() => parseFile("x.csv", "")).toThrow();
  });
  it("chave de duplicata ignora acentos e pontuação, mas não operadores", () => {
    expect(dedupeKey("É o quê?")).toBe(dedupeKey("e o que"));
    expect(dedupeKey("2+2")).not.toBe(dedupeKey("2-2"));
  });
});

describe("estatísticas", () => {
  it("não conclui com amostra pequena", () => {
    const base = { subject_id: "s", topic_id: null, questions: 20, answered: 3, attempts: 3, hits: 3, w_total: 3, w_hits: 3 };
    expect(mastery(base).score).toBeNull();
    expect(mastery({ ...base, answered: 20, attempts: 40, hits: 38, w_total: 40, w_hits: 38 }).label).toBe("Bom domínio");
  });
  it("sequência e metas", () => {
    expect(streak(["2026-05-08", "2026-05-09"], "2026-05-10")).toBe(2);
    expect(streak(["2026-05-07"], "2026-05-10")).toBe(0);
    const a = [{ day: "2026-05-04", subject_id: "s", total: 5, correct: 1, ms: 120000 }];
    expect(goalProgress({ kind: "weekly_questions", subject_id: null }, a, "2026-05-10")).toBe(5);
    expect(goalProgress({ kind: "daily_minutes", subject_id: null }, a, "2026-05-10")).toBe(0);
  });
});

describe("conteúdo e backup", () => {
  it("sanitiza HTML, renderiza fórmula e cloze", () => {
    const h = renderMarkdown('<img src=x onerror=alert(1)> $x^2$ {{c1::Fortaleza}} [a](javascript:alert(1))', "hide");
    expect(h).not.toMatch(/onerror|javascript:/);
    expect(h).toContain("katex");
    expect(h).not.toContain("Fortaleza");
  });
  it("imagem privada vira data-storage", () => {
    expect(renderMarkdown("![x](storage:u/a.png)")).toContain('data-storage="u/a.png"');
  });
  it("detecta backup adulterado", async () => {
    const f = await packBackup({ app: "study-system", version: 1, exported_at: "", tables: { a: [1] } }, []);
    await expect(readBackup(JSON.stringify(f))).resolves.toBeTruthy();
    f.data.tables.a = [2];
    await expect(readBackup(JSON.stringify(f))).rejects.toThrow(/integridade/);
  });
  it("preferências antigas recebem campos novos", () => {
    expect(mergePrefs({ limits: { session: 5 } }).limits.newPerDay).toBe(20);
  });
});

describe("cor do texto sobre a cor principal", () => {
  it("usa branco em cores escuras e preto em cores claras", () => {
    expect(onColor("#4a509d")).toBe("#ffffff");
    expect(onColor("#3b5bfd")).toBe("#ffffff");
    expect(onColor("#ffd43b")).toBe("#0f0d0e");
    expect(onColor("#ffffff")).toBe("#0f0d0e");
  });
});
