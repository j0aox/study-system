"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { Subtopics } from "@/components/subtopics";
import { Activity } from "@/components/activity";
import { LoadState, fetchAll, must, useApp, useLoad } from "@/components/app";
import { Card, Empty, Stats as StatStrip, Title } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { retrievability } from "@/lib/fsrs";
import { dayKey, duration, pct, type AnswerDay, type ReviewDay, type TopicStat } from "@/lib/stats";
import { byDay, type ChartKind } from "@/components/charts";
import { STATE, type CardRow } from "@/lib/types";

const Chart = dynamic(() => import("@/components/charts").then((m) => m.Chart), { ssr: false });

const TABS = ["Visão geral", "Assuntos", "Atividade"] as const;
const tone = (p: number) => (p >= 80 ? "bg-success" : p >= 60 ? "bg-warning" : "bg-danger");

export default function Stats() {
  const { prefs, subjects } = useApp();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Visão geral");
  const { data, error, reload } = useLoad(async () => {
    const db = supabase();
    const [stats, ts, cards] = await Promise.all([
      db.rpc("stats_daily", { p_tz: prefs.timezone }), db.rpc("topic_stats"),
      fetchAll<CardRow & { questions: { subject_id: string; topic_id: string | null; deleted_at: string | null } }>(() =>
        db.from("card_states").select("*,questions(subject_id,topic_id,deleted_at)").order("question_id")),
    ]);
    return { ...(must(stats) as { answers: AnswerDay[]; reviews: ReviewDay[] }), topics: must(ts) as TopicStat[], cards: cards.filter((c) => !c.questions.deleted_at) };
  }, []);
  if (!data) return <LoadState error={error} retry={reload} />;
  if (!data.answers.length) return <><Title>Estatísticas</Title><Empty title="Responda algumas questões para ver suas estatísticas." /></>;

  const days = byDay(data.answers);
  const total = days.reduce((n, d) => n + d.total, 0), correct = days.reduce((n, d) => n + d.correct, 0);
  const rate = pct(correct, total);
  const today = dayKey(new Date(), prefs.timezone);
  const studied = data.cards.filter((c) => c.state > 0);
  const retention = studied.length
    ? Math.round((100 * studied.reduce((n, c) => n + retrievability(c, prefs.fsrs), 0)) / studied.length) + "%" : "—";

  const chart = (kind: ChartKind, title: string, className = "") => (
    <Card className={`min-w-0 ${className}`}>
      <h2 className="eyebrow mb-3">{title}</h2>
      <Chart kind={kind} answers={data.answers} reviews={data.reviews} subjects={subjects} />
    </Card>
  );

  const tabs = (
    <nav className="flex gap-1 rounded-xl bg-line p-1">
      {TABS.map((t) => (
        <button key={t} type="button" onClick={() => setTab(t)} aria-pressed={tab === t}
          className={`min-h-10 rounded-lg px-4 text-sm font-medium transition ${tab === t ? "bg-card text-primary shadow-sm" : "text-muted hover:text-fg"}`}>
          {t}
        </button>
      ))}
    </nav>
  );

  return (
    <>
      <Title actions={tabs}>Estatísticas</Title>

      {tab === "Visão geral" && <>
        <StatStrip className="grid-cols-2 md:grid-cols-5 mb-4" items={[
          ["Respostas", total], ["Acertos", `${rate}%`],
          ["Tempo", duration(data.answers.reduce((n, a) => n + Number(a.ms), 0))],
          ["Erros", total - correct], ["Retenção estimada", retention]]} />

        <div className="grid gap-4 mb-4 md:grid-cols-3">
          {chart("volume", "Respostas por dia", "md:col-span-2")}
          <Card className="text-center">
            <h2 className="eyebrow mb-4 text-left">Acertos e erros</h2>
            <div className="mx-auto grid size-36 place-items-center rounded-full"
              style={{ background: `conic-gradient(var(--success) ${rate}%, var(--danger) 0)` }}>
              <div className="grid size-28 place-items-center rounded-full bg-card text-2xl font-bold">{rate}%</div>
            </div>
            <p className="mt-4 text-sm text-muted">{correct} acertos · {total - correct} erros</p>
          </Card>
          {chart("evolution", "Evolução (% de acerto)", "md:col-span-3")}
          {chart("reviews", "Distribuição das revisões", "md:col-span-3")}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <h2 className="eyebrow mb-3">Desempenho por matéria</h2>
            <ul className="space-y-3 text-sm">{subjects.map((s) => {
              const rows = data.answers.filter((a) => a.subject_id === s.id);
              const t = rows.reduce((n, a) => n + a.total, 0);
              const p = pct(rows.reduce((n, a) => n + a.correct, 0), t);
              return (
                <li key={s.id}>
                  <div className="mb-1.5 flex justify-between gap-2">
                    <span className="font-medium">{s.name}</span>
                    <span className="text-muted">{t ? `${p}% de ${t}` : "—"}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-line">
                    {t > 0 && <div className={`h-full rounded-full ${tone(p)}`} style={{ width: `${p}%` }} />}
                  </div>
                </li>
              );
            })}</ul>
          </Card>
          <Card>
            <h2 className="eyebrow mb-3">Cartões por estado</h2>
            <ul className="divide-y divide-line text-sm">{[1, 2, 3].map((s) => (
              <li key={s} className="flex justify-between py-2">
                <span>{STATE[s]}</span>
                <span className="font-medium tabular-nums">{data.cards.filter((c) => c.state === s).length}</span>
              </li>
            ))}</ul>
          </Card>
        </div>
      </>}

      {tab === "Assuntos" && <Subtopics topics={data.topics} />}

      {tab === "Atividade" && <Activity days={days} today={today} />}
    </>
  );
}