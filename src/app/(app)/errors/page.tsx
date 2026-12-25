"use client";
import Link from "next/link";
import { useState } from "react";
import { fetchAll, LoadState, useApp, useLoad } from "@/components/app";
import { button, Button, Card, Empty, PageHeader, Segmented, Select, Stats, Textarea } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { createSession } from "@/lib/study";
import type { Overview } from "@/lib/types";

/** "Melhorando": já errou, mas acertou na última resposta. Nada sai do caderno ao ser acertado. */
export default function Errors() {
  const { prefs, subjects, topics, fail } = useApp();
  const [subject, setSubject] = useState("");
  const [view, setView] = useState<"all" | "open" | "better" | "problem">("all");
  const [limit, setLimit] = useState(30);
  const [selected, setSelected] = useState("");
  const { data, error, reload } = useLoad(() => fetchAll<Overview>(() =>
    supabase().from("question_overview").select("*").gt("misses", 0).order("misses", { ascending: false }).order("id")), []);
  if (!data) return <LoadState error={error} retry={reload} />;

  const list = data.filter((q) => (!subject || q.subject_id === subject) &&
    (view === "all" || (view === "open" && !q.last_correct) || (view === "better" && q.last_correct) || (view === "problem" && q.misses >= 3)));
  const byTopic = new Map<string, { subject: string; topic: string | null; misses: number; open: number; ids: string[] }>();
  for (const q of data) {
    const k = `${q.subject_id}:${q.topic_id}`;
    const v = byTopic.get(k) ?? { subject: q.subject_id, topic: q.topic_id, misses: 0, open: 0, ids: [] };
    v.misses += q.misses; v.open += q.last_correct ? 0 : 1; v.ids.push(q.id);
    byTopic.set(k, v);
  }
  const suggestions = [...byTopic.values()].filter((v) => v.ids.length >= 2 || v.misses >= 3).sort((a, b) => b.open - a.open || b.misses - a.misses).slice(0, 4);
  const study = (ids: string[]) => createSession("errors", ids, prefs).catch(fail);

  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? "";
  const topicName = (id: string | null) => topics.find((t) => t.id === id)?.name ?? "Sem assunto";
  const q = list.find((x) => x.id === selected) ?? list[0];
  const pct = (x: Overview) => (x.attempts ? Math.round((100 * x.hits) / x.attempts) : 0);
  const day = (d: string | null) => (d ? new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: prefs.timezone }) : "–");
  const sum = (items: Overview[]) => items.reduce((n, x) => n + x.misses, 0);
  const bySubject = subjects.map((s) => [s.name, sum(data.filter((x) => x.subject_id === s.id))] as const).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const byState = [["Ainda errando", data.filter((x) => !x.last_correct).length], ["Melhorando", data.filter((x) => x.last_correct).length], ["Problemáticas", data.filter((x) => x.misses >= 3).length]] as const;
  const chart = (title: string, rows: readonly (readonly [string, number])[]) => {
    const max = Math.max(1, ...rows.map((r) => r[1]));
    return <Card><h2 className="font-medium mb-4">{title}</h2><div className="flex items-end gap-3 h-36">{rows.map(([label, n]) =>
      <div key={label} className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1 text-xs" title={`${label}: ${n}`}>
        <span className="tabular-nums">{n}</span><div className="w-full max-w-8 rounded-full bg-fg/80" style={{ height: `${(70 * n) / max}%` }} /><span className="w-full truncate text-center text-muted">{label}</span></div>)}</div></Card>;
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <PageHeader eyebrow="APRENDIZAGEM ADAPTATIVA" title="Caderno de erros" description="Priorize os assuntos que ainda exigem atenção e acompanhe sua evolução." />
      {!data.length ? <Empty title="Nenhum erro registrado.">Erros em estudos e simulados aparecem aqui automaticamente.</Empty> : <>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented label="Situação" value={view} onChange={setView} options={[["all", "Todos"], ["open", "Ainda errando"], ["better", "Melhorando"], ["problem", "3+ erros"]]} />
          <Select aria-label="Matéria" className="!w-auto !rounded-full" value={subject} onChange={(e) => setSubject(e.target.value)}><option value="">Todas as matérias</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          <Button className="sm:ml-auto" disabled={!list.length} onClick={() => study(list.map((x) => x.id))}>Revisar lista ({list.length})</Button>
        </div>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem] items-start">
          <div className="space-y-4 min-w-0">
            <Stats items={[["Questões com erro", data.length], ["Total de erros", sum(data)], ["Ainda errando", byState[0][1]], ["Matéria mais errada", bySubject[0]?.[0] ?? "–"]]} />
            <div className="grid gap-4 md:grid-cols-2">{chart("Erros por matéria", bySubject)}{chart("Situação das questões", byState)}</div>
            <section className="space-y-3">
              <div className="flex items-end justify-between gap-3"><div><p className="eyebrow">REVISÃO DIRECIONADA</p><h2 className="text-xl font-semibold mt-1">Questões para recuperar</h2></div><span className="text-xs text-muted tabular-nums">{list.length} itens</span></div>
              {!list.length ? <Empty title="Nenhuma questão nesta seleção." /> : <div className="space-y-2">{list.slice(0,limit).map((x)=> <button key={x.id} type="button" aria-pressed={x.id===q?.id} onClick={()=>setSelected(x.id)} className={`w-full rounded-2xl border p-4 text-left transition ${x.id===q?.id?"border-fg bg-subtle ring-1 ring-fg":"border-line bg-card hover:bg-subtle"}`}>
                <div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-fg text-bg text-xs font-semibold tabular-nums">{x.misses}</span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-medium leading-snug line-clamp-2">{x.statement}</span><span className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-[11px] text-muted"><span>{subjectName(x.subject_id)}</span><span>·</span><span>{topicName(x.topic_id)}</span><span>·</span><span>{day(x.last_answered)}</span></span></span>
                  <span className="hidden sm:block text-right"><b className="block text-sm tabular-nums">{pct(x)}%</b><span className="text-[10px] text-muted">precisão</span></span>
                </div>
                <div className="mt-3 flex items-center gap-2"><span className="h-1.5 flex-1 rounded-full bg-line overflow-hidden"><span className="block h-full rounded-full bg-fg" style={{width:`${pct(x)}%`}} /></span><span className="text-[10px] text-muted tabular-nums">{x.hits} acertos · {x.misses} erros</span></div>
              </button>)}</div>}
              {list.length>limit && <Button variant="outline" className="w-full" onClick={()=>setLimit(limit+30)}>Carregar mais questões</Button>}
            </section>
          </div>
          <aside className="space-y-4">
            {q && <Card key={q.id} className="space-y-4">
              <div><p className="text-sm text-muted">{subjectName(q.subject_id)}, {topicName(q.topic_id)}</p><p className="font-semibold line-clamp-5">{q.statement}</p></div>
              <p className="text-3xl font-semibold tabular-nums">{q.hits}/{q.attempts} <span className="text-lg">{pct(q)}%</span></p>
              {q.explanation && <p className="text-sm text-muted line-clamp-6">{q.explanation}</p>}
              <Textarea label="Anotações" defaultValue={q.notes} onBlur={async (e) => {
                if (e.target.value === q.notes) return;
                const r = await supabase().from("questions").update({ notes: e.target.value }).eq("id", q.id);
                if (r.error) fail(new Error(r.error.message)); else reload();
              }} />
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => study([q.id])}>Revisar esta</Button>
                <Link href={`/editor/${q.id}`} className={button("outline")}>Editar questão</Link>
              </div>
            </Card>}
            {suggestions.length > 0 && <Card className="space-y-3"><h2 className="font-medium">Revisões sugeridas</h2>{suggestions.map((s) =>
              <div key={`${s.subject}${s.topic}`} className="flex justify-between gap-2 text-sm items-center">
                <span>{subjectName(s.subject)}, {topicName(s.topic)}<span className="block text-muted">{s.misses} erros, {s.open} em aberto</span></span>
                <Button variant="outline" onClick={() => study(s.ids)}>Revisar</Button></div>)}</Card>}
          </aside>
        </div>
      </>}
    </div>
  );
}
