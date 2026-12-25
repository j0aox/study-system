"use client";
import Link from "next/link";
import { Gauge } from "@/components/ui";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { LoadState, must, useApp, useLoad } from "@/components/app";
import { Md } from "@/components/md";
import { Button, Card, cx } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { pct } from "@/lib/stats";
import type { Question } from "@/lib/types";

type Item = { question_id: string; position: number; selected: string | null; correct: boolean | null; questions: Question };
type Exam = { id: string; title: string; status: "running" | "paused" | "finished"; elapsed_s: number; time_limit_s: number | null; current: number; exam_items: Item[] };
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export default function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { subjects, topics, fail, confirm } = useApp();
  const [marked, setMarked] = useState<string[]>([]);
  const [exam, setExam] = useState<Exam>();
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [i, setI] = useState(0);
  const finishing = useRef(false);
  const elapsedRef = useRef(0);
  elapsedRef.current = elapsed;

  const { error, reload } = useLoad(async () => {
    const e = must(await supabase().from("exams").select("*,exam_items(question_id,position,selected,correct,questions(*))").eq("id", id).single()) as Exam;
    e.exam_items.sort((a, b) => a.position - b.position);
    setExam(e); setElapsed(e.elapsed_s); setI(e.current);
  }, [id]);

  const save = useCallback(async (fields: Record<string, unknown>) => {
    const { error } = await supabase().from("exams").update(fields).eq("id", id).neq("status", "finished");
    if (error) fail(new Error("Progresso não salvo: " + error.message));
  }, [id, fail]);

  const finish = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    const r = await supabase().rpc("finish_exam", { p_exam: id, p_elapsed: elapsedRef.current });
    if (r.error) fail(new Error(r.error.message)); else { setRunning(false); reload(); }
    finishing.current = false;
  }, [id, fail, reload]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  useEffect(() => {
    if (!running || !exam) return;
    if (exam.time_limit_s && elapsed >= exam.time_limit_s) finish();
    else if (elapsed % 10 === 0) save({ elapsed_s: elapsed });
  }, [elapsed, running, exam, finish, save]);

  if (!exam) return <LoadState error={error} retry={reload} />;
  const items = exam.exam_items;

  if (exam.status === "finished") {
    const hits = items.filter((x) => x.correct).length;
    const blank = items.filter((x) => !x.selected).length;
    const group = (key: (q: Question) => string | null, names: { id: string; name: string }[]) => {
      const m = new Map<string, [number, number]>();
      for (const x of items) {
        const n = names.find((s) => s.id === key(x.questions))?.name ?? "Sem assunto";
        const v = m.get(n) ?? [0, 0];
        m.set(n, [v[0] + (x.correct ? 1 : 0), v[1] + 1]);
      }
      return [...m].map(([n, [a, b]]) => <li key={n} className="flex justify-between"><span>{n}</span><span>{a}/{b} ({pct(a, b)}%)</span></li>);
    };
    return (
      <main className="mx-auto max-w-5xl p-4 md:p-8 space-y-5">
        <Link href="/exams" className="inline-flex text-sm text-muted underline underline-offset-4">← Voltar aos simulados</Link>
        <section className="relative overflow-hidden rounded-[1.75rem] bg-fg text-bg p-6 md:p-9 grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
          <div className="absolute -right-20 -top-24 size-64 rounded-full border border-bg/10"/>
          <div className="relative"><p className="text-xs uppercase tracking-[.2em] opacity-60">AVALIAÇÃO CONCLUÍDA</p><h1 className="mt-3 text-3xl md:text-4xl font-semibold tracking-tight">{exam.title}</h1><p className="mt-2 text-sm opacity-65">Confira seu resultado e identifique os assuntos que merecem uma nova rodada de estudo.</p></div>
          <div className="relative min-w-40 text-center"><b className="block text-5xl md:text-6xl font-semibold tabular-nums">{pct(hits,items.length)}%</b><span className="text-xs opacity-65">aproveitamento</span><div className="mt-2 text-sm opacity-80">{hits} de {items.length} acertos</div></div>
        </section>
        <section className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2">
          {[["Questões",items.length],["Acertos",hits],["Erros",items.length-hits-blank],["Em branco",blank],["Aproveitamento",pct(hits,items.length)+"%"],["Tempo",clock(exam.elapsed_s)]].map(([l,v])=><Card key={l} className="!p-4"><p className="text-[10px] uppercase tracking-wider text-muted">{l}</p><p className="mt-2 text-xl md:text-2xl font-semibold tabular-nums">{v}</p></Card>)}
        </section>
        <section className="grid gap-4 md:grid-cols-2">
          <Card className="!p-5"><p className="eyebrow">DESEMPENHO</p><h2 className="mt-1 font-semibold">Por matéria</h2><ul className="mt-4 space-y-2 text-sm">{group((q) => q.subject_id, subjects)}</ul></Card>
          <Card className="!p-5"><p className="eyebrow">PONTOS DE ATENÇÃO</p><h2 className="mt-1 font-semibold">Por assunto</h2><ul className="mt-4 space-y-2 text-sm">{group((q) => q.topic_id, topics)}</ul></Card>
        </section>
        <div className="flex items-center justify-between gap-3"><div><p className="eyebrow">REVISÃO DETALHADA</p><h2 className="text-xl font-semibold mt-1">Questão por questão</h2></div><span className="text-xs text-muted">{items.length} itens</span></div>
        {items.map((x, n) => (
          <Card key={x.question_id} className="space-y-2">
            <p className="text-sm font-medium">{n + 1} · {x.correct ? "✓ Acertou" : x.selected ? "✗ Errou" : "— Em branco"}</p>
            <Md text={x.questions.statement} />
            {x.questions.options.map((o) => <div key={o.id} className={cx("rounded-lg border p-2 flex gap-2",
              o.id === x.questions.correct_option ? "border-success" : o.id === x.selected ? "border-danger" : "border-line")}>
              <Md text={o.text} />{o.id === x.questions.correct_option && <span className="ml-auto text-sm">correta</span>}{o.id === x.selected && <span className="text-sm">• sua</span>}</div>)}
            {x.questions.explanation && <details><summary className="cursor-pointer text-sm">Explicação</summary><Md text={x.questions.explanation} /></details>}
          </Card>))}
      </main>
    );
  }

  if (!running) return (
    <main className="min-h-dvh bg-subtle p-4 md:p-8 grid place-items-center">
      <section className="w-full max-w-3xl overflow-hidden rounded-[2rem] border border-line bg-card">
        <div className="bg-fg text-bg p-7 md:p-10"><p className="text-xs uppercase tracking-[.2em] opacity-60">SALA DE AVALIAÇÃO</p><h1 className="mt-4 text-3xl md:text-4xl font-semibold tracking-tight">{exam.title}</h1><p className="mt-2 text-sm opacity-65">Prepare-se para começar. Suas respostas serão salvas durante a prova.</p></div>
        <div className="p-6 md:p-10"><div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl bg-subtle p-4"><span className="text-[10px] uppercase tracking-wider text-muted">Questões</span><b className="block mt-2 text-2xl tabular-nums">{items.length}</b></div>
          <div className="rounded-2xl bg-subtle p-4"><span className="text-[10px] uppercase tracking-wider text-muted">Respondidas</span><b className="block mt-2 text-2xl tabular-nums">{items.filter((x)=>x.selected).length}</b></div>
          <div className="rounded-2xl bg-subtle p-4"><span className="text-[10px] uppercase tracking-wider text-muted">Duração</span><b className="block mt-2 text-2xl tabular-nums">{exam.time_limit_s?clock(exam.time_limit_s):"Livre"}</b></div>
        </div>
        <div className="mt-7 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3"><Link href="/exams" className="text-sm text-muted underline underline-offset-4">Voltar aos simulados</Link>
          <Button className="!rounded-xl !px-7 !py-3" onClick={() => { setRunning(true); save({ status: "running" }); }}>{elapsed ? "Continuar avaliação" : "Iniciar avaliação"} →</Button></div>
        </div>
      </section>
    </main>
  );

  const item = items[i] ?? items[0];
  const goto = (n: number) => { const v = Math.max(0, Math.min(items.length - 1, n)); setI(v); save({ current: v, elapsed_s: elapsed }); };
  async function choose(option: string | null) {
    const { error } = await supabase().from("exam_items").update({ selected: option }).eq("exam_id", id).eq("question_id", item.question_id);
    if (error) return fail(new Error("Resposta não salva: " + error.message));
    setExam((e) => e && { ...e, exam_items: e.exam_items.map((x) => (x.question_id === item.question_id ? { ...x, selected: option } : x)) });
  }
  const finishNow = async () => {
    const blank = items.filter((x) => !x.selected).length;
    if (await confirm(blank ? `Há ${blank} questões em branco. Finalizar?` : "Finalizar o simulado?")) finish();
  };
  const flagged = marked.includes(item.question_id);
  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-line bg-card px-4 sm:px-6 py-2">
        <Button variant="ghost" aria-label="Pausar e sair" onClick={() => { setRunning(false); save({ status: "paused", elapsed_s: elapsed, current: i }); }}>←</Button>
        <p className="mr-auto text-xs"><b className="block">Simulado</b><span className="text-muted">Questão {i + 1} de {items.length}</span></p>
        <span className="rounded-lg bg-subtle px-3 py-1.5 text-xs font-semibold tabular-nums">{exam.time_limit_s ? `Restam ${clock(Math.max(0, exam.time_limit_s - elapsed))}` : clock(elapsed)}</span>
        <Button onClick={finishNow}>Entregar Prova</Button>
      </header>
      <main className="w-full max-w-5xl mx-auto p-4 sm:p-6">
      <div className="split"><div className="space-y-4">
      <Card className="space-y-3 md:p-6">
        <div className="flex justify-end"><Button variant="outline" aria-pressed={flagged} className={flagged ? "!border-warning !text-warning" : ""} onClick={() => setMarked(flagged ? marked.filter((x) => x !== item.question_id) : [...marked, item.question_id])}>⚑ {flagged ? "Marcada" : "Marcar"}</Button></div>
        <Md text={item.questions.statement} />
        {item.questions.options.map((o, n) => (
          <button key={o.id} aria-pressed={item.selected === o.id} onClick={() => choose(item.selected === o.id ? null : o.id)}
            className={cx("w-full text-left flex gap-3 rounded-xl border p-3", item.selected === o.id ? "border-primary bg-primary/10" : "border-line")}>
            <b>{"ABCDEFGHIJ"[n]}</b><Md text={o.text} /></button>))}
      </Card>
      <div className="flex justify-between"><Button variant="outline" disabled={i === 0} onClick={() => goto(i - 1)}>Anterior</Button>
        <Button variant="outline" disabled={i === items.length - 1} onClick={() => goto(i + 1)}>Próxima</Button></div>
      </div><Card className="rail space-y-4">
      <nav aria-label="Questões" className="grid grid-cols-6 gap-1">{items.map((x, n) =>
        <button key={x.question_id} onClick={() => goto(n)} aria-current={n === i} className={cx("size-9 rounded-lg border text-sm", n === i ? "border-primary" : "border-line", x.selected && "bg-primary text-on-primary", marked.includes(x.question_id) && "!border-warning bg-warning/20")}>{n + 1}</button>)}</nav>
      <ul className="space-y-1.5 border-t border-line pt-3 text-xs text-muted">{[["bg-primary", "Respondida"], ["bg-warning/30 border border-warning", "Marcada"], ["bg-subtle border border-line", "Pendente"]].map(([c, l]) =>
        <li key={l} className="flex items-center gap-2"><span className={`size-3 rounded ${c}`} />{l}</li>)}</ul>
      </Card></div>
      </main>
    </div>
  );
}
