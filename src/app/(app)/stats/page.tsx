"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { Subtopics } from "@/components/subtopics";
import { Activity } from "@/components/activity";
import { LoadState, fetchAll, must, useApp, useLoad } from "@/components/app";
import { Card, Empty, Segmented, Stats as StatStrip, Title } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { retrievability } from "@/lib/fsrs";
import { addDays, dayKey, duration, pct, streak, type AnswerDay, type ReviewDay, type TopicStat } from "@/lib/stats";
import { byDay, type ChartKind } from "@/components/charts";
import type { CardRow } from "@/lib/types";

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

  const mastered = studied.filter((c) => c.state === 2 && c.stability >= 21).length;
  const reviews = data.reviews.reduce((n, r) => n + Number(r.total), 0);
  const sequence = streak(data.answers.map((a) => a.day), today);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(today.slice(0, 7) + "-15T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() - 11 + i);
    const key = d.toISOString().slice(0, 7);
    return { key, label: d.toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", ""), n: days.filter((x) => x.day.startsWith(key)).reduce((n, x) => n + x.total, 0) };
  });
  const maxMonth = Math.max(1, ...months.map((m) => m.n));
  const status = [["Dominados", mastered, "var(--success)"], ["Em revisão", studied.filter((c) => c.state === 2).length - mastered, "var(--primary)"],
    ["Aprendendo", studied.filter((c) => c.state !== 2).length, "var(--warning)"], ["Novos", data.cards.length - studied.length, "var(--muted)"]] as const;
  const cardsTotal = status.reduce((n, x) => n + x[1], 0);
  let angle = 0;
  const donut = status.map(([, n, c]) => `${c} ${angle}% ${(angle += cardsTotal ? (100 * n) / cardsTotal : 0)}%`).join(",");
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const from = addDays(today, -55 + i * 7), to = addDays(from, 6);
    const rows = days.filter((x) => x.day >= from && x.day <= to);
    const t = rows.reduce((n, x) => n + x.total, 0);
    return { from, rate: t ? pct(rows.reduce((n, x) => n + x.correct, 0), t) : null };
  });
  const points = weeks.flatMap((w, i) => (w.rate === null ? [] : [{ x: 30 + i * 77, y: 130 - 1.2 * w.rate, rate: w.rate }]));
  const last28 = Array.from({ length: 28 }, (_, i) => { const d = addDays(today, i - 27); return { d, n: days.find((x) => x.day === d)?.total ?? 0 }; });
  const maxDay = Math.max(1, ...last28.map((x) => x.n));

  const chart = (kind: ChartKind, title: string, className = "") => (
    <Card className={`min-w-0 ${className}`}>
      <h2 className="eyebrow mb-3">{title}</h2>
      <Chart kind={kind} answers={data.answers} reviews={data.reviews} subjects={subjects} />
    </Card>
  );

  const tabs = <Segmented label="Visão" className="mb-4" value={tab} onChange={setTab} options={TABS.map((t) => [t, t] as const)} />;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <section className="relative overflow-hidden rounded-[1.75rem] bg-fg text-bg p-6 md:p-8 grid gap-6 md:grid-cols-[1fr_auto] md:items-end">
        <div className="absolute -right-20 -top-24 size-64 rounded-full border border-bg/10" />
        <div className="relative"><p className="text-xs uppercase tracking-[.2em] opacity-60">ACOMPANHAMENTO · SEU HISTÓRICO</p><h2 className="mt-3 text-3xl md:text-4xl font-semibold tracking-tight">Entenda como você aprende.</h2><p className="mt-2 max-w-xl text-sm opacity-65">Mais do que contar respostas, acompanhe retenção, consistência e os assuntos que merecem atenção.</p></div>
        <div className="relative flex items-end gap-5"><div><b className="block text-5xl md:text-6xl font-semibold tracking-tight tabular-nums">{rate}%</b><span className="text-xs opacity-65">taxa de acerto</span></div><div className="border-l border-bg/20 pl-5 pb-1"><b className="block text-xl font-semibold tabular-nums">{total}</b><span className="text-xs opacity-65">respostas registradas</span></div></div>
      </section>

      {tabs}

      {tab === "Visão geral" && <>
        <StatStrip className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" items={[
          ["Taxa de retenção", retention], ["Total de revisões", reviews], ["Sequência", sequence === 1 ? "1 dia" : `${sequence} dias`],
          ["Tempo total", duration(data.answers.reduce((n, a) => n + Number(a.ms), 0))], ["Cards dominados", mastered]]} />

        <div className="grid gap-4 mb-4 lg:grid-cols-12">
          <Card className="lg:col-span-8">
            <h2 className="text-sm font-semibold mb-3">Constância Mensal (últimos 12 meses)</h2>
            <div className="flex gap-2 h-48">{months.map((m) => <div key={m.key} title={`${m.label}: ${m.n} respostas`} className="flex-1 min-w-0 flex flex-col items-center gap-1 text-xs">
              <div className="flex-1 w-full flex items-end justify-center border-b border-line"><div className="w-full max-w-5 rounded-t bg-primary" style={{ height: `${(100 * m.n) / maxMonth}%` }} /></div>
              <span className="text-muted">{m.label}</span></div>)}</div>
          </Card>
          <Card className="lg:col-span-4">
            <h2 className="text-sm font-semibold mb-4">Status dos Cards</h2>
            <div aria-hidden className="mx-auto grid place-items-center size-32 rounded-full" style={{ background: `conic-gradient(${donut})` }}><div className="size-20 rounded-full bg-card" /></div>
            <ul className="grid grid-cols-2 gap-2 mt-4 text-xs text-muted">{status.map(([l, n, c]) => <li key={l} className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: c }} />{l} ({n})</li>)}</ul>
          </Card>
        </div>

        <Card className="mb-4">
          <h2 className="text-sm font-semibold mb-3">Acertos por semana (últimas 8 semanas)</h2>
          <svg viewBox="0 0 600 160" className="w-full h-auto" role="img" aria-label={weeks.map((w) => `${w.from}: ${w.rate ?? "sem respostas"}`).join(", ")}>
            {[10, 70, 130].map((y) => <line key={y} x1="20" x2="590" y1={y} y2={y} stroke="var(--line)" />)}
            <polyline fill="none" stroke="var(--primary)" strokeWidth="2.5" strokeLinejoin="round" points={points.map((p) => `${p.x},${p.y}`).join(" ")} />
            {points.map((p) => <g key={p.x}><circle cx={p.x} cy={p.y} r="4" fill="var(--primary)" /><text x={p.x} y={p.y - 8} textAnchor="middle" fontSize="10" fill="var(--muted)">{p.rate}%</text></g>)}
            {weeks.map((w, i) => <text key={w.from} x={30 + i * 77} y="152" textAnchor="middle" fontSize="10" fill="var(--muted)">{w.from.slice(8)}/{w.from.slice(5, 7)}</text>)}
          </svg>
        </Card>

        <div>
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
        </div>
      </>}

      {tab === "Assuntos" && <Subtopics topics={data.topics} />}

      {tab === "Atividade" && <div className="space-y-4">
        <Card className="max-w-md"><h2 className="text-sm font-semibold mb-3">Heatmap Semanal (últimos 28 dias)</h2>
          <div className="grid grid-cols-7 gap-1.5">{last28.map((x) => <div key={x.d} role="img" title={`${x.d.split("-").reverse().join("/")}: ${x.n} respostas`} aria-label={`${x.d}: ${x.n} respostas`} className="aspect-square rounded-md border border-line"
            style={{ background: x.n ? `color-mix(in srgb, var(--primary) ${25 + (75 * x.n) / maxDay}%, var(--card))` : "var(--subtle)" }} />)}</div>
        </Card>
        <Activity days={days} today={today} />
      </div>}
    </div>
  );
}