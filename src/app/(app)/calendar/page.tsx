"use client";
import { useState } from "react";
import { LoadState, fetchAll, must, useApp, useLoad } from "@/components/app";
import { Button, Card, cx, PageHeader, Stats } from "@/components/ui";
import { Agenda } from "./events";
import { supabase } from "@/lib/supabase/client";
import { addDays, dayKey, duration, weekStart, type AnswerDay, type ReviewDay } from "@/lib/stats";

export default function Calendar() {
  const { prefs } = useApp();
  const today = dayKey(new Date(), prefs.timezone);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const { data, error, reload } = useLoad(async () => {
    const db = supabase();
    const stats = must(await db.rpc("stats_daily", { p_tz: prefs.timezone })) as { answers: AnswerDay[]; reviews: ReviewDay[] };
    const cards = await fetchAll<{ due: string }>(() => db.from("question_overview").select("due").not("due", "is", null).order("id"));
    return { ...stats, cards };
  }, []);
  if (!data) return <LoadState error={error} retry={reload} />;

  // previsão: cada cartão conta na sua próxima data; vencidos contam hoje
  const due = new Map<string, number>();
  for (const c of data.cards) {
    let k = dayKey(new Date(c.due), prefs.timezone);
    if (k < today) k = today;
    due.set(k, (due.get(k) ?? 0) + 1);
  }
  const done = new Map(data.reviews.map((r) => [r.day, r.total]));
  const answers = data.answers.reduce((m, a) => { const v = m.get(a.day) ?? [0, 0]; return m.set(a.day, [v[0] + a.total, v[1] + Number(a.ms)]); }, new Map<string, number[]>());
  const totalAnswers = data.answers.reduce((n, a) => n + a.total, 0);
  const perAnswer = totalAnswers ? data.answers.reduce((n, a) => n + Number(a.ms), 0) / totalAnswers : 30000;

  const start = weekStart(month + "-01");
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const busiest = Math.max(1, ...cells.filter((d) => d >= today).map((d) => due.get(d) ?? 0));
  const shift = (n: number) => { const d = new Date(month + "-15T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); setMonth(d.toISOString().slice(0, 7)); };
  const label = new Date(month + "-15T12:00:00Z").toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  return (
    <>
      <PageHeader eyebrow="PLANEJAMENTO" title="Calendário de estudos" description="Visualize sua atividade e as revisões distribuídas ao longo do tempo." />
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="eyebrow uppercase tracking-[.18em]">VISÃO MENSAL</p><h2 className="mt-2 text-3xl md:text-4xl font-semibold tracking-tight capitalize">{label}</h2><p className="mt-1 text-sm text-muted">Selecione um dia para consultar revisões, atividade e tempo dedicado.</p></div>
        <div className="flex items-center gap-2"><Button variant="outline" onClick={() => shift(-1)}>← Anterior</Button><Button variant="outline" onClick={() => { setMonth(today.slice(0, 7)); setSelected(today); }}>Hoje</Button><Button variant="outline" onClick={() => shift(1)}>Próximo →</Button></div>
      </section>
{(() => {
        const studied = [...answers].filter(([d]) => d.startsWith(month));
        return <Stats className="grid-cols-2 sm:grid-cols-3" items={[["Respostas no mês", studied.reduce((n, [, v]) => n + v[0], 0)], ["Dias estudados", studied.length], ["Tempo no mês", duration(studied.reduce((n, [, v]) => n + v[1], 0))]]} />;
      })()}
      <div className="split">
      <Card className="!p-3">
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">{["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => <div key={d}>{d}</div>)}</div>
        <div className="grid grid-cols-7 gap-1">{cells.map((d) => {
          const p = d >= today ? due.get(d) ?? 0 : 0;
          const r = done.get(d) ?? 0;
          return <button key={d} onClick={() => setSelected(d)} aria-pressed={selected === d} aria-label={`${d}: ${p} previstas, ${r} concluídas`}
            className={cx("min-h-20 rounded-lg border p-1 text-left text-xs", selected === d ? "border-primary" : "border-line",
              !d.startsWith(month) && "opacity-40", p >= busiest * 0.7 && p > 0 && "bg-primary/15")}>
            <span className={cx(d === today && "font-bold text-primary")}>{Number(d.slice(8))}</span>
            {p > 0 && <span className="block">{p} prev.</span>}{r > 0 && <span className="block text-success">{r} ✓</span>}
          </button>;
        })}</div>
      </Card>
      <div className="rail space-y-4"><Agenda date={selected} />
      <Card className="text-sm space-y-3">
        <h2 className="font-medium">{selected.split("-").reverse().join("/")}</h2>
        {selected >= today && <p>Revisões previstas{selected === today ? " (inclui pendentes)" : ""}: {due.get(selected) ?? 0} · volume estimado: {duration((due.get(selected) ?? 0) * perAnswer)}</p>}
        <p>Revisões agendadas concluídas: {done.get(selected) ?? 0}</p>
        <p>Respostas no dia: {answers.get(selected)?.[0] ?? 0} · tempo: {duration(answers.get(selected)?.[1] ?? 0)}</p>
        <p className="text-xs text-muted">A previsão usa o agendamento atual e muda quando o FSRS recalcula um cartão.</p>
      </Card></div></div>
    </>
  );
}
