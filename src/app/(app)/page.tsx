"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Fragment, useState } from "react";
import { ArrowDown, ArrowUp, CalendarCheck, Clock, EyeOff, Flame, Layers, Play, RotateCcw, Sparkles, Target } from "lucide-react";
import { LoadState, must, useApp, useLoad } from "@/components/app";
import { Bar, Button, Card, cx, Gauge } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { createSession, loadDay } from "@/lib/study";
import { dayKey, duration, goalProgress, mastery, pct, streak, type AnswerDay, type ReviewDay, type TopicStat } from "@/lib/stats";
import { DEFAULT_PREFS, WIDGETS, type WidgetId } from "@/lib/prefs";
import { byDay, Spark, type ChartKind } from "@/components/charts";
import type { Goal } from "@/lib/types";

const Chart = dynamic(() => import("@/components/charts").then((m) => m.Chart), { ssr: false, loading: () => <div className="h-72" /> });
const ICONS: Partial<Record<WidgetId, [typeof Layers, string]>> = {
  total: [Layers, "bg-primary/12 text-primary"], due: [RotateCcw, "bg-danger/12 text-danger"],
  fresh: [Sparkles, "bg-primary/12 text-primary"], today: [CalendarCheck, "bg-success/12 text-success"],
  accuracy: [Target, "bg-success/12 text-success"], time: [Clock, "bg-warning/12 text-warning"],
  streak: [Flame, "bg-warning/12 text-warning"],
};
const CHARTS: WidgetId[] = ["evolution", "hits", "volume", "bySubject", "reviews"];

export default function Dashboard() {
  const { prefs, subjects, topics, savePrefs, fail } = useApp();
  const [editing, setEditing] = useState(false);
  const { data, error, reload } = useLoad(async () => {
    const db = supabase();
    const [day, stats, goals, ts] = await Promise.all([loadDay(prefs, subjects), db.rpc("stats_daily", { p_tz: prefs.timezone }), db.from("goals").select("*"), db.rpc("topic_stats")]);
    const s = must(stats) as { answers: AnswerDay[]; reviews: ReviewDay[] };
    return { day, ...s, goals: must(goals) as Goal[], topicStats: must(ts) as TopicStat[] };
  }, [prefs.limits, subjects]);
  if (!data) return <LoadState error={error} retry={reload} />;

  const today = dayKey(new Date(), prefs.timezone);
  const total = data.answers.reduce((n, a) => n + a.total, 0);
  const correct = data.answers.reduce((n, a) => n + a.correct, 0);
  const due = data.day.cards.filter((c) => c.state > 0 && c.due && new Date(c.due) <= new Date()).length;
  const hard = data.topicStats.map((t) => ({ t, m: mastery(t) })).filter((x) => x.m.score !== null).sort((a, b) => a.m.score! - b.m.score!).slice(0, 4);
  const days = streak(data.answers.map((a) => a.day), today);
  const values: Partial<Record<WidgetId, string | number>> = {
    total: data.day.cards.length, due, fresh: data.day.cards.filter((c) => c.state === 0).length,
    today: data.answers.filter((a) => a.day === today).reduce((n, a) => n + a.total, 0),
    accuracy: total ? `${pct(correct, total)}%` : "—",
    time: duration(data.answers.reduce((n, a) => n + Number(a.ms), 0)),
    streak: days === 1 ? "1 dia" : `${days} dias`,
  };
  const history = byDay(data.answers).slice(-14);
  const sparks: Partial<Record<WidgetId, number[]>> = { today: history.map((d) => d.total), accuracy: history.map((d) => d.rate), time: history.map((d) => d.minutes) };
  const SPAN: Partial<Record<WidgetId, string>> = { evolution: "col-span-2 lg:col-span-3", bySubject: "col-span-2 lg:col-span-1", hits: "col-span-2", volume: "col-span-2", reviews: "col-span-2", hard: "col-span-2" };
  const { order, hidden } = prefs.dashboard;
  const visible = order.filter((w) => !hidden.includes(w));
  const move = (w: WidgetId, d: number) => {
    const list = [...order];
    const from = list.indexOf(w);
    const target = visible[visible.indexOf(w) + d];
    if (!target) return;
    const to = list.indexOf(target);
    [list[from], list[to]] = [list[to], list[from]];
    savePrefs({ dashboard: { order: list, hidden } });
  };

  return (
    <>
      <section className="hero mb-4 flex flex-wrap items-center gap-6 p-6 md:p-8">
        <div className="flex-1 min-w-64">
          <p className="text-sm opacity-80">{new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="text-3xl font-bold tracking-tight mt-1">{data.day.queue.length ? `${data.day.queue.length} questões na fila de hoje` : "Fila de hoje concluída"}</h1>
          <p className="text-sm opacity-80 mt-1">{days > 0 ? `Sequência de ${values.streak}.` : "Estude hoje para começar uma sequência."} {due} revisões pendentes.</p>
          <div className="flex flex-wrap gap-2 mt-5">
            <Button className="!bg-white !text-[#14143a] dark:!bg-primary dark:!text-black" onClick={() => data.day.queue.length ? createSession("review", data.day.queue, prefs).catch(fail) : location.assign("/today")}><Play size={16} />Começar a estudar</Button>
            <Button variant="ghost" className="!text-white border border-white/30 hover:!bg-white/10" onClick={() => setEditing(!editing)}>{editing ? "Concluir" : "Personalizar"}</Button>
          </div>
        </div>
        {data.goals[0] && <Gauge className="dark:text-primary" value={goalProgress(data.goals[0], data.answers, today)} max={data.goals[0].target} label={data.goals[0].kind.startsWith("daily") ? "Meta de hoje" : "Meta da semana"} />}
      </section>
      {!data.day.cards.length && <Card className="mb-4 text-sm">Comece criando uma <Link href="/subjects" className="underline">matéria</Link> e depois <Link href="/editor/new" className="underline">crie</Link> ou <Link href="/import" className="underline">importe</Link> questões.</Card>}
      {editing && <Card className="mb-4 flex flex-wrap gap-2 items-center">
        {hidden.map((w) => <Button key={w} variant="outline" onClick={() => savePrefs({ dashboard: { order, hidden: hidden.filter((x) => x !== w) } })}>+ {WIDGETS[w]}</Button>)}
        <Button variant="ghost" onClick={() => savePrefs({ dashboard: structuredClone(DEFAULT_PREFS.dashboard) })}>Restaurar layout padrão</Button>
      </Card>}
      <div className="grid grid-cols-2 lg:grid-cols-4 grid-flow-dense gap-4">
        {visible.map((w) => (
          <Fragment key={w}>
          {w === visible.find((x) => CHARTS.includes(x)) && <Card className="col-span-full !py-4 flex flex-wrap items-center gap-x-6 gap-y-2">
            <span aria-hidden className="grid place-items-center size-10 rounded-full bg-primary text-white"><Target size={18} /></span>
            <h2 className="font-semibold mr-auto">Desempenho</h2>
            {([["Respostas", total], ["Acertos", correct], ["Erros", total - correct], ["Hoje", values.today]] as const).map(([l, v]) =>
              <p key={l} className="text-sm text-muted border-l border-line pl-4">{l}: <b className="text-xl text-fg tabular-nums ml-1">{v}</b></p>)}
          </Card>}
          <Card className={cx("min-w-0", SPAN[w], w === "goals" && "col-span-2 lg:col-span-1")}>
            <div className={cx("flex justify-between items-center gap-1", (CHARTS.includes(w) || w === "hard") && "border-b border-line pb-3 mb-3")}>
              <h2 className="eyebrow">{WIDGETS[w]}</h2>
              {!editing && ICONS[w] && (([Icon, tone]) => <span className={cx("rounded-lg p-1.5 shrink-0", tone)}><Icon size={16} aria-hidden /></span>)(ICONS[w]!)}
              {editing && <span className="flex">
                <Button variant="ghost" aria-label="Mover antes" onClick={() => move(w, -1)}><ArrowUp size={14} /></Button>
                <Button variant="ghost" aria-label="Mover depois" onClick={() => move(w, 1)}><ArrowDown size={14} /></Button>
                <Button variant="ghost" aria-label="Ocultar" onClick={() => savePrefs({ dashboard: { order, hidden: [...hidden, w] } })}><EyeOff size={14} /></Button></span>}
            </div>
            {values[w] !== undefined && <p className="text-3xl font-semibold tracking-tight tabular-nums mt-3">{values[w]}</p>}
            {sparks[w] && <Spark values={sparks[w]!} />}
            {w === "goals" && <div className="space-y-2 mt-2">{data.goals.length ? data.goals.map((g) =>
              <Bar key={g.id} label={`${g.kind.startsWith("daily") ? "Diária" : "Semanal"} (${g.kind.endsWith("minutes") ? "min" : "questões"})`} value={goalProgress(g, data.answers, today)} max={g.target} />)
              : <Link href="/goals" className="underline text-sm">Criar meta</Link>}</div>}
            {w === "hard" && <ul className="text-sm mt-1 space-y-3">{hard.length ? hard.map(({ t, m }) => {
              const sub = subjects.find((x) => x.id === t.subject_id);
              return <li key={`${t.subject_id}${t.topic_id}`} className="grid grid-cols-[minmax(0,1fr)_6rem_2rem] items-center gap-3">
                <span className="truncate"><b className="font-medium">{topics.find((x) => x.id === t.topic_id)?.name ?? "Sem assunto"}</b><span className="block text-xs text-muted">{sub?.name} · {m.label}</span></span>
                <span className="h-3 rounded-full bg-subtle overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${m.score}%`, background: "var(--chart-1)" }} /></span>
                <span className="text-right tabular-nums font-semibold">{m.score}</span></li>;
            }) : <li className="text-muted">Ainda não há respostas suficientes para estimar.</li>}</ul>}
            {CHARTS.includes(w) && <Chart kind={w as ChartKind} answers={data.answers} reviews={data.reviews} subjects={subjects} />}
          </Card></Fragment>))}
      </div>
    </>
  );
}
