"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { LoadState, must, useApp, useLoad } from "@/components/app";
import { Card } from "@/components/ui";
import { Agenda } from "./calendar/events";
import { supabase } from "@/lib/supabase/client";
import { loadDay } from "@/lib/study";
import { dayKey, duration, pct, type AnswerDay, type ReviewDay } from "@/lib/stats";

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export default function Dashboard() {
  const { prefs, subjects } = useApp();
  const [selected, setSelected] = useState("");
  const { data, error, reload } = useLoad(async () => {
    const [day, stats] = await Promise.all([loadDay(prefs, subjects), supabase().rpc("stats_daily", { p_tz: prefs.timezone })]);
    return { day, ...(must(stats) as { answers: AnswerDay[]; reviews: ReviewDay[] }) };
  }, [prefs.limits, subjects]);
  if (!data) return <LoadState error={error} retry={reload} />;

  const today = dayKey(new Date(), prefs.timezone);
  const [year, month] = today.split("-").map(Number);
  const sel = selected || today;
  const due = data.day.cards.filter((c) => c.state > 0 && c.due && new Date(c.due) <= new Date()).length;
  const total = data.answers.reduce((n, a) => n + a.total, 0);
  const correct = data.answers.reduce((n, a) => n + a.correct, 0);
  const ms = data.answers.filter((a) => a.day === today).reduce((n, a) => n + Number(a.ms), 0);
  const load = MONTHS.map((label, i) => {
    const rows = data.reviews.filter((r) => r.day.startsWith(`${year}-${String(i + 1).padStart(2, "0")}`));
    return { label, fresh: rows.reduce((n, r) => n + Number(r.new), 0), review: rows.reduce((n, r) => n + Number(r.review) + Number(r.learning), 0) };
  });
  const max = Math.max(1, ...load.flatMap((m) => [m.fresh, m.review]));
  const perSubject = subjects.map((s) => ({ ...s, n: data.day.cards.filter((c) => c.subject_id === s.id).length })).filter((s) => s.n);
  const cardsTotal = perSubject.reduce((n, s) => n + s.n, 0);
  let angle = 0;
  const donut = perSubject.map((s, i) => `hsl(0 0% ${[18, 38, 58, 72, 84][i % 5]}%) ${angle}% ${(angle += (100 * s.n) / cardsTotal)}%`).join(",");
  const dueOn = (d: string) => data.day.cards.filter((c) => c.state > 0 && c.due && dayKey(new Date(c.due), prefs.timezone) === d);
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const agenda = subjects.map((s) => ({ ...s, n: dueOn(sel).filter((c) => c.subject_id === s.id).length })).filter((s) => s.n);

  return (
    <div className="grid gap-5 xl:grid-cols-12 items-start">
      <div className="xl:col-span-8 space-y-5 min-w-0">
        <div className="grid gap-4 sm:grid-cols-3">
          {([["/today", "Revisões Pendentes", due], ["/stats", "Taxa de Acerto", total ? `${pct(correct, total)}%` : "—"], ["/goals", "Tempo Estudado Hoje", duration(ms)]] as const).map(([href, label, value]) =>
            <Link key={href} href={href}><Card>
              <div className="flex justify-between items-start"><p className="text-xs font-medium text-muted">{label}</p><span className="grid place-items-center size-8 rounded-full border border-line text-muted"><ArrowRight size={14} aria-hidden /></span></div>
              <p className="text-2xl font-bold tabular-nums">{value}</p></Card></Link>)}
        </div>
        <Card>
          <div className="flex flex-wrap justify-between gap-2 mb-4"><h2 className="text-sm font-semibold">Visão Geral de Carga de Estudo</h2>
            <p className="flex gap-4 text-xs text-muted"><span><i className="inline-block size-2.5 rounded-sm bg-primary/35 mr-1" />Novos</span><span><i className="inline-block size-2.5 rounded-sm bg-primary mr-1" />Revisões FSRS</span></p></div>
          {!load.some((m) => m.fresh || m.review) ? <p className="h-56 grid place-items-center text-sm text-muted text-center">Sem revisões neste ano ainda.</p> : <div className="flex gap-2 h-56">{load.map((m) =>
            <div key={m.label} className="flex-1 flex flex-col min-w-0" title={`${m.label}: ${m.fresh} novos, ${m.review} revisões`}>
              <div className="flex-1 flex items-end justify-center gap-1 border-b border-line">
                <div className="w-1/3 max-w-3 rounded-t bg-primary/35" style={{ height: `${(100 * m.fresh) / max}%` }} />
                <div className="w-1/3 max-w-3 rounded-t bg-primary" style={{ height: `${(100 * m.review) / max}%` }} /></div>
              <span className="text-center text-xs text-muted mt-2">{m.label}</span></div>)}</div>}
        </Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Card><h2 className="text-sm font-semibold mb-4">Distribuição por Matéria</h2>
            {!cardsTotal ? <p className="text-sm text-muted">Sem questões ainda.</p> : <div className="flex items-center gap-5">
              <div aria-hidden className="grid place-items-center size-28 shrink-0 rounded-full" style={{ background: `conic-gradient(${donut})` }}><div className="size-16 rounded-full bg-card" /></div>
              <ul className="flex-1 min-w-0 space-y-1.5 text-xs">{perSubject.map((s) => <li key={s.id} className="flex items-center gap-2"><span className="size-2 rounded-full bg-neutral-500" /><span className="flex-1 truncate">{s.name}</span><b>{pct(s.n, cardsTotal)}%</b></li>)}</ul></div>}
          </Card>
          <Card><h2 className="text-sm font-semibold mb-4">Atalhos Rápidos</h2><div className="grid grid-cols-2 gap-2.5">
            {[["/editor/new", "Nova Pergunta"], ["/subjects", "Nova Matéria"], ["/today", "Personalizar Hoje"], ["/stats", "Estatísticas"]].map(([href, label]) =>
              <Link key={href} href={href} className="rounded-xl bg-subtle border border-transparent p-4 text-xs font-semibold hover:border-primary">{label}</Link>)}
          </div></Card>
        </div>
      </div>
      <div className="xl:col-span-4 space-y-5">
        <Card><div className="flex justify-between mb-3"><h2 className="text-sm font-semibold">{MONTHS[month - 1]} {year}</h2><Link href="/calendar" className="text-xs font-medium text-primary">Ver tudo</Link></div>
          <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
            {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <span key={i} className="text-muted">{d}</span>)}
            {Array.from({ length: first }, (_, i) => <span key={`v${i}`} />)}
            {Array.from({ length: days }, (_, i) => {
              const key = `${today.slice(0, 7)}-${String(i + 1).padStart(2, "0")}`;
              return <button key={key} aria-pressed={sel === key} onClick={() => setSelected(key)} className={`mx-auto size-7 rounded-full ${sel === key ? "bg-primary text-on-primary" : dueOn(key).length ? "underline decoration-primary decoration-2 underline-offset-4" : ""}`}>{i + 1}</button>;
            })}
          </div></Card>
        <Agenda date={sel} />
        <Card><h2 className="text-sm font-semibold mb-3">Revisões do dia {sel.slice(8)}</h2>
          {!agenda.length ? <p className="text-xs text-muted">Nenhuma revisão prevista neste dia.</p> : <ul className="space-y-2.5">{agenda.map((s) =>
            <li key={s.id} className="flex items-center gap-3 rounded-xl bg-subtle p-3"><span className="grid place-items-center size-11 rounded-lg bg-neutral-700 dark:bg-neutral-300 text-white dark:text-neutral-900 text-xs font-bold">{s.n}</span>
              <span className="text-xs"><span className="block text-muted">Revisão FSRS</span><b>{s.name}</b></span></li>)}</ul>}
        </Card>
      </div>
    </div>
  );
}
