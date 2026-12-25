"use client";
import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, BookOpen, CalendarDays, CirclePlay, ClipboardList, RotateCcw } from "lucide-react";
import { LoadState, must, useApp, useLoad } from "@/components/app";
import { Card, Progress } from "@/components/ui";
import { Agenda } from "./calendar/events";
import { supabase } from "@/lib/supabase/client";
import { loadDay } from "@/lib/study";
import { addDays, dayKey, duration, pct, streak, weekStart, type AnswerDay, type ReviewDay } from "@/lib/stats";

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const WEEKDAYS = ["Seg", "", "Qua", "", "Sex", "", ""];

function longestStreak(days: string[]) {
  let best = 0, run = 0, previous = "";
  for (const day of [...days].sort()) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return best;
}

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
}

export default function Dashboard() {
  const { prefs, subjects, user } = useApp();
  const { data, error, reload } = useLoad(async () => {
    const [day, stats] = await Promise.all([
      loadDay(prefs, subjects),
      supabase().rpc("stats_daily", { p_tz: prefs.timezone }),
    ]);
    return { day, ...(must(stats) as { answers: AnswerDay[]; reviews: ReviewDay[] }) };
  }, [prefs.limits, prefs.timezone, subjects]);

  if (!data) return <LoadState error={error} retry={reload} />;

  const today = dayKey(new Date(), prefs.timezone);
  const name = user.user_metadata?.full_name?.trim().split(/\\s+/)[0] || user.email?.split("@")[0] || "estudante";
  const due = data.day.cards.filter((c) => c.state > 0 && c.due && new Date(c.due) <= new Date()).length;
  const total = data.answers.reduce((n, a) => n + Number(a.total), 0);
  const correct = data.answers.reduce((n, a) => n + Number(a.correct), 0);
  const todayAnswers = data.answers.filter((a) => a.day === today);
  const todayTotal = todayAnswers.reduce((n, a) => n + Number(a.total), 0);
  const todayTime = todayAnswers.reduce((n, a) => n + Number(a.ms), 0);
  const byDay = new Map<string, number>();
  for (const a of data.answers) byDay.set(a.day, (byDay.get(a.day) ?? 0) + Number(a.total));
  const activeDays = [...byDay.keys()].sort();
  const currentStreak = streak(activeDays, today);
  const bestStreak = longestStreak(activeDays);

  const start = weekStart(addDays(today, -364));
  const heat = Array.from({ length: 53 * 7 }, (_, i) => addDays(start, i)).filter((d) => d <= today);
  const maxDay = Math.max(1, ...byDay.values());
  const monthLabels = Array.from({ length: 53 }, (_, w) => {
    const day = addDays(start, w * 7 + 6);
    return day <= today && day.slice(8) <= "07" ? MONTHS[Number(day.slice(5, 7)) - 1] : "";
  });

  const load = MONTHS.map((label, i) => {
    const rows = data.reviews.filter((r) => r.day.startsWith(`${today.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`));
    return { label, fresh: rows.reduce((n, r) => n + Number(r.new), 0), review: rows.reduce((n, r) => n + Number(r.review) + Number(r.learning), 0) };
  });
  const maxLoad = Math.max(1, ...load.flatMap((m) => [m.fresh, m.review]));
  const perSubject = subjects.map((s) => ({ ...s, count: data.day.cards.filter((c) => c.subject_id === s.id).length }))
    .filter((s) => s.count).sort((a, b) => b.count - a.count);
  const totalCards = perSubject.reduce((n, s) => n + s.count, 0);
  const dateLabel = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: prefs.timezone }).format(new Date());

  const shortcuts = [
    { href: "/today", title: "Continuar estudando", description: "Retome sua sessão de revisão.", icon: CirclePlay },
    { href: "/library", title: "Explorar questões", description: "Encontre uma pergunta ou assunto.", icon: BookOpen },
    { href: "/exams", title: "Fazer simulado", description: "Teste seu conhecimento.", icon: ClipboardList },
    { href: "/subjects", title: "Abrir matérias", description: "Acesse seus cadernos de estudo.", icon: RotateCcw },
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-7">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted capitalize">{dateLabel}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">{greeting()}, {name}.</h1>
          <p className="mt-2 text-sm text-muted">Um passo de cada vez. Seu progresso começa com a próxima revisão.</p>
        </div>
        <Link href="/today" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-fg px-4 text-sm font-medium text-bg transition hover:opacity-85">
          Começar a estudar <ArrowRight size={16} />
        </Link>
      </section>

      <section aria-label="Resumo de desempenho" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Revisões pendentes", due, "Na fila do FSRS"],
          ["Questões respondidas", total, "No histórico"],
          ["Taxa de acerto", total ? `${pct(correct, total)}%` : "—", total ? `${correct} acertos registrados` : "Ainda sem respostas"],
          ["Tempo estudado hoje", duration(todayTime), todayTotal ? `${todayTotal} respostas hoje` : "Seu dia de estudo"],
        ].map(([label, value, hint]) => (
          <Card key={String(label)} className="!p-4">
            <p className="text-xs font-medium text-muted">{label}</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
            <p className="mt-1 text-xs text-muted">{hint}</p>
          </Card>
        ))}
      </section>

      <Card className="!p-5 sm:!p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Sua constância</h2>
            <p className="mt-1 text-sm text-muted">Cada quadrado representa um dia com respostas registradas.</p>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
            <span><b className="font-semibold text-fg tabular-nums">{activeDays.length}</b> dias ativos</span>
            <span><b className="font-semibold text-fg tabular-nums">{currentStreak}</b> dias seguidos</span>
            <span><b className="font-semibold text-fg tabular-nums">{bestStreak}</b> maior sequência</span>
          </div>
        </div>
        <div className="mt-5 overflow-x-auto pb-1">
          <div className="min-w-[760px]">
            <div className="ml-9 grid grid-flow-col auto-cols-[11px] gap-[3px] text-[10px] text-muted">
              {monthLabels.map((m, i) => <span key={i} className="whitespace-nowrap">{m}</span>)}
            </div>
            <div className="mt-2 flex gap-3">
              <div className="grid w-6 shrink-0 grid-rows-7 gap-[3px] text-[10px] leading-[11px] text-muted">
                {WEEKDAYS.map((d, i) => <span key={i}>{d}</span>)}
              </div>
              <div className="grid grid-flow-col grid-rows-7 auto-cols-[11px] gap-[3px]">
                {heat.map((d) => {
                  const n = byDay.get(d) ?? 0;
                  const level = n === 0 ? 0 : n / maxDay < .25 ? 1 : n / maxDay < .5 ? 2 : n / maxDay < .75 ? 3 : 4;
                  return <span key={d} title={`${d}: ${n} respostas`} aria-label={`${d}: ${n} respostas`}
                    className="size-[11px] rounded-[3px] border border-black/[0.04]"
                    style={{ background: ["var(--subtle)", "#d4d4d8", "#a1a1aa", "#52525b", "#18181b"][level] }} />;
                })}
              </div>
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-muted">
          Menos <i className="size-[11px] rounded-[3px] bg-subtle" />
          {["#d4d4d8", "#a1a1aa", "#52525b", "#18181b"].map((c) => <i key={c} className="size-[11px] rounded-[3px]" style={{ background: c }} />)}
          Mais
        </div>
      </Card>

      <section className="grid items-start gap-5 xl:grid-cols-5">
        <div className="space-y-5 xl:col-span-3">
          <div className="flex items-center justify-between">
            <div><h2 className="text-base font-semibold">Acesso rápido</h2><p className="mt-1 text-sm text-muted">Vá direto ao que precisa fazer.</p></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {shortcuts.map(({ href, title, description, icon: Icon }) => (
              <Link key={href} href={href} className="group rounded-xl border border-line bg-card p-4 transition hover:border-neutral-400 hover:bg-subtle">
                <div className="flex items-center justify-between">
                  <span className="grid size-9 place-items-center rounded-lg bg-subtle text-fg"><Icon size={18} /></span>
                  <ArrowRight size={16} className="text-muted transition group-hover:translate-x-1" />
                </div>
                <h3 className="mt-4 text-sm font-semibold">{title}</h3>
                <p className="mt-1 text-xs text-muted">{description}</p>
              </Link>
            ))}
          </div>

          <Card>
            <div className="flex items-center justify-between gap-3">
              <div><h2 className="text-base font-semibold">Carga de estudo</h2><p className="mt-1 text-xs text-muted">Novas questões e revisões FSRS por mês neste ano.</p></div>
              <Link href="/stats" className="text-xs font-medium text-muted hover:text-fg">Estatísticas <ArrowRight className="inline" size={13} /></Link>
            </div>
            {!load.some((m) => m.fresh || m.review) ? <p className="grid h-44 place-items-center text-sm text-muted">Sem revisões registradas neste ano.</p> : (
              <div className="mt-5 flex h-44 gap-2">
                {load.map((m) => <div key={m.label} className="flex min-w-0 flex-1 flex-col">
                  <div className="flex flex-1 items-end justify-center gap-1 border-b border-line">
                    <span className="w-1/3 max-w-3 rounded-t bg-neutral-300" style={{ height: `${100 * m.fresh / maxLoad}%` }} />
                    <span className="w-1/3 max-w-3 rounded-t bg-neutral-800 dark:bg-neutral-200" style={{ height: `${100 * m.review / maxLoad}%` }} />
                  </div><span className="mt-2 text-center text-[10px] text-muted">{m.label}</span>
                </div>)}
              </div>
            )}
            <div className="mt-3 flex gap-4 text-[11px] text-muted"><span> <i className="mr-1 inline-block size-2 rounded-sm bg-neutral-300" />Novas</span><span><i className="mr-1 inline-block size-2 rounded-sm bg-neutral-800 dark:bg-neutral-200" />Revisões FSRS</span></div>
          </Card>
        </div>

        <div className="space-y-5 xl:col-span-2">
          <Agenda date={today} />
          <Card>
            <div className="flex items-center justify-between gap-3"><h2 className="text-base font-semibold">Suas matérias</h2><Link href="/subjects" className="text-xs text-muted hover:text-fg">Ver todas</Link></div>
            {!perSubject.length ? <p className="mt-3 text-sm text-muted">Suas matérias e questões aparecerão aqui.</p> : <div className="mt-4 space-y-4">
              {perSubject.slice(0, 5).map((s) => <Link href={`/library?subject=${s.id}`} key={s.id} className="block">
                <div className="mb-2 flex items-center justify-between gap-3 text-sm"><span className="flex min-w-0 items-center gap-2 truncate"><i className="size-2 rounded-full" style={{ background: s.color }} />{s.name}</span><span className="shrink-0 text-xs tabular-nums text-muted">{s.count} questões</span></div>
                <Progress percent={pct(s.count, totalCards)} label={`Distribuição de ${s.name}`} color={s.color} />
              </Link>)}
            </div>}
          </Card>
          <Card className="!p-4">
            <div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-lg bg-subtle"><CalendarDays size={17} /></span><div className="min-w-0 flex-1"><p className="text-sm font-semibold">Planeje sua rotina</p><p className="mt-0.5 text-xs text-muted">Organize sessões, provas e compromissos.</p></div><Link href="/calendar" aria-label="Abrir calendário"><ArrowRight size={17} /></Link></div>
          </Card>
        </div>
      </section>
    </div>
  );
}
