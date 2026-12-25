"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, BookOpen, CalendarDays, Check, Clock3, Flame, Play, Target } from "lucide-react";
import { LoadState, must, useApp, useLoad } from "@/components/app";
import { Card } from "@/components/ui";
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
    <div className="mx-auto max-w-[1440px] space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-2">SEU ESPAÇO DE APRENDIZAGEM · {new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</p>
          <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">{greeting}, {firstName}.</h2>
          <p className="text-sm text-muted mt-2">Um passo de cada vez. Veja o que merece sua atenção hoje.</p>
        </div>
        <Link href="/today" className="inline-flex items-center gap-2 rounded-full bg-primary text-on-primary px-5 py-3 text-sm font-medium hover:opacity-90">
          <Play size={16} /> Começar a estudar <ArrowUpRight size={16} />
        </Link>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Revisões pendentes", value: due, detail: due ? "Itens aguardando revisão" : "Tudo em dia", icon: BookOpen },
          { label: "Precisão geral", value: total ? `${pct(correct, total)}%` : "—", detail: `${total} respostas registradas`, icon: Target },
          { label: "Tempo de hoje", value: duration(ms), detail: "Tempo dedicado ao estudo", icon: Clock3 },
          { label: "Fila de hoje", value: queue, detail: `${done} concluídos hoje`, icon: Check },
        ].map((item) => <Card key={item.label} className="!p-4 md:!p-5">
          <div className="flex items-center justify-between gap-3"><span className="text-xs font-medium text-muted">{item.label}</span><item.icon size={17} className="text-muted" /></div>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{item.value}</p>
          <p className="mt-1 text-xs text-muted">{item.detail}</p>
        </Card>)}
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,.85fr)]">
        <div className="space-y-5 min-w-0">
          <Card className="!p-5 md:!p-7">
            <div className="flex flex-wrap justify-between items-start gap-4">
              <div><p className="eyebrow">PLANO DE HOJE</p><h3 className="text-xl font-semibold mt-1">Seu progresso diário</h3><p className="text-sm text-muted mt-1">Acompanhe sua fila de aprendizagem.</p></div>
              <span className="text-2xl font-semibold tabular-nums">{progress}%</span>
            </div>
            <div className="mt-6 h-2.5 rounded-full bg-subtle overflow-hidden"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} /></div>
            <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-muted"><span>{done} de {done + queue} cartões concluídos</span><span>{queue} restantes</span></div>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/today" className="rounded-full bg-primary text-on-primary px-4 py-2.5 text-sm font-medium">Abrir meu dia</Link>
              <Link href="/calendar" className="rounded-full border border-line px-4 py-2.5 text-sm font-medium hover:bg-subtle">Ver calendário</Link>
            </div>
          </Card>

          <Card className="!p-5 md:!p-6">
            <div className="flex flex-wrap justify-between gap-3 mb-5"><div><p className="eyebrow">CONSISTÊNCIA</p><h3 className="text-lg font-semibold mt-1">Carga de estudo no ano</h3></div><div className="flex gap-4 text-xs text-muted"><span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-sm bg-primary/30" />Novos</span><span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-sm bg-primary" />Revisões</span></div></div>
            {!load.some((m) => m.fresh || m.review) ? <div className="h-48 grid place-items-center text-sm text-muted">Seu histórico aparecerá aqui conforme você estudar.</div> : <div className="flex gap-2 h-48 md:h-56">{load.map((m) =>
              <div key={m.label} className="flex-1 flex flex-col min-w-0" title={`${m.label}: ${m.fresh} novos, ${m.review} revisões`}>
                <div className="flex-1 flex items-end justify-center gap-1 border-b border-line">
                  <div className="w-1/3 max-w-4 rounded-t-sm bg-primary/30" style={{ height: `${(100 * m.fresh) / max}%` }} />
                  <div className="w-1/3 max-w-4 rounded-t-sm bg-primary" style={{ height: `${(100 * m.review) / max}%` }} /></div>
                <span className="text-center text-[10px] md:text-xs text-muted mt-2">{m.label}</span></div>)}</div>}
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="!p-5">
              <p className="eyebrow mb-1">ACERVO</p><h3 className="font-semibold">Distribuição por matéria</h3>
              {!cardsTotal ? <p className="text-sm text-muted mt-4">Adicione questões para visualizar sua biblioteca.</p> : <div className="flex items-center gap-4 mt-5">
                <div aria-hidden className="grid place-items-center size-24 shrink-0 rounded-full" style={{ background: `conic-gradient(${donut})` }}><div className="size-14 rounded-full bg-card" /></div>
                <ul className="flex-1 min-w-0 space-y-2 text-xs">{perSubject.slice(0, 5).map((s) => <li key={s.id} className="flex items-center gap-2"><span className="size-2 rounded-full bg-neutral-500" /><span className="flex-1 truncate">{s.name}</span><b>{pct(s.n, cardsTotal)}%</b></li>)}</ul>
              </div>}
              <Link href="/subjects" className="inline-flex items-center gap-1 text-xs font-medium mt-5 hover:underline">Organizar matérias <ArrowUpRight size={13} /></Link>
            </Card>
            <Card className="!p-5">
              <p className="eyebrow mb-1">ACESSO RÁPIDO</p><h3 className="font-semibold">Continue de onde parou</h3>
              <div className="mt-4 space-y-2">
                {[["/library", "Explorar biblioteca", "Revise e organize suas questões"], ["/exams", "Fazer um simulado", "Teste seu conhecimento"], ["/stats", "Analisar desempenho", "Identifique sua evolução"]].map(([href, label, detail]) =>
                  <Link key={href} href={href} className="group flex items-center gap-3 rounded-xl border border-line p-3 hover:bg-subtle"><span className="flex-1 min-w-0"><b className="block text-sm font-medium">{label}</b><span className="block text-xs text-muted mt-0.5">{detail}</span></span><ArrowUpRight size={16} className="text-muted group-hover:text-fg" /></Link>)}
              </div>
            </Card>
          </div>
        </div>

        <aside className="space-y-5 min-w-0">
          <Card className="!p-5">
            <div className="flex items-center justify-between mb-4"><div><p className="eyebrow">AGENDA</p><h3 className="font-semibold mt-1">{MONTHS[month - 1]} {year}</h3></div><CalendarDays size={18} className="text-muted" /></div>
            <div className="grid grid-cols-7 gap-y-2 text-center text-xs">
              {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <span key={i} className="text-muted">{d}</span>)}
              {Array.from({ length: first }, (_, i) => <span key={`v${i}`} />)}
              {Array.from({ length: days }, (_, i) => {
                const key = `${today.slice(0, 7)}-${String(i + 1).padStart(2, "0")}`;
                return <button key={key} aria-pressed={sel === key} onClick={() => setSelected(key)} className={`mx-auto size-8 rounded-full text-xs transition ${sel === key ? "bg-primary text-on-primary font-semibold" : dueOn(key).length ? "bg-subtle font-semibold underline decoration-primary decoration-2 underline-offset-4" : "hover:bg-subtle"}`}>{i + 1}</button>;
              })}
            </div>
          </Card>
          <Agenda date={sel} />
          <Card className="!p-5">
            <div className="flex items-center justify-between mb-3"><div><p className="eyebrow">REVISÕES</p><h3 className="font-semibold mt-1">Dia {sel.slice(8)}</h3></div><Flame size={18} className="text-muted" /></div>
            {!agenda.length ? <p className="text-sm text-muted">Nenhuma revisão prevista para esta data.</p> : <ul className="space-y-2">{agenda.map((s) =>
              <li key={s.id} className="flex items-center gap-3 rounded-xl bg-subtle p-3"><span className="grid place-items-center size-10 rounded-lg bg-primary text-on-primary text-sm font-semibold">{s.n}</span><span className="text-sm min-w-0"><b className="block truncate">{s.name}</b><span className="text-xs text-muted">Revisões previstas</span></span></li>)}</ul>}
          </Card>
        </aside>
      </section>
    </div>
  );
}
