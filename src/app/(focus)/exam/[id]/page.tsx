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
      <main className="mx-auto max-w-3xl p-4 space-y-4">
        <Link href="/exams" className="underline text-sm">← Simulados</Link>
        <h1 className="text-2xl font-semibold">{exam.title}</h1>
        <Card className="text-primary"><Gauge value={hits} max={items.length} label="Aproveitamento" /></Card>
        <Card className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[["Total", items.length], ["Acertos", hits], ["Erros", items.length - hits - blank], ["Em branco", blank], ["Aproveitamento", pct(hits, items.length) + "%"], ["Tempo", clock(exam.elapsed_s)]].map(([l, v]) =>
            <div key={l}><p className="text-sm text-muted">{l}</p><p className="text-2xl font-semibold">{v}</p></div>)}
        </Card>
        <Card className="grid sm:grid-cols-2 gap-4 text-sm">
          <div><h2 className="font-medium mb-1">Por matéria</h2><ul>{group((q) => q.subject_id, subjects)}</ul></div>
          <div><h2 className="font-medium mb-1">Por assunto</h2><ul>{group((q) => q.topic_id, topics)}</ul></div>
        </Card>
        {items.map((x, n) => (
          <Card key={x.question_id} className="space-y-2">
            <p className="text-sm font-medium">{n + 1} · {x.correct ? "✓ Acertou" : x.selected ? "✗ Errou" : "— Em branco"}</p>
            <Md text={x.questions.statement} />
            {x.questions.options.map((o) => <div key={o.id} className={cx("rounded-lg border p-2 flex gap-2",
              o.id === x.questions.correct_option ? "border-green-600" : o.id === x.selected ? "border-red-600" : "border-line")}>
              <Md text={o.text} />{o.id === x.questions.correct_option && <span className="ml-auto text-sm">correta</span>}{o.id === x.selected && <span className="text-sm">• sua</span>}</div>)}
            {x.questions.explanation && <details><summary className="cursor-pointer text-sm">Explicação</summary><Md text={x.questions.explanation} /></details>}
          </Card>))}
      </main>
    );
  }

  if (!running) return (
    <main className="min-h-dvh grid place-items-center p-4"><Card className="text-center space-y-3 w-full max-w-md">
      <h1 className="text-xl font-semibold">{exam.title}</h1>
      <p className="text-sm text-muted">{items.length} questões · {items.filter((x) => x.selected).length} respondidas · {clock(elapsed)}{exam.time_limit_s ? ` de ${clock(exam.time_limit_s)}` : ""}</p>
      <Button onClick={() => { setRunning(true); save({ status: "running" }); }}>{elapsed ? "Continuar" : "Iniciar"}</Button>
      <div><Link href="/exams" className="underline text-sm">Voltar</Link></div>
    </Card></main>
  );

  const item = items[i] ?? items[0];
  const goto = (n: number) => { const v = Math.max(0, Math.min(items.length - 1, n)); setI(v); save({ current: v, elapsed_s: elapsed }); };
  async function choose(option: string | null) {
    const { error } = await supabase().from("exam_items").update({ selected: option }).eq("exam_id", id).eq("question_id", item.question_id);
    if (error) return fail(new Error("Resposta não salva: " + error.message));
    setExam((e) => e && { ...e, exam_items: e.exam_items.map((x) => (x.question_id === item.question_id ? { ...x, selected: option } : x)) });
  }
  return (
    <main className="mx-auto max-w-5xl p-4 space-y-4">
      <div className="flex justify-between items-center text-sm">
        <span>{i + 1}/{items.length}</span>
        <span className="tabular-nums">{exam.time_limit_s ? `Restam ${clock(Math.max(0, exam.time_limit_s - elapsed))}` : clock(elapsed)}</span>
        <Button variant="outline" onClick={() => { setRunning(false); save({ status: "paused", elapsed_s: elapsed, current: i }); }}>Pausar</Button>
      </div>
      <div className="split"><div className="space-y-4">
      <Card className="space-y-3 md:p-6">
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
        <button key={x.question_id} onClick={() => goto(n)} aria-current={n === i} className={cx("size-9 rounded-lg border text-sm", n === i ? "border-primary" : "border-line", x.selected && "bg-primary/15")}>{n + 1}</button>)}</nav>
      <Button className="w-full" onClick={async () => {
        const blank = items.filter((x) => !x.selected).length;
        if (await confirm(blank ? `Há ${blank} questões em branco. Finalizar?` : "Finalizar o simulado?")) finish();
      }}>Finalizar</Button>
      </Card></div>
    </main>
  );
}
