"use client";
import dynamic from "next/dynamic";
import { LoadState, fetchAll, must, useApp, useLoad } from "@/components/app";
import { Card, Empty, Stats as StatStrip, Title } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { retrievability } from "@/lib/fsrs";
import { addDays, dayKey, duration, mastery, pct, weekStart, type AnswerDay, type ReviewDay, type TopicStat } from "@/lib/stats";
import { byDay, type ChartKind } from "@/components/charts";
import { STATE, type CardRow } from "@/lib/types";

const Chart = dynamic(() => import("@/components/charts").then((m) => m.Chart), { ssr: false });

export default function Stats() {
  const { prefs, subjects, topics } = useApp();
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

  const cards = data.cards;
  const days = byDay(data.answers);
  const total = days.reduce((n, d) => n + d.total, 0), correct = days.reduce((n, d) => n + d.correct, 0);
  const today = dayKey(new Date(), prefs.timezone);
  const period = (key: (d: string) => string) => {
    const m = new Map<string, [number, number]>();
    for (const d of days) { const v = m.get(key(d.day)) ?? [0, 0]; m.set(key(d.day), [v[0] + d.total, v[1] + d.correct]); }
    return [...m].slice(-8).reverse();
  };
  const predicted = (match: (c: (typeof cards)[number]) => boolean) => {
    const list = cards.filter((c) => c.state > 0 && match(c));
    return list.length ? Math.round((100 * list.reduce((n, c) => n + retrievability(c, prefs.fsrs), 0)) / list.length) + "%" : "—";
  };
  const volume = new Map(days.map((d) => [d.day, d.total]));
  const max = Math.max(...volume.values());
  const first = weekStart(addDays(today, -7 * 25));
  const heat = Array.from({ length: 26 * 7 }, (_, i) => addDays(first, i)).filter((d) => d <= today);
  const table = (title: string, rows: [string, [number, number]][], fmt: (k: string) => string) =>
    <Card><h2 className="font-medium mb-2">{title}</h2><table className="w-full text-sm"><tbody>{rows.map(([k, [t, c]]) =>
      <tr key={k}><td>{fmt(k)}</td><td className="text-right">{t} respostas</td><td className="text-right">{pct(c, t)}%</td></tr>)}</tbody></table></Card>;

  return (
    <>
      <Title>Estatísticas</Title>
      <StatStrip className="grid-cols-2 md:grid-cols-5 mb-4" items={[["Respostas", total], ["Acertos", pct(correct, total) + "%"], ["Erros", 100 - pct(correct, total) + "%"],
        ["Tempo", duration(data.answers.reduce((n, a) => n + Number(a.ms), 0))], ["Retenção estimada", predicted(() => true)]]} />
      <div className="grid md:grid-cols-2 gap-4 mb-4">
        {(["evolution", "hits", "volume", "reviews"] as ChartKind[]).map((k) => <Card key={k} className={k === "evolution" || k === "reviews" ? "md:col-span-2 min-w-0" : "min-w-0"}>
          <h2 className="text-sm text-muted mb-2">{{ evolution: "Evolução (% de acerto)", hits: "Acertos e erros", volume: "Respostas por dia", reviews: "Distribuição das revisões", bySubject: "" }[k]}</h2>
          <Chart kind={k} answers={data.answers} reviews={data.reviews} subjects={subjects} /></Card>)}
        {table("Histórico semanal", period(weekStart), (k) => `Semana de ${k.split("-").reverse().join("/")}`)}
        {table("Histórico mensal", period((d) => d.slice(0, 7)), (k) => k.split("-").reverse().join("/"))}
      </div>
      <Card className="mb-4 overflow-x-auto"><h2 className="font-medium mb-2">Mapa de atividade (26 semanas)</h2>
        <div className="grid grid-rows-7 grid-flow-col gap-1 w-max">{heat.map((d) => {
          const n = volume.get(d) ?? 0;
          return <div key={d} title={`${d.split("-").reverse().join("/")}: ${n} respostas`} className="size-3 rounded-xs bg-line">
            {n > 0 && <div className="size-3 rounded-xs bg-primary" style={{ opacity: 0.25 + 0.75 * (n / max) }} />}</div>;
        })}</div></Card>
      <Card className="mb-4 overflow-x-auto">
        <h2 className="font-medium">Domínio por assunto</h2>
        <p className="text-xs text-muted mb-3">Estimativa = 80% acerto recente (peso cai pela metade a cada 30 dias) + 20% cobertura. Exige 10 respostas em 5 questões. A retenção prevista vem do FSRS e é outra medida; nenhuma das duas é certeza.</p>
        <table className="w-full text-sm"><thead><tr className="text-left text-muted"><th>Assunto</th><th>Observado</th><th>Retenção prevista</th><th>Domínio</th></tr></thead><tbody>
          {data.topics.map((t) => { const m = mastery(t); return <tr key={`${t.subject_id}${t.topic_id}`} className="border-t border-line">
            <td className="py-2">{subjects.find((s) => s.id === t.subject_id)?.name} › {topics.find((x) => x.id === t.topic_id)?.name ?? "Sem assunto"}</td>
            <td>{t.attempts ? `${pct(t.hits, t.attempts)}% (${t.attempts})` : "—"}</td>
            <td>{predicted((c) => c.questions.subject_id === t.subject_id && c.questions.topic_id === t.topic_id)}</td>
            <td><span className={m.score === null ? "text-muted" : m.score < 60 ? "text-red-600" : m.score < 80 ? "text-amber-600" : "text-green-600"}>{m.score !== null && `${m.score} · `}{m.label}</span></td></tr>; })}
        </tbody></table>
      </Card>
      <div className="grid md:grid-cols-2 gap-4">
        <Card><h2 className="text-sm text-muted mb-2">Desempenho por matéria</h2><ul className="text-sm">{subjects.map((s) => {
          const r = data.answers.filter((a) => a.subject_id === s.id); const t = r.reduce((n, a) => n + a.total, 0);
          return <li key={s.id} className="flex justify-between"><span>{s.name}</span><span>{t ? `${pct(r.reduce((n, a) => n + a.correct, 0), t)}% de ${t}` : "—"}</span></li>;
        })}</ul></Card>
        <Card><h2 className="text-sm text-muted mb-2">Cartões por estado</h2><ul className="text-sm">{[1, 2, 3].map((s) =>
          <li key={s} className="flex justify-between"><span>{STATE[s]}</span><span>{data.cards.filter((c) => c.state === s).length}</span></li>)}</ul></Card>
      </div>
    </>
  );
}
