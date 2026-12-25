"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, BookOpen, CalendarDays, Check, Clock3, Flame, Play, Target } from "lucide-react";
import { LoadState, must, useApp, useLoad } from "@/components/app";
import { Card, MetricCard, PageHeader } from "@/components/ui";
import { Agenda } from "./calendar/events";
import { supabase } from "@/lib/supabase/client";
import { loadDay } from "@/lib/study";
import { dayKey, duration, pct, type AnswerDay, type ReviewDay } from "@/lib/stats";

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export default function Dashboard() {
  const { prefs, subjects, user } = useApp();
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
  const done = data.day.newDone + data.day.reviewsDone;
  const queue = data.day.queue.length;
  const progress = done + queue ? Math.round(100 * done / (done + queue)) : 0;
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
  const greeting = new Date().getHours() < 12 ? "Bom dia" : new Date().getHours() < 18 ? "Boa tarde" : "Boa noite";
  const firstName = user.user_metadata?.full_name?.split(" ")[0] || "estudante";

  return (
    <div className="mx-auto max-w-[1500px] space-y-6">
      <section className="relative overflow-hidden rounded-[2rem] bg-fg text-bg p-6 md:p-9 xl:p-11">
        <div className="absolute -right-20 -top-28 size-80 rounded-full border border-bg/10" />
        <div className="absolute right-10 -bottom-44 size-80 rounded-full border border-bg/10" />
        <div className="relative grid gap-8 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="max-w-2xl">
            <p className="text-xs uppercase tracking-[.22em] opacity-60">{new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })} · SEU ESPAÇO DE APRENDIZAGEM</p>
            <h2 className="mt-5 text-4xl md:text-5xl xl:text-6xl font-semibold tracking-[-.055em] leading-[1.04]">{greeting},<br />{firstName}.</h2>
            <p className="mt-4 max-w-lg text-sm md:text-base opacity-70">Pequenos avanços, todos os dias. Seu próximo passo começa por aqui.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/today" className="inline-flex items-center gap-2 rounded-full bg-bg text-fg px-5 py-3 text-sm font-semibold hover:opacity-90"><Play size={16} /> Iniciar sessão <ArrowUpRight size={16} /></Link>
              <Link href="/library" className="inline-flex items-center gap-2 rounded-full border border-bg/25 px-5 py-3 text-sm font-medium hover:bg-bg/10">Explorar biblioteca</Link>
            </div>
          </div>
          <div className="flex items-center gap-5 lg:pr-5">
            <div className="relative grid size-32 md:size-40 place-items-center rounded-full" style={{ background: `conic-gradient(var(--bg) ${progress}%, rgba(255,255,255,.16) 0)` }}>
              <div className="grid size-[82%] place-items-center rounded-full bg-fg text-center">
                <div><strong className="block text-3xl md:text-4xl font-semibold tabular-nums">{progress}%</strong><span className="text-[10px] uppercase tracking-widest opacity-60">concluído</span></div>
              </div>
            </div>
            <div className="min-w-0"><p className="text-xs uppercase tracking-widest opacity-60">Sua fila de hoje</p><p className="mt-1 text-4xl font-semibold tabular-nums">{queue}</p><p className="text-xs opacity-65">itens restantes</p><div className="mt-3 text-xs opacity-65">{done} já concluídos</div></div>
          </div>
        </div>
      </section>

      <section aria-label="Indicadores" className="grid grid-cols-2 xl:grid-cols-4 gap-px overflow-hidden rounded-2xl border border-line bg-line">
        {[
          { label: "Revisões pendentes", value: due, note: due ? "Precisam da sua atenção" : "Tudo em dia", icon: BookOpen },
          { label: "Precisão acumulada", value: total ? `${pct(correct, total)}%` : "—", note: `${total} respostas registradas`, icon: Target },
          { label: "Tempo de estudo hoje", value: duration(ms), note: "Dedicação nesta data", icon: Clock3 },
          { label: "Cartões concluídos", value: done, note: `${queue} ainda na fila`, icon: Check },
        ].map((item) => <div key={item.label} className="bg-card p-4 md:p-5">
          <div className="flex items-center justify-between gap-2"><span className="text-xs text-muted">{item.label}</span><item.icon size={16} className="text-muted" /></div>
          <p className="mt-3 text-2xl md:text-3xl font-semibold tracking-tight tabular-nums">{item.value}</p>
          <p className="mt-1 text-xs text-muted">{item.note}</p>
        </div>)}
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,.8fr)]">
        <div className="space-y-5 min-w-0">
          <div className="flex items-end justify-between gap-3"><div><p className="eyebrow">PRÓXIMAS AÇÕES</p><h3 className="text-2xl font-semibold tracking-tight mt-1">Onde focar agora</h3></div><Link href="/today" className="text-sm font-medium underline underline-offset-4">Ver plano completo</Link></div>
          <Card className="!p-0 overflow-hidden">
            <div className="flex items-center justify-between gap-3 p-5 border-b border-line"><div><p className="text-sm font-semibold">Revisões por matéria</p><p className="text-xs text-muted mt-1">Itens vencidos ou próximos da revisão</p></div><span className="text-xs text-muted tabular-nums">{due} pendentes</span></div>
            {perSubject.length ? <div className="divide-y divide-line">{perSubject.sort((a,b)=>b.n-a.n).slice(0,7).map((s) => {
              const n = dueOn(today).filter((q) => q.subject_id === s.id).length;
              return <Link key={s.id} href={`/library?subject=${s.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-subtle transition">
                <span className="grid size-10 place-items-center rounded-xl bg-subtle text-sm font-semibold tabular-nums">{n}</span>
                <span className="flex-1 min-w-0"><b className="block truncate text-sm">{s.name}</b><span className="text-xs text-muted">{s.n} questões no acervo</span></span>
                <span className="text-xs text-muted">Abrir <ArrowUpRight size={13} className="inline" /></span>
              </Link>;
            })}</div> : <div className="p-8 text-center"><p className="font-medium">Seu acervo começa aqui</p><p className="text-sm text-muted mt-1">Adicione questões para montar sua rotina.</p><Link href="/editor/new" className="inline-flex mt-4 underline text-sm">Criar primeira questão</Link></div>}
          </Card>

          <Card className="!p-5 md:!p-6">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-5"><div><p className="eyebrow">RITMO DE APRENDIZAGEM</p><h3 className="text-xl font-semibold mt-1">Carga de estudo no ano</h3></div><div className="flex gap-4 text-xs text-muted"><span>Novas</span><span>Revisões</span></div></div>
            {!load.some((m) => m.fresh || m.review) ? <div className="h-44 grid place-items-center text-sm text-muted">Seu histórico aparecerá aqui conforme você estudar.</div> : <div className="flex gap-2 h-44 md:h-52">{load.map((m) =>
              <div key={m.label} className="flex-1 flex flex-col min-w-0" title={`${m.label}: ${m.fresh} novos, ${m.review} revisões`}>
                <div className="flex-1 flex items-end justify-center gap-1 border-b border-line">
                  <div className="w-1/3 max-w-5 rounded-t-sm bg-neutral-300 dark:bg-neutral-700" style={{ height: `${(100 * m.fresh) / max}%` }} />
                  <div className="w-1/3 max-w-5 rounded-t-sm bg-fg" style={{ height: `${(100 * m.review) / max}%` }} /></div>
                <span className="text-center text-[10px] md:text-xs text-muted mt-2">{m.label}</span></div>)}</div>}
          </Card>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="!p-5"><p className="eyebrow">BIBLIOTECA</p><h3 className="font-semibold mt-1">Distribuição do acervo</h3>
              {!cardsTotal ? <p className="text-sm text-muted mt-4">Adicione questões para visualizar sua biblioteca.</p> : <div className="flex items-center gap-4 mt-5">
                <div aria-hidden className="grid place-items-center size-24 shrink-0 rounded-full" style={{ background: `conic-gradient(${donut})` }}><div className="size-14 rounded-full bg-card" /></div>
                <ul className="flex-1 min-w-0 space-y-2 text-xs">{perSubject.slice(0, 5).map((s) => <li key={s.id} className="flex items-center gap-2"><span className="size-2 rounded-full bg-neutral-500" /><span className="flex-1 truncate">{s.name}</span><b>{pct(s.n, cardsTotal)}%</b></li>)}</ul>
              </div>}
              <Link href="/subjects" className="inline-flex items-center gap-1 text-xs font-medium mt-5 hover:underline">Organizar matérias <ArrowUpRight size={13} /></Link>
            </Card>
            <Card className="!p-5"><p className="eyebrow">ATALHOS</p><h3 className="font-semibold mt-1">Continue avançando</h3>
              <div className="mt-4 space-y-2">{[["/exams","Montar um simulado","Pratique com tempo e foco"],["/errors","Revisar pontos fracos","Volte às questões mais difíceis"],["/stats","Analisar desempenho","Entenda sua evolução"]].map(([href,label,detail])=><Link key={href} href={href} className="flex items-center gap-3 border-b border-line py-3 last:border-0 group"><span className="flex-1 min-w-0"><b className="block text-sm">{label}</b><span className="text-xs text-muted">{detail}</span></span><ArrowUpRight size={16} className="text-muted group-hover:text-fg" /></Link>)}</div>
            </Card>
          </div>
        </div>

        <aside className="space-y-5 min-w-0">
          <Card className="!p-5">
            <div className="flex items-center justify-between mb-4"><div><p className="eyebrow">PLANEJAMENTO</p><h3 className="font-semibold mt-1">{MONTHS[month - 1]} {year}</h3></div><CalendarDays size={18} className="text-muted" /></div>
            <div className="grid grid-cols-7 gap-y-2 text-center text-xs">
              {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <span key={i} className="text-muted">{d}</span>)}
              {Array.from({ length: first }, (_, i) => <span key={`v${i}`} />)}
              {Array.from({ length: days }, (_, i) => {
                const key = `${today.slice(0, 7)}-${String(i + 1).padStart(2, "0")}`;
                return <button key={key} aria-pressed={sel === key} onClick={() => setSelected(key)} className={`mx-auto size-8 rounded-xl text-xs transition ${sel === key ? "bg-primary text-on-primary font-semibold" : dueOn(key).length ? "bg-subtle font-semibold underline decoration-primary decoration-2 underline-offset-4" : "hover:bg-subtle"}`}>{i + 1}</button>;
              })}
            </div>
          </Card>
          <Agenda date={sel} />
          <Card className="!p-5"><div className="flex items-center justify-between mb-3"><div><p className="eyebrow">FILA DO DIA</p><h3 className="font-semibold mt-1">{sel === today ? "Hoje" : sel.split("-").reverse().join("/")}</h3></div><CalendarDays size={18} className="text-muted" /></div>
            {!agenda.length ? <p className="text-sm text-muted">Nenhuma revisão prevista para esta data.</p> : <ul className="space-y-2">{agenda.map((s) => <li key={s.id} className="flex items-center gap-3 rounded-xl bg-subtle p-3"><span className="grid place-items-center size-10 rounded-lg bg-fg text-bg text-sm font-semibold">{s.n}</span><span className="text-sm min-w-0"><b className="block truncate">{s.name}</b><span className="text-xs text-muted">Revisões previstas</span></span></li>)}</ul>}
          </Card>
        </aside>
      </section>
    </div>
  );
}
