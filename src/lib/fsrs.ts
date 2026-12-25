import { createEmptyCard, fsrs, generatorParameters, type Card, type Grade } from "ts-fsrs";
import type { CardRow, SessionKind } from "./types";
import type { Prefs } from "./prefs";

export function scheduler(cfg: Prefs["fsrs"]) {
  const w = cfg.weights && (cfg.weights.length === 21 || cfg.weights.length === 19) ? cfg.weights : undefined;
  return fsrs(generatorParameters({
    request_retention: Math.min(0.99, Math.max(0.7, cfg.retention)),
    maximum_interval: cfg.maxInterval,
    enable_fuzz: true,
    ...(w ? { w } : {}),
  }));
}

export function toCard(row: CardRow | null | undefined, now = new Date()): Card {
  if (!row) return createEmptyCard(now);
  return {
    due: new Date(row.due), stability: row.stability, difficulty: row.difficulty, elapsed_days: row.elapsed_days,
    scheduled_days: row.scheduled_days, learning_steps: row.learning_steps, reps: row.reps, lapses: row.lapses,
    state: row.state, last_review: row.last_review ? new Date(row.last_review) : undefined,
  };
}

export const LEARN_AHEAD_MS = 20 * 60_000;

/** rating: 1 Errei, 2 Difícil, 3 Bom, 4 Fácil. */
export function review(row: CardRow | null | undefined, rating: number, cfg: Prefs["fsrs"], now = new Date()) {
  const { card, log } = scheduler(cfg).next(toCard(row, now), now, rating as Grade);
  return { card, log, expectedReps: row?.reps ?? 0 };
}

export function retrievability(row: CardRow, cfg: Prefs["fsrs"], now = new Date()): number {
  return scheduler(cfg).get_retrievability(toCard(row), now, false) as number;
}

/** Texto curto do próximo intervalo, para os botões de avaliação. */
export function intervalLabel(row: CardRow | null | undefined, rating: number, cfg: Prefs["fsrs"], now = new Date()) {
  const min = (review(row, rating, cfg, now).card.due.getTime() - now.getTime()) / 60000;
  if (min < 60) return `${Math.max(1, Math.round(min))} min`;
  if (min < 1440) return `${Math.round(min / 60)} h`;
  if (min < 43200) return `${Math.round(min / 1440)} d`;
  if (min < 525600) return `${(min / 43200).toFixed(1)} mês`;
  return `${(min / 525600).toFixed(1)} a`;
}

/**
 * Regra de sessões extras: uma resposta só altera o agendamento se o cartão já venceu,
 * ou se é um cartão novo estudado em sessão regular (revisão, matéria ou assunto).
 * Praticar um cartão antes do vencimento nunca muda a data dele.
 */
export function affectsSchedule(kind: SessionKind, row: CardRow | null | undefined, now = new Date()) {
  if (!row || row.state === 0) return kind === "review" || kind === "subject" || kind === "topic" || kind === "errors";
  // passos de (re)aprendizagem podem ser antecipados em até 20 minutos, dentro da própria sessão
  const ahead = row.state === 1 || row.state === 3 ? LEARN_AHEAD_MS : 0;
  return new Date(row.due).getTime() <= now.getTime() + ahead;
}
