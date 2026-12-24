export type Candidate = { id: string; subject_id: string; state: number; due: string | null };
export type Limits = {
  session: number; newPerDay: number; reviewsPerDay: number;
  newDone: number; reviewsDone: number;
  subject: Record<string, { limit: number | null; priority: number; done: number }>;
};

/**
 * Fila da revisão automática: aprendizagem/reaprendizagem vencidas, depois revisões vencidas,
 * depois novas. Dentro de cada grupo, maior prioridade da matéria e vencimento mais antigo.
 */
export function buildReviewQueue(cards: Candidate[], l: Limits, now = new Date()): string[] {
  const t = now.getTime();
  const prio = (c: Candidate) => l.subject[c.subject_id]?.priority ?? 0;
  const byPrio = (a: Candidate, b: Candidate) => prio(b) - prio(a) || (a.due ?? "").localeCompare(b.due ?? "");
  const isDue = (c: Candidate) => c.due !== null && new Date(c.due).getTime() <= t;
  const learning = cards.filter((c) => (c.state === 1 || c.state === 3) && isDue(c)).sort(byPrio);
  const reviews = cards.filter((c) => c.state === 2 && isDue(c)).sort(byPrio);
  const fresh = cards.filter((c) => c.state === 0).sort(byPrio);

  const used: Record<string, number> = {};
  const out: string[] = [];
  const take = (list: Candidate[], budget: number) => {
    for (const c of list) {
      if (budget <= 0 || out.length >= l.session) return;
      const s = l.subject[c.subject_id];
      if (s && s.limit !== null && s.done + (used[c.subject_id] ?? 0) >= s.limit) continue;
      used[c.subject_id] = (used[c.subject_id] ?? 0) + 1;
      out.push(c.id);
      budget--;
    }
  };
  take(learning, Infinity); // passos de aprendizagem em andamento não são cortados pelo limite diário
  take(reviews, l.reviewsPerDay - l.reviewsDone);
  take(fresh, l.newPerDay - l.newDone);
  return out;
}

export function shuffle<T>(a: T[], rnd = Math.random): T[] {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}
