"use client";
import Link from "next/link";
import { useState } from "react";
import { BookOpen, ChevronDown, ChevronUp, Clock3, Info, Play, SlidersHorizontal, Target } from "lucide-react";
import { fetchAll, LoadState, must, useApp, useLoad } from "@/components/app";
import { button, Button, Card, cx, Empty, Input, Progress, Segmented, Select } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { createSession, loadDay } from "@/lib/study";
import { shuffle } from "@/lib/session";
import type { Overview, Session } from "@/lib/types";

const TABS = ["Por Matéria", "Por Assuntos", "Personalização Avançada"] as const;
const STATUS = ["Novos", "Atrasados", "Em revisão", "Errados recentemente"];
const flip = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
const chip = (on: boolean) => cx("flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium", on ? "border-primary bg-primary/15 text-fg" : "border-line text-muted hover:bg-subtle");

export default function Today() {
  const { prefs, subjects, topics, savePrefs, fail } = useApp();
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Por Matéria");
  const [picked, setPicked] = useState<string[]>([]);
  const [pickedTopics, setTopics] = useState<string[]>([]);
  const [status, setStatus] = useState<string[]>([]);
  const [max, setMax] = useState(20);
  const [order, setOrder] = useState("due");
  const [difficulty, setDifficulty] = useState("");
  const [type, setType] = useState("");

  const { data, error, reload } = useLoad(async () => {
    const db = supabase();
    const [day, all, sessions] = await Promise.all([
      loadDay(prefs, subjects),
      fetchAll<Overview>(() => db.from("question_overview").select("*").order("created_at").order("id")),
      db.from("study_sessions").select("*").eq("status", "active").order("started_at", { ascending: false }).limit(3),
    ]);
    return { day, all, sessions: must(sessions) as Session[] };
  }, [prefs.limits, subjects]);
  if (!data) return <LoadState error={error} retry={reload} />;
  if (!data.all.length) return <Empty title="Você ainda não tem questões."><Link href="/editor/new" className={button()}>Criar questão</Link><Link href="/import" className={button("outline")}>Importar arquivo</Link></Empty>;

  const now = Date.now();
  const isDue = (q: Overview) => q.fsrs_state > 0 && !!q.due && new Date(q.due).getTime() <= now;
  const match: Record<string, (q: Overview) => boolean> = { "Novos": (q) => q.attempts === 0, "Atrasados": isDue, "Em revisão": (q) => q.fsrs_state === 2, "Errados recentemente": (q) => q.last_correct === false };
  let selection = data.all.filter((q) => (!picked.length || picked.includes(q.subject_id)) && (!pickedTopics.length || pickedTopics.includes(q.topic_id ?? "")) &&
    (!status.length || status.some((s) => match[s](q))) && (!difficulty || q.difficulty === Number(difficulty)) && (!type || q.type === type));
  if (order === "due") selection = [...selection].sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9"));
  if (order === "misses") selection = [...selection].sort((a, b) => b.misses - a.misses);
  const count = Math.min(selection.length, max);
  const start = () => {
    const ids = (order === "random" ? shuffle(selection) : selection).slice(0, max).map((q) => q.id);
    createSession("custom", ids, prefs).catch(fail);
  };
  const done = data.day.newDone + data.day.reviewsDone;
  const total = done + data.day.queue.length;
  const percent = total ? Math.round((100 * done) / total) : 0;
  const limit = (k: "session" | "newPerDay" | "reviewsPerDay", label: string) =>
    <Input label={label} type="number" min={k === "session" ? 1 : 0} defaultValue={prefs.limits[k]} onBlur={(e) => savePrefs({ limits: { ...prefs.limits, [k]: Math.max(k === "session" ? 1 : 0, Number(e.target.value) || 0) } })} />;

  return (
    <div className="space-y-5">
      <Card className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex-1">
          <div className="flex justify-between mb-2"><span className="text-sm font-semibold">Progresso Diário FSRS</span><span className="text-xs font-semibold text-primary tabular-nums">{done} / {total} cartões ({percent}%)</span></div>
          <Progress label="Progresso diário" percent={percent} />
          {data.sessions.map((s) => <Link key={s.id} href={`/study/${s.id}`} className="inline-block mt-2 mr-3 text-xs text-primary underline">Continuar sessão ({s.position}/{s.queue.length})</Link>)}
        </div>
        <Button disabled={!data.day.queue.length} onClick={() => createSession("review", data.day.queue, prefs).catch(fail)}><Play size={16} />Iniciar sessão ({data.day.queue.length})</Button>
      </Card>

      <Card className="!p-0 overflow-hidden">
        <button aria-expanded={open} onClick={() => setOpen(!open)} className="w-full flex items-center gap-2.5 px-5 py-4 text-left">
          <span className="grid place-items-center size-9 rounded-xl bg-subtle text-fg"><SlidersHorizontal size={17} /></span>
          <span className="flex-1"><b className="block text-base font-semibold">Montar uma sessão personalizada</b><span className="text-xs text-muted">Defina o conteúdo, o ritmo e a prioridade da sua prática.</span></span>
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        {open && <>
          <div className="px-5 pt-1 border-t border-line"><Segmented label="Filtro" className="mt-3 !bg-subtle" value={tab} onChange={setTab} options={TABS.map((t) => [t, t] as const)} /></div>
          <div className="p-5">
            {tab === "Por Matéria" && <div className="flex flex-wrap gap-2">{subjects.map((s) =>
              <button key={s.id} aria-pressed={picked.includes(s.id)} className={chip(picked.includes(s.id))} onClick={() => { setPicked(flip(picked, s.id)); setTopics([]); }}>
                <span className="size-2 rounded-full bg-neutral-500" />{s.name}<span className="rounded-full border border-line bg-card px-1.5 tabular-nums">{data.all.filter((q) => q.subject_id === s.id && isDue(q)).length}</span></button>)}</div>}
            {tab === "Por Assuntos" && <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">{topics.filter((t) => !picked.length || picked.includes(t.subject_id)).map((t) =>
              <button key={t.id} aria-pressed={pickedTopics.includes(t.id)} className={cx(chip(pickedTopics.includes(t.id)), "justify-between text-left")} onClick={() => setTopics(flip(pickedTopics, t.id))}>
                <span className="min-w-0"><b className="block truncate text-fg">{t.name}</b><span className="block truncate">{subjects.find((s) => s.id === t.subject_id)?.name}</span></span><span className="tabular-nums">{data.all.filter((q) => q.topic_id === t.id).length}</span></button>)}</div>}
            {tab === "Personalização Avançada" && <div className="space-y-4">
              <div className="flex flex-wrap gap-2">{STATUS.map((s) => <button key={s} aria-pressed={status.includes(s)} className={chip(status.includes(s))} onClick={() => setStatus(flip(status, s))}>{s}</button>)}</div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Select label="Limite da sessão" value={max} onChange={(e) => setMax(Number(e.target.value))}>{[10, 20, 30, 50, 100].map((n) => <option key={n} value={n}>{n} cards</option>)}<option value={100000}>Sem limite</option></Select>
                <Select label="Ordem" value={order} onChange={(e) => setOrder(e.target.value)}><option value="due">Urgência FSRS</option><option value="random">Aleatório</option><option value="misses">Mais errados</option><option value="created">Ordem de cadastro</option></Select>
                <Select label="Dificuldade" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}><option value="">Todas</option><option value="1">Fácil</option><option value="2">Média</option><option value="3">Difícil</option></Select>
                <Select label="Tipo de item" value={type} onChange={(e) => setType(e.target.value)}><option value="">Todos</option><option value="flashcard">Flashcards</option><option value="mcq">Múltipla Escolha</option></Select>
              </div>
              <div className="grid sm:grid-cols-3 gap-4 border-t border-line pt-4">{limit("session", "Máximo por revisão")}{limit("newPerDay", "Novas por dia")}{limit("reviewsPerDay", "Revisões por dia")}</div>
            </div>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-subtle px-5 py-3.5">
            <p className="flex items-center gap-2 text-xs text-muted"><Info size={14} className="text-primary shrink-0" /><span><b className="text-fg">{count} cards selecionados</b>, tempo estimado <b className="text-fg">{Math.ceil(count * 0.7)} min</b></span></p>
            <Button disabled={!count} onClick={start}><Play size={14} />Iniciar sessão personalizada</Button>
          </div>
        </>}
      </Card>

      <div className="space-y-3">
        <h2 className="text-xs font-semibold text-muted px-1">Fila pendente FSRS</h2>
        {subjects.map((s) => {
          const ids = data.all.filter((q) => q.subject_id === s.id && isDue(q)).map((q) => q.id);
          return <Card key={s.id} className="!p-4 md:!p-5 flex flex-wrap items-center gap-4 hover:border-muted/60 transition-colors">
            <span className="grid place-items-center size-11 rounded-xl bg-neutral-700 dark:bg-neutral-300 text-white dark:text-neutral-900 text-sm font-bold tabular-nums">{ids.length}</span>
            <div className="flex-1 min-w-0"><h3 className="text-sm font-semibold truncate">{s.name}</h3><p className="text-xs text-muted">{topics.filter((t) => t.subject_id === s.id).length} assuntos</p></div>
            <Button variant="outline" disabled={!ids.length} onClick={() => createSession("subject", ids, prefs).catch(fail)}>Revisar agora</Button></Card>;
        })}
      </div>
    </div>
  );
}
