export type QType = "mcq" | "flashcard";
export type Option = { id: string; text: string };

export type Question = {
  id: string; type: QType; statement: string; back: string; options: Option[]; correct_option: string | null;
  explanation: string; notes: string; subject_id: string; topic_id: string | null; tags: string[];
  difficulty: number; source: string; favorite: boolean; dedupe_key: string; import_id: string | null;
  deleted_at: string | null; created_at: string; updated_at: string;
};
export type Overview = Question & {
  attempts: number; hits: number; misses: number; last_correct: boolean | null; last_answered: string | null;
  fsrs_state: number; due: string | null;
};
export type Subject = { id: string; name: string; color: string; icon: string; position: number; daily_limit: number | null; priority: number };
export type Topic = { id: string; subject_id: string; name: string; position: number };
export type CardRow = {
  question_id: string; due: string; stability: number; difficulty: number; elapsed_days: number; scheduled_days: number;
  learning_steps: number; reps: number; lapses: number; state: number; last_review: string | null;
};
export type SessionKind = "review" | "subject" | "topic" | "free" | "errors" | "custom";
export type Session = { id: string; kind: SessionKind; queue: string[]; position: number; status: "active" | "finished"; active_ms: number; started_at: string };
export type Goal = { id: string; kind: "daily_questions" | "weekly_questions" | "daily_minutes" | "weekly_minutes"; target: number; subject_id: string | null };

export const DIFFICULTY = ["", "Fácil", "Média", "Difícil"];
export const STATE = ["Nova", "Aprendendo", "Revisão", "Reaprendendo"];
