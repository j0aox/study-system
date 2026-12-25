export type AnswerDay = { day: string; subject_id: string; total: number; correct: number; ms: number };
export type ReviewDay = { day: string; total: number; new: number; review: number; learning: number };
export type TopicStat = {
  subject_id: string; topic_id: string | null; questions: number; answered: number;
  attempts: number; hits: number; w_total: number; w_hits: number;
};

export const MIN_ATTEMPTS = 10;
export const MIN_QUESTIONS = 5;

/**
 * Domínio estimado (0–100) = 80 × acerto recente + 20 × cobertura.
 * - acerto recente: (acertos ponderados + 1) / (tentativas ponderadas + 2); peso cai pela metade a cada 30 dias.
 * - cobertura: questões já respondidas / questões do assunto.
 * Sem pelo menos 10 tentativas em 5 questões diferentes, não há estimativa.
 */
export function mastery(t: TopicStat) {
  const needed = Math.min(MIN_QUESTIONS, t.questions);
  if (t.attempts < MIN_ATTEMPTS || t.answered < needed || t.questions === 0)
    return { score: null as number | null, label: "Dados insuficientes" };
  const recent = (Number(t.w_hits) + 1) / (Number(t.w_total) + 2);
  const score = Math.round(80 * recent + 20 * (t.answered / t.questions));
  return { score, label: score < 60 ? "Necessita atenção" : score < 80 ? "Em desenvolvimento" : "Bom domínio" };
}

export function dayKey(d: Date, tz: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
export function addDays(key: string, n: number) {
  const d = new Date(key + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Semana começa na segunda-feira. */
export function weekStart(key: string) {
  return addDays(key, -((new Date(key + "T12:00:00Z").getUTCDay() + 6) % 7));
}
/** Dias consecutivos até hoje; se hoje ainda não houve estudo, a sequência de ontem continua válida. */
export function streak(days: Iterable<string>, today: string) {
  const set = new Set(days);
  let cur = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(cur)) { n++; cur = addDays(cur, -1); }
  return n;
}
export function goalProgress(
  goal: { kind: string; subject_id: string | null }, answers: AnswerDay[], today: string,
) {
  const from = goal.kind.startsWith("weekly") ? weekStart(today) : today;
  const rows = answers.filter((a) => a.day >= from && a.day <= today && (!goal.subject_id || a.subject_id === goal.subject_id));
  return goal.kind.endsWith("minutes")
    ? Math.floor(rows.reduce((s, r) => s + Number(r.ms), 0) / 60000)
    : rows.reduce((s, r) => s + r.total, 0);
}
/** Meta sugerida: mediana dos últimos dias estudados + 10%, arredondada. */
export function suggestDaily(answers: AnswerDay[]) {
  const per = new Map<string, number>();
  for (const a of answers) per.set(a.day, (per.get(a.day) ?? 0) + a.total);
  const v = [...per.entries()].sort().slice(-14).map((e) => e[1]).sort((a, b) => a - b);
  if (v.length < 3) return null;
  return Math.max(5, Math.ceil((v[Math.floor(v.length / 2)] * 1.1) / 5) * 5);
}
export function achievements(total: number, correct: number, streakDays: number) {
  return [
    { key: "first", title: "Primeiro passo", desc: "1 questão respondida", ok: total >= 1 },
    { key: "q100", title: "Cem questões", desc: "100 respostas", ok: total >= 100 },
    { key: "q1000", title: "Mil questões", desc: "1.000 respostas", ok: total >= 1000 },
    { key: "s7", title: "Uma semana", desc: "7 dias seguidos", ok: streakDays >= 7 },
    { key: "s30", title: "Um mês", desc: "30 dias seguidos", ok: streakDays >= 30 },
    { key: "acc80", title: "Precisão", desc: "80% de acertos em 100+ respostas", ok: total >= 100 && correct / total >= 0.8 },
  ];
}
export const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);
export const duration = (ms: number) => {
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};
