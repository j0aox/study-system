"use client";
import { Gauge } from "@/components/ui";
import { useState } from "react";
import { LoadState, must, useApp, useLoad } from "@/components/app";
import { Bar, Button, Card, Input, Progress, Select, Title } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { achievements, dayKey, goalProgress, streak, suggestDaily, type AnswerDay } from "@/lib/stats";
import type { Goal } from "@/lib/types";

const KINDS: Record<Goal["kind"], string> = { daily_questions: "Questões por dia", weekly_questions: "Questões por semana", daily_minutes: "Minutos por dia", weekly_minutes: "Minutos por semana" };

export default function Goals() {
  const { prefs, subjects, fail } = useApp();
  const [kind, setKind] = useState<Goal["kind"]>("daily_questions");
  const [subject, setSubject] = useState("");
  const [target, setTarget] = useState(20);
  const { data, error, reload } = useLoad(async () => {
    const db = supabase();
    const goals = must(await db.from("goals").select("*")) as Goal[];
    const answers = (must(await db.rpc("stats_daily", { p_tz: prefs.timezone })) as { answers: AnswerDay[] }).answers;
    const today = dayKey(new Date(), prefs.timezone);
    const total = answers.reduce((n, a) => n + a.total, 0);
    const days = streak(answers.map((a) => a.day), today);
    const list = achievements(total, answers.reduce((n, a) => n + a.correct, 0), days);
    const unlocked = list.filter((a) => a.ok).map((a) => ({ key: a.key }));
    if (unlocked.length) must(await db.from("achievements").upsert(unlocked, { onConflict: "user_id,key", ignoreDuplicates: true }));
    const saved = must(await db.from("achievements").select("key,unlocked_at")) as { key: string; unlocked_at: string }[];
    return { goals, answers, today, days, list, saved };
  }, []);
  if (!data) return <LoadState error={error} retry={reload} />;
  const suggestion = suggestDaily(data.answers);
  async function run(p: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await p;
    if (error) fail(new Error(error.message)); else { reload(); window.dispatchEvent(new Event("goals-changed")); }
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <section><p className="eyebrow mb-2">RITMO E CONSISTÊNCIA</p><h2 className="text-3xl font-semibold tracking-tight">Metas</h2><p className="text-sm text-muted mt-2">Defina um ritmo sustentável e acompanhe seu progresso.</p></section>
      <div className="grid md:grid-cols-3 gap-4 mb-4">{data.goals.map((g) => {
        const value = goalProgress(g, data.answers, data.today);
        const p = Math.min(100, Math.round((100 * value) / g.target));
        return <Card key={g.id} className="space-y-3">
          <div className="flex justify-between gap-2"><h2 className="text-sm font-semibold">{KINDS[g.kind]}{g.subject_id ? `, ${subjects.find((x) => x.id === g.subject_id)?.name}` : ""}</h2><span className="text-xs font-bold text-primary">{p}%</span></div>
          <p className="text-2xl font-bold tabular-nums">{value} <span className="text-sm font-normal text-muted">/ {g.target}</span></p>
          <Progress label={KINDS[g.kind]} percent={p} />
        </Card>;
      })}</div>
<div className="space-y-4 mb-6">
      <Card className="flex items-center justify-between gap-3 !border-primary/40"><p className="text-sm font-semibold">Sequência atual</p><p className="text-3xl font-bold tabular-nums">{data.days} {data.days === 1 ? "dia" : "dias"}</p></Card>
      <Card className="space-y-4">
        {!data.goals.length && <p className="text-sm text-muted">Nenhuma meta criada.</p>}
        {data.goals.map((g) => <div key={g.id} className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-48"><Bar label={KINDS[g.kind] + (g.subject_id ? ` · ${subjects.find((s) => s.id === g.subject_id)?.name}` : "")} value={goalProgress(g, data.answers, data.today)} max={g.target} /></div>
          <Input aria-label="Alvo" type="number" min={1} defaultValue={g.target} className="!w-24" onBlur={(e) => Number(e.target.value) > 0 && Number(e.target.value) !== g.target && run(supabase().from("goals").update({ target: Math.round(Number(e.target.value)) }).eq("id", g.id))} />
          <Button variant="ghost" onClick={() => run(supabase().from("goals").delete().eq("id", g.id))}>Remover</Button>
        </div>)}
        <form className="grid sm:grid-cols-4 gap-3 items-end" onSubmit={(e) => { e.preventDefault(); run(supabase().from("goals").insert({ kind, target: Math.round(target), subject_id: subject || null })); }}>
          <Select label="Tipo" value={kind} onChange={(e) => setKind(e.target.value as Goal["kind"])}>{Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
          <Select label="Matéria" value={subject} onChange={(e) => setSubject(e.target.value)}><option value="">Todas</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          <Input label="Alvo" type="number" min={1} required value={target} onChange={(e) => setTarget(Number(e.target.value))} />
          <Button>Adicionar meta</Button>
        </form>
        {suggestion ? <p className="text-sm">Sugestão pelo seu histórico: {suggestion} questões por dia. <button className="underline text-primary" onClick={() => { setKind("daily_questions"); setTarget(suggestion); }}>Usar</button></p>
          : <p className="text-xs text-muted">Sugestões aparecem após 3 dias de estudo.</p>}
      </Card>
</div>
      <h2 className="font-medium mb-2">Conquistas</h2>
      <div className="grid sm:grid-cols-3 gap-3">{data.list.map((a) => {
        const got = data.saved.find((s) => s.key === a.key);
        return <Card key={a.key} className={got ? "" : "!border-line !bg-transparent"}><p className="font-medium">{a.title}</p><p className="text-sm text-muted">{a.desc}</p>
          <p className="text-xs">{got ? `Desbloqueada em ${new Date(got.unlocked_at).toLocaleDateString("pt-BR")}` : "Ainda não"}</p></Card>;
      })}</div>
    </div>
  );
}
