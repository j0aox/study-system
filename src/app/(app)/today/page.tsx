"use client";
import Link from "next/link";
import { useState } from "react";
import { fetchAll, LoadState, must, useApp, useLoad } from "@/components/app";
import { Bar, Button, Card, Check, Empty, Input, Select, Stats, Title } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { createSession, loadDay } from "@/lib/study";
import { shuffle } from "@/lib/session";
import { dayKey, goalProgress, type AnswerDay } from "@/lib/stats";
import type { Goal, Session, SessionKind } from "@/lib/types";

const GOAL: Record<Goal["kind"], string> = { daily_questions: "Questões hoje", weekly_questions: "Questões na semana", daily_minutes: "Minutos hoje", weekly_minutes: "Minutos na semana" };

export default function Today() {
  const { prefs, subjects, topics, savePrefs, fail } = useApp();
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(20);
  const [only, setOnly] = useState({ new: false, errors: false, favorite: false, difficult: false });
  const [busy, setBusy] = useState(false);

  const { data, error, reload } = useLoad(async () => {
    const db = supabase();
    const [day, goals, stats, errs, open] = await Promise.all([
      loadDay(prefs, subjects),
      db.from("goals").select("*"),
      db.rpc("stats_daily", { p_tz: prefs.timezone }),
      db.from("question_overview").select("id", { count: "exact", head: true }).gt("misses", 0),
      db.from("study_sessions").select("*").eq("status", "active").order("started_at", { ascending: false }).limit(3),
    ]);
    return { day, goals: must(goals) as Goal[], answers: (must(stats) as { answers: AnswerDay[] }).answers, errors: errs.count ?? 0, open: must(open) as Session[] };
  }, [prefs.limits, subjects]);
  if (!data) return <LoadState error={error} retry={reload} />;
  const { day } = data;
  const today = dayKey(new Date(), prefs.timezone);
  const now = Date.now();
  const due = day.cards.filter((c) => c.state > 0 && c.due && new Date(c.due).getTime() <= now).length;
  const fresh = day.cards.filter((c) => c.state === 0).length;

  async function start(kind: SessionKind) {
    setBusy(true);
    try {
      const db = supabase();
      if (kind === "review") return await createSession(kind, day.queue, prefs);
      const rows = await fetchAll<{ id: string }>(() => {
        let q = db.from("question_overview").select("id");
        if (kind === "errors") q = q.gt("misses", 0).order("last_correct").order("misses", { ascending: false });
        if (kind === "subject" || kind === "topic" || kind === "custom") { if (subject) q = q.eq("subject_id", subject); if (topic) q = q.eq("topic_id", topic); }
        if (kind === "custom") {
          if (only.new) q = q.eq("attempts", 0);
          if (only.errors) q = q.gt("misses", 0);
          if (only.favorite) q = q.eq("favorite", true);
          if (only.difficult) q = q.eq("difficulty", 3);
        }
        return q.order("id");
      });
      let ids = rows.map((r) => r.id);
      if (kind !== "errors") ids = shuffle(ids);
      if (kind === "custom") ids = ids.slice(0, count);
      await createSession(kind, ids, prefs);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  if (!day.cards.length) return <><Title>Meu dia</Title><Empty title="Você ainda não tem questões.">
    <Link href="/editor/new"><Button>Criar questão</Button></Link><Link href="/import"><Button variant="outline">Importar arquivo</Button></Link></Empty></>;

  const limit = (k: "session" | "newPerDay" | "reviewsPerDay", label: string) =>
    <Input label={label} type="number" min={k === "session" ? 1 : 0} defaultValue={prefs.limits[k]}
      onBlur={(e) => savePrefs({ limits: { ...prefs.limits, [k]: Math.max(k === "session" ? 1 : 0, Number(e.target.value) || 0) } })} />;

  return (
    <>
      <Title>Meu dia</Title>
      <Stats className="grid-cols-2 sm:grid-cols-3 mb-4" items={[["Revisões vencidas", due], ["Questões novas", fresh], ["No caderno de erros", data.errors]]} />
<div className="split"><div className="space-y-4">
      <Card className="space-y-3 md:p-6 border-l-4 border-l-primary bg-gradient-to-br from-primary/10 to-transparent"><h2 className="text-lg font-semibold">Fila de hoje</h2>
        <p className="text-sm text-muted">Hoje: {day.newDone} novas e {day.reviewsDone} revisões feitas.</p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy || !day.queue.length} onClick={() => start("review")}>Revisão automática ({day.queue.length})</Button>
          <Button variant="outline" disabled={busy} onClick={() => start("free")}>Estudo livre / sessão extra</Button>
          <Button variant="outline" disabled={busy || !data.errors} onClick={() => start("errors")}>Revisar erros</Button>
        </div>
        {!day.queue.length && <p className="text-sm">Nada pendente dentro dos seus limites. Você pode fazer um estudo livre.</p>}
        <p className="text-xs text-muted">Sessões extras (livre, erros, personalizada) só alteram o agendamento de cartões já vencidos. Praticar antes da hora não muda datas.</p>
        {data.open.length > 0 && <div className="flex flex-wrap gap-2 text-sm">{data.open.map((s) =>
          <Link key={s.id} className="text-primary underline" href={`/study/${s.id}`}>Continuar sessão ({s.position}/{s.queue.length})</Link>)}</div>}
      </Card>

              <Card className="space-y-3">
          <h2 className="font-medium">Por matéria, assunto ou personalizada</h2>
          <Select label="Matéria" value={subject} onChange={(e) => { setSubject(e.target.value); setTopic(""); }}>
            <option value="">Todas</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          <Select label="Assunto" value={topic} onChange={(e) => setTopic(e.target.value)} disabled={!subject}>
            <option value="">Todos</option>{topics.filter((t) => t.subject_id === subject).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>
          <Button variant="outline" disabled={busy || !subject} onClick={() => start(topic ? "topic" : "subject")}>Estudar {topic ? "assunto" : "matéria"}</Button>
          <hr className="border-line" />
          <Input label="Quantidade (personalizada)" type="number" min={1} value={count} onChange={(e) => setCount(Math.max(1, Number(e.target.value)))} />
          <div className="grid grid-cols-2">{([["new", "Inéditas"], ["errors", "Já erradas"], ["favorite", "Favoritas"], ["difficult", "Difíceis"]] as const).map(([k, l]) =>
            <Check key={k} label={l} checked={only[k]} onChange={(e) => setOnly({ ...only, [k]: e.target.checked })} />)}</div>
          <Button variant="outline" disabled={busy} onClick={() => start("custom")}>Iniciar personalizada</Button>
        </Card>
</div><aside className="rail">
        <div className="space-y-4">
          <Card className="space-y-3"><h2 className="font-medium">Metas</h2>
            {data.goals.length === 0 && <p className="text-sm text-muted">Nenhuma meta. <Link href="/goals" className="underline">Criar meta</Link></p>}
            {data.goals.map((g) => <Bar key={g.id} max={g.target} value={goalProgress(g, data.answers, today)}
              label={GOAL[g.kind] + (g.subject_id ? ` · ${subjects.find((s) => s.id === g.subject_id)?.name}` : "")} />)}
          </Card>
          <Card className="space-y-3"><h2 className="font-medium">Limites</h2>
            {limit("session", "Máximo por sessão")}{limit("newPerDay", "Novas por dia")}{limit("reviewsPerDay", "Revisões por dia")}
            <p className="text-xs text-muted">Limite e prioridade por matéria ficam em <Link href="/subjects" className="underline">Matérias</Link>.</p>
          </Card>
        </div>
      </aside></div>
    </>
  );
}
