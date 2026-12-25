"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, Target } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { dayKey, goalProgress, type AnswerDay } from "@/lib/stats";
import type { Goal } from "@/lib/types";
import { useApp } from "./app";

/** Anel com o progresso da meta, na barra do topo. Clicar abre Metas. */
export function GoalRing() {
  const { prefs, subjects } = useApp();
  const path = usePathname();
  const [goal, setGoal] = useState<{ value: number; target: number; text: string }>();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const refresh = () => setVersion((v) => v + 1);
    window.addEventListener("goals-changed", refresh);
    return () => window.removeEventListener("goals-changed", refresh);
  }, []);

  useEffect(() => {
    let live = true;
    const db = supabase();
    Promise.all([db.from("goals").select("*"), db.rpc("stats_daily", { p_tz: prefs.timezone })]).then(([goals, stats]) => {
      if (!live || goals.error || stats.error) return;
      // diária antes de semanal, geral antes de por matéria, questões antes de minutos
      const rank = (g: Goal) => (g.kind.startsWith("daily") ? 0 : 4) + (g.subject_id ? 2 : 0) + (g.kind.endsWith("minutes") ? 1 : 0);
      const g = [...((goals.data as Goal[] | null) ?? [])].sort((a, b) => rank(a) - rank(b))[0];
      if (!g) return setGoal(undefined);
      const answers = (stats.data as { answers: AnswerDay[] } | null)?.answers ?? [];
      const value = goalProgress(g, answers, dayKey(new Date(), prefs.timezone));
      const unit = g.kind.endsWith("minutes") ? "minutos" : "questões";
      const subject = subjects.find((s) => s.id === g.subject_id)?.name;
      setGoal({
        value, target: g.target,
        text: `${g.kind.startsWith("daily") ? "Meta de hoje" : "Meta da semana"}: ${value} de ${g.target} ${unit}${subject ? ` · ${subject}` : ""}`,
      });
    });
    return () => { live = false; };
  }, [path, prefs.timezone, subjects, version]);

  const percent = goal ? Math.min(100, (100 * goal.value) / goal.target) : 0;
  const done = percent >= 100;
  const label = !goal ? "Definir uma meta" : done ? `${goal.text} (concluída)` : goal.text;

  return (
    <Link href="/goals" title={label} aria-label={label} className="relative grid place-items-center size-10 shrink-0 rounded-full hover:bg-subtle">
      <svg viewBox="0 0 36 36" aria-hidden className={`absolute inset-0.5 size-9 -rotate-90 ${done ? "text-success" : "text-primary"}`}>
        <circle cx="18" cy="18" r="15" fill="none" stroke="var(--line)" strokeWidth="3" />
        {percent > 0 && <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" pathLength={100} strokeDasharray={`${percent} 100`} />}
      </svg>
      {done ? <Check size={16} aria-hidden className="text-success" />
        : goal ? <span aria-hidden className="text-[.625rem] font-semibold tabular-nums">{Math.floor(percent)}%</span>
          : <Target size={14} aria-hidden className="text-muted" />}
    </Link>
  );
}