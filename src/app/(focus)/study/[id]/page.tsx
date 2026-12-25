"use client";
import Link from "next/link";
import { Gauge } from "@/components/ui";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { Maximize, Moon, Star, X } from "lucide-react";
import { LoadState, must, useApp, useLoad } from "@/components/app";
import { Md } from "@/components/md";
import { button, Badge, Button, Card, cx, Textarea } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { affectsSchedule, intervalLabel, LEARN_AHEAD_MS, review } from "@/lib/fsrs";
import { duration, pct } from "@/lib/stats";
import type { CardRow, Question, Session } from "@/lib/types";

const RATINGS = [["again", "Errei"], ["hard", "Difícil"], ["good", "Bom"], ["easy", "Fácil"]] as const;

export default function Study({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { prefs, savePrefs, fail, subjects, topics } = useApp();
  const [session, setSession] = useState<Session>();
  const [index, setIndex] = useState(0);
  const [question, setQuestion] = useState<Question>();
  const [card, setCard] = useState<CardRow | null>(null);
  const [selected, setSelected] = useState<string>();
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<{ total: number; correct: number }>();
  const started = useRef(Date.now());
  // o mesmo id é reutilizado em novas tentativas: a resposta nunca é contada duas vezes
  const answerId = useRef("");

  const { error, reload } = useLoad(async () => {
    const s = must(await supabase().from("study_sessions").select("*").eq("id", id).single()) as Session;
    setSession(s); setIndex(Math.min(s.position, s.queue.length));
  }, [id]);

  const qid = session?.queue[index];
  const load = useCallback(async () => {
    if (!qid) return;
    setQuestion(undefined); setSelected(undefined); setRevealed(false);
    try {
      const db = supabase();
      const [q, c] = await Promise.all([
        db.from("questions").select("*").eq("id", qid).is("deleted_at", null).maybeSingle(),
        db.from("card_states").select("*").eq("question_id", qid).maybeSingle(),
      ]);
      const found = must({ data: q.data ?? false, error: q.error }) as Question | false;
      if (!found) return setIndex((i) => i + 1); // excluída depois de criada a sessão
      setCard(c.data as CardRow | null);
      setQuestion(found);
      started.current = Date.now();
      answerId.current = crypto.randomUUID();
    } catch (e) { fail(e); }
  }, [qid, fail]);
  // index também: a mesma questão pode se repetir em seguida (passo de aprendizagem)
  useEffect(() => { load(); }, [load, index]);

  // finalização: resumo calculado a partir das respostas gravadas
  useEffect(() => {
    if (!session || index < session.queue.length) return;
    (async () => {
      const db = supabase();
      const rows = must(await db.from("answers").select("correct").eq("session_id", id)) as { correct: boolean }[];
      must(await db.from("study_sessions").update({ status: "finished", ended_at: new Date().toISOString(), position: session.queue.length }).eq("id", id));
      setResult({ total: rows.length, correct: rows.filter((r) => r.correct).length });
    })().catch(fail);
  }, [session, index, id, fail]);

  useEffect(() => { const t = setInterval(() => document.visibilityState === "visible" && setSeconds((s) => s + 1), 1000); return () => clearInterval(t); }, []);

  const scheduled = session ? affectsSchedule(session.kind, card) : false;
  const correct = question?.type === "mcq" ? selected === question.correct_option : undefined;

  async function go(to: number) {
    if (!session) return;
    const i = Math.max(0, Math.min(to, session.queue.length));
    setIndex(i);
    const { error } = await supabase().from("study_sessions").update({ position: i }).eq("id", id);
    if (error) fail(new Error("Progresso não salvo: " + error.message));
  }

  async function record(rating: number) {
    if (!question || !session || busy) return;
    setBusy(true);
    try {
      const now = new Date();
      const r = scheduled ? review(card, rating, prefs.fsrs, now) : null;
      const elapsed = Date.now() - started.current;
      must(await supabase().rpc("record_answer", {
        p: {
          id: answerId.current, question_id: question.id, session_id: id,
          correct: question.type === "mcq" ? correct : rating > 1,
          selected: selected ?? null, rating, duration_ms: elapsed,
          expected_reps: r?.expectedReps ?? 0, card: r?.card ?? null, log: r?.log ?? null,
        }
      }));
      // passos curtos de aprendizagem voltam ao fim da fila
      let queue = session.queue;
      if (r && r.card.due.getTime() - now.getTime() < LEARN_AHEAD_MS) queue = [...queue, question.id];
      must(await supabase().from("study_sessions").update({ queue, position: index + 1, active_ms: session.active_ms + Math.min(elapsed, 600000) }).eq("id", id));
      setSession({ ...session, queue, active_ms: session.active_ms + Math.min(elapsed, 600000) });
      setIndex(index + 1);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  async function patch(fields: Partial<Question>) {
    if (!question) return;
    const { error } = await supabase().from("questions").update(fields).eq("id", question.id);
    if (error) fail(new Error(error.message)); else setQuestion({ ...question, ...fields });
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!question || (e.target as HTMLElement).closest("input,textarea,select") || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = prefs.shortcuts;
      const rating = [k.again, k.hard, k.good, k.easy].indexOf(e.key) + 1;
      if (question.type === "flashcard") {
        if (e.key === k.flip) { e.preventDefault(); setRevealed((v) => !v); }
        else if (rating && revealed) record(rating);
      } else if (!revealed) {
        const o = question.options["abcdefghij".indexOf(e.key.toLowerCase())] ?? question.options[Number(e.key) - 1];
        if (o) setSelected(o.id);
        else if (e.key === "Enter" && selected && !e.repeat) {
          const button = (e.target as HTMLElement).closest("button");
          if (!button || button.getAttribute("aria-pressed") === "true") { e.preventDefault(); setRevealed(true); }
        }
      } else if (rating && correct && rating > 1) record(rating);
      else if (!correct && (e.key === "Enter" || rating === 1)) { e.preventDefault(); record(1); }
      if (e.key === k.next) go(index + 1);
      if (e.key === k.prev) go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!session) return <LoadState error={error} retry={reload} />;
  const total = session.queue.length;

  if (index >= total) return (
    <main className="min-h-dvh grid place-items-center p-4"><Card className="w-full max-w-md text-center space-y-3">
      <h1 className="text-xl font-semibold">Sessão concluída</h1>
      {result && <Gauge className="text-primary" value={result.correct} max={result.total} label="Acertos na sessão" />}
      {result ? <p>{result.total} respostas · {pct(result.correct, result.total)}% de acerto · {duration(session.active_ms)}</p> : <p>Finalizando…</p>}
      <Link href="/today" className={button()}>Voltar ao Meu dia</Link>
    </Card></main>
  );

  return (
    <div className="min-h-dvh flex flex-col" style={{ fontSize: `${prefs.fontScale}rem` }}>
      <header className="sticky top-0 z-30 w-full border-b border-line bg-bg/90 backdrop-blur text-sm text-muted">
        <div className="mx-auto flex max-w-5xl flex-wrap sm:flex-nowrap items-center gap-x-2 px-4 sm:px-6 py-3">
          <Link href="/today" aria-label="Sair do modo foco (o progresso fica salvo)" className={button("ghost", "!px-3")}><X size={16} /></Link>
          <div className="order-last basis-full px-2 pb-2 sm:order-none sm:basis-0 sm:flex-1 sm:pb-0">
            <div className="h-1.5 rounded-full bg-subtle overflow-hidden" role="progressbar" aria-label="Progresso" aria-valuenow={index} aria-valuemax={total}>
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(100 * index) / total}%` }} /></div>
          </div>
          <span className="text-xs tabular-nums mr-auto sm:mr-0">{index + 1}/{total}</span>
          {prefs.study.showTimer && <span className="text-xs tabular-nums">{String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}</span>}
          <Button variant="ghost" className="!px-3" aria-label="Diminuir fonte" onClick={() => savePrefs({ fontScale: Math.max(0.85, prefs.fontScale - 0.1) })}>A−</Button>
          <Button variant="ghost" className="!px-3" aria-label="Aumentar fonte" onClick={() => savePrefs({ fontScale: Math.min(1.6, prefs.fontScale + 0.1) })}>A+</Button>
          <Button variant="ghost" className="!px-3" aria-label="Alternar tema" onClick={() => savePrefs({ theme: document.documentElement.classList.contains("dark") ? "light" : "dark" })}><Moon size={16} /></Button>
          <Button variant="ghost" className="!px-3" aria-label="Tela cheia" onClick={() => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()}><Maximize size={16} /></Button>
        </div>
      </header>
      <main className="w-full max-w-6xl mx-auto flex-1 grid content-center xl:grid-cols-[minmax(0,1fr)_17rem] gap-5 p-4 sm:p-6 lg:p-8">

      {!question ? <p role="status" className="text-muted">Carregando…</p> : (
        <>
          <div className="min-w-0 flex flex-col gap-5">
          <Card className={cx("space-y-6 md:!p-12 shadow-sm !rounded-3xl min-h-[360px] justify-center", question.type === "flashcard" && "flip")} key={`${question.id}-${question.type === "flashcard" && revealed}`}>
            <div className="flex justify-between items-center border-b border-line pb-4">
              <div className="flex flex-wrap items-center gap-2"><span className={cx("rounded-full px-2.5 py-1 text-xs font-medium", revealed ? "bg-success/15 text-success" : "bg-primary/10 text-primary")}>{question.type === "flashcard" ? (revealed ? "Verso · Resposta" : "Frente · Pergunta") : "Múltipla escolha"}</span>
                <Badge>{scheduled ? "Conta para o agendamento" : "Prática extra: não altera a data"}</Badge></div>
              <Button variant="ghost" aria-label="Favoritar" aria-pressed={question.favorite} onClick={() => patch({ favorite: !question.favorite })}>
                <Star size={16} className={question.favorite ? "fill-current text-warning" : ""} /></Button>
            </div>
            <Md text={question.statement} cloze={revealed ? "show" : "hide"} className="text-center text-xl font-semibold" />
            {question.type === "flashcard" && revealed && <><hr className="border-line" /><Md text={question.back} /></>}
            {question.type === "mcq" && <div className="space-y-2">{question.options.map((o, i) => (
              <button key={o.id} disabled={revealed} aria-pressed={selected === o.id} onClick={() => setSelected(o.id)}
                className={cx("w-full text-left flex gap-3 rounded-xl border p-3",
                  revealed && o.id === question.correct_option ? "border-success bg-success/10"
                    : revealed && o.id === selected ? "border-danger bg-danger/10"
                      : !revealed && o.id === selected ? "border-primary ring-1 ring-primary bg-primary/10"
                        : "border-line hover:border-primary")}>
                <b>{"ABCDEFGHIJ"[i]}</b><Md text={o.text} />
                {revealed && o.id === question.correct_option && <span className="ml-auto text-sm">✓ correta</span>}
                {revealed && o.id === selected && !correct && <span className="ml-auto text-sm">✗ sua resposta</span>}
              </button>))}</div>}
          </Card>

          {revealed && question.explanation && (
            <Card><details open={!prefs.study.collapseExplanation}><summary className="cursor-pointer font-medium">Explicação</summary><Md text={question.explanation} className="mt-2" /></details></Card>)}
          {revealed && <details><summary className="cursor-pointer text-sm text-muted">Anotações pessoais</summary>
            <Textarea aria-label="Anotações" defaultValue={question.notes} onBlur={(e) => e.target.value !== question.notes && patch({ notes: e.target.value })} /></details>}

          <div className="sticky bottom-0 bg-bg/95 backdrop-blur py-4 mt-auto space-y-3 border-t border-line">
            {question.type === "flashcard" && !revealed && <Button className="w-full" onClick={() => setRevealed(true)}>Mostrar resposta (espaço)</Button>}
            {question.type === "mcq" && !revealed && <Button className="w-full" disabled={!selected} onClick={() => setRevealed(true)}>Confirmar resposta (Enter)</Button>}
            {revealed && question.type === "mcq" && !correct && <Button className="w-full" disabled={busy} onClick={() => record(1)}>Continuar (Enter)</Button>}
            {revealed && (question.type === "flashcard" || correct) && (
              <div className="grid grid-cols-4 gap-2">{RATINGS.map(([k, label], i) => (question.type === "flashcard" || i > 0) && (
                <Button key={k} variant="outline" disabled={busy} onClick={() => record(i + 1)} className={cx("flex-col !gap-0 !py-3 !rounded-2xl !px-1", i === 0 && "!border-danger/40 !text-danger", i === 1 && "!border-warning/40 !text-warning", i === 2 && "!bg-primary !text-on-primary !border-primary [&_span]:!text-on-primary", i === 3 && "!border-success/40 !text-success")}>
                  <span>{label}</span><span className="text-xs text-muted">{scheduled ? intervalLabel(card, i + 1, prefs.fsrs) : prefs.shortcuts[k]}</span>
                </Button>))}</div>)}
            <div className="flex justify-between">
              <Button variant="ghost" disabled={index === 0} onClick={() => go(index - 1)}>← Anterior</Button>
              <Button variant="ghost" onClick={() => go(index + 1)}>Pular →</Button>
            </div>
          </div>
          </div>
          <aside className="hidden xl:flex flex-col gap-4">
            <Card className="!p-5"><p className="eyebrow uppercase tracking-[.18em]">CONTEXTO</p><p className="mt-3 text-sm font-semibold">{subjects.find(s=>s.id===question.subject_id)?.name ?? "Estudo geral"}</p><p className="mt-1 text-xs text-muted">{topics.find(t=>t.id===question.topic_id)?.name ?? "Sem assunto definido"}</p>
              <div className="mt-5 border-t border-line pt-4"><span className="text-xs text-muted">Questão atual</span><b className="block mt-1 text-3xl tabular-nums">{index+1}<span className="text-base text-muted font-normal"> / {total}</span></b><div className="mt-3 h-1.5 rounded-full bg-subtle overflow-hidden"><div className="h-full bg-fg rounded-full" style={{width:`${100*index/total}%`}}/></div></div>
            </Card>
            <Card className="!p-5"><p className="text-sm font-semibold">Atalhos de estudo</p><dl className="mt-3 space-y-3 text-xs"><div className="flex justify-between gap-2"><dt className="text-muted">Revelar resposta</dt><dd className="font-medium">Espaço</dd></div><div className="flex justify-between gap-2"><dt className="text-muted">Questão anterior</dt><dd className="font-medium">←</dd></div><div className="flex justify-between gap-2"><dt className="text-muted">Próxima questão</dt><dd className="font-medium">→</dd></div><div className="flex justify-between gap-2"><dt className="text-muted">Avaliar resposta</dt><dd className="font-medium">1–4</dd></div></dl></Card>
            <Card className="!p-5"><p className="text-xs text-muted">Dica</p><p className="mt-1 text-sm leading-relaxed">Tente recuperar a resposta antes de revelar. O esforço de lembrar fortalece a memória.</p></Card>
          </aside>
        </>
      )}
      </main>
    </div>
  );
}