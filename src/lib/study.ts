"use client";
import { fetchAll, must } from "@/components/app";
import { supabase } from "./supabase/client";
import { buildReviewQueue, shuffle, type Candidate } from "./session";
import { dayKey } from "./stats";
import type { Prefs } from "./prefs";
import type { SessionKind, Subject } from "./types";

export type DayInfo = {
  cards: Candidate[]; newDone: number; reviewsDone: number; subjectDone: Record<string, number>; queue: string[];
};

/** Situação de hoje: cartões elegíveis, o que já foi feito e a fila automática. */
export async function loadDay(prefs: Prefs, subjects: Subject[]): Promise<DayInfo> {
  const db = supabase();
  const since = new Date(Date.now() - 36 * 3600_000).toISOString();
  const today = dayKey(new Date(), prefs.timezone);
  const [cards, logs] = await Promise.all([
    fetchAll<{ id: string; subject_id: string; fsrs_state: number; due: string | null }>(() =>
      db.from("question_overview").select("id,subject_id,fsrs_state,due").order("created_at").order("id")),
    fetchAll<{ state: number; review: string; question_id: string; questions: { subject_id: string } }>(() =>
      db.from("review_logs").select("state,review,question_id,questions(subject_id)").gte("review", since).order("review").order("id")),
  ]);
  const mine = logs.filter((l) => dayKey(new Date(l.review), prefs.timezone) === today);
  const subjectDone: Record<string, number> = {};
  const seen = new Set<string>();
  let newDone = 0, reviewsDone = 0;
  for (const l of mine) {
    if (l.state === 0) newDone++;
    else if (l.state === 2) reviewsDone++;
    if (!seen.has(l.question_id)) {
      seen.add(l.question_id);
      const s = l.questions?.subject_id;
      subjectDone[s] = (subjectDone[s] ?? 0) + 1;
    }
  }
  const candidates = cards.map((c) => ({ id: c.id, subject_id: c.subject_id, state: c.fsrs_state, due: c.due }));
  const queue = buildReviewQueue(candidates, {
    ...prefs.limits, newDone, reviewsDone,
    subject: Object.fromEntries(subjects.map((s) => [s.id, { limit: s.daily_limit, priority: s.priority, done: subjectDone[s.id] ?? 0 }])),
  });
  return { cards: candidates, newDone, reviewsDone, subjectDone, queue };
}

export async function createSession(kind: SessionKind, ids: string[], prefs: Prefs) {
  if (!ids.length) throw new Error("Nenhuma questão disponível para esta sessão.");
  const list = prefs.study.shuffle && kind !== "review" ? shuffle(ids) : ids;
  const row = must(await supabase().from("study_sessions").insert({ kind, queue: list.slice(0, prefs.limits.session) }).select("id").single()) as { id: string };
  location.assign(`/study/${row.id}`);
}
