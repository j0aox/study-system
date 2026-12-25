"use client";
import Link from "next/link";
import { useState } from "react";
import { fetchAll, must, useApp, useLoad } from "@/components/app";
import { Button, Card, Check, Input, PageHeader, Select } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { shuffle } from "@/lib/session";
import { mastery, pct, type TopicStat } from "@/lib/stats";

type Config = { subjects: string[]; topics: string[]; count: number; difficulty: string; minutes: number; pool: "all" | "new" | "answered" };
type Exam = { id: string; title: string; status: string; started_at: string; elapsed_s: number; exam_items: { correct: boolean | null }[] };
const initial: Config = { subjects: [], topics: [], count: 20, difficulty: "", minutes: 0, pool: "all" };

export default function Exams() {
  const { subjects, topics, toast, fail, confirm } = useApp();
  const [c, setC] = useState<Config>(initial);
  const [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState(false);
  const [name, setName] = useState("");
  const { data, reload } = useLoad(async () => {
    const db = supabase();
    return {
      exams: must(await db.from("exams").select("id,title,status,started_at,elapsed_s,exam_items(correct)").order("started_at", { ascending: false }).limit(50)) as Exam[],
      templates: must(await db.from("exam_templates").select("*").order("name")) as { id: string; name: string; config: Config }[],
    };
  }, []);
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  async function generate(smart: boolean) {
    setBusy(true);
    try {
      const db = supabase();
      // simulados usam apenas múltipla escolha (correção automática)
      const all = await fetchAll<{ id: string; subject_id: string; topic_id: string | null; difficulty: number; attempts: number }>(() =>
        db.from("question_overview").select("id,subject_id,topic_id,difficulty,attempts").eq("type", "mcq").order("id"));
      let pool = all.filter((q) =>
        (!c.subjects.length || c.subjects.includes(q.subject_id)) &&
        (!c.topics.filter((t) => topics.find((x) => x.id === t)?.subject_id === q.subject_id).length || c.topics.includes(q.topic_id ?? "")) &&
        (!c.difficulty || q.difficulty === Number(c.difficulty)) &&
        (c.pool === "all" || (c.pool === "new" ? q.attempts === 0 : q.attempts > 0)));
      pool = shuffle(pool);
      if (smart) {
        const stats = must(await db.rpc("topic_stats")) as TopicStat[];
        // peso = quanto menor o domínio, mais chance de entrar; sem dados conta como 50
        const score = new Map(stats.map((s) => [`${s.subject_id}:${s.topic_id}`, mastery(s).score ?? 50]));
        pool = pool.map((q) => ({ q, k: Math.random() ** (1 / (105 - (score.get(`${q.subject_id}:${q.topic_id}`) ?? 50))) }))
          .sort((a, b) => b.k - a.k).map((x) => x.q);
      }
      const chosen = shuffle(pool.slice(0, c.count));
      if (!chosen.length) return toast("Nenhuma questão de múltipla escolha atende aos filtros.");
      const exam = must(await db.from("exams").insert({
        title: name.trim() || `${smart ? "Simulado inteligente" : "Simulado"} · ${new Date().toLocaleDateString("pt-BR")}`,
        config: c, time_limit_s: c.minutes ? c.minutes * 60 : null,
      }).select("id").single()) as { id: string };
      const items = await db.from("exam_items").insert(chosen.map((q, position) => ({ exam_id: exam.id, question_id: q.id, position })));
      if (items.error) { await db.from("exams").delete().eq("id", exam.id); throw new Error(items.error.message); }
      if (chosen.length < c.count) alert(`Só há ${chosen.length} questões com esses filtros.`);
      location.assign(`/exam/${exam.id}`);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <PageHeader eyebrow="AVALIAÇÃO E PRÁTICA" title="Simulados"
        description="Pratique em condições controladas e acompanhe seus resultados."
        actions={<Button onClick={() => setSetup(!setup)}>{setup ? "Fechar configuração" : "＋ Novo simulado"}</Button>} />

      <section className="grid gap-4 sm:grid-cols-3">
        <Card className="!p-4"><span className="text-xs text-muted">Avaliações realizadas</span><b className="block mt-2 text-3xl tabular-nums">{data?.exams.length ?? 0}</b><span className="text-xs text-muted">Histórico completo</span></Card>
        <Card className="!p-4"><span className="text-xs text-muted">Concluídas</span><b className="block mt-2 text-3xl tabular-nums">{data?.exams.filter(e=>e.status==="finished").length ?? 0}</b><span className="text-xs text-muted">Prontas para revisão</span></Card>
        <Card className="!p-4"><span className="text-xs text-muted">Em andamento</span><b className="block mt-2 text-3xl tabular-nums">{data?.exams.filter(e=>e.status!=="finished").length ?? 0}</b><span className="text-xs text-muted">Sessões não finalizadas</span></Card>
      </section>
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3"><div><p className="eyebrow">SEU HISTÓRICO</p><h2 className="text-xl font-semibold mt-1">Tentativas recentes</h2></div><span className="text-xs text-muted">{data?.exams.length ?? 0} registros</span></div>
        {!data?.exams.length ? <Card className="!py-14 text-center"><div className="mx-auto grid size-14 place-items-center rounded-2xl bg-subtle"><span className="text-xl">◷</span></div><h3 className="mt-4 font-semibold">Seu primeiro simulado começa aqui</h3><p className="mx-auto mt-1 max-w-md text-sm text-muted">Monte uma avaliação com questões de múltipla escolha e acompanhe seu desempenho por assunto.</p><Button className="mt-5" onClick={()=>setSetup(true)}>Configurar primeiro simulado</Button></Card> :
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{data.exams.map((e) => {
            const ok = e.exam_items.filter((i) => i.correct).length;
            const finished = e.status === "finished";
            const score = e.exam_items.length ? Math.round(100*ok/e.exam_items.length) : 0;
            return <Card key={e.id} className="group flex flex-col !p-0 overflow-hidden">
              <div className="p-5 flex-1"><div className="flex items-start justify-between gap-3"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${finished ? "bg-success/10 text-success" : "bg-warning/10 text-warning"}`}>{finished ? "Concluída" : "Em andamento"}</span><span className="text-xs text-muted">{new Date(e.started_at).toLocaleDateString("pt-BR")}</span></div>
                <h3 className="mt-5 text-lg font-semibold leading-snug line-clamp-2">{e.title}</h3>
                <div className="mt-5 flex items-end justify-between gap-3"><div><p className="text-xs text-muted">Resultado</p><b className="text-3xl tracking-tight tabular-nums">{finished ? `${score}%` : "—"}</b><p className="text-xs text-muted">{finished ? `${ok} de ${e.exam_items.length} acertos` : `${e.exam_items.length} questões`}</p></div>
                  {finished && <div className="grid size-16 place-items-center rounded-full border-[5px] border-line text-xs font-semibold tabular-nums" style={{borderTopColor:"var(--fg)"}}>{score}%</div>}</div>
              </div>
              <div className="flex items-center justify-between border-t border-line bg-subtle/60 px-5 py-3"><Link href={`/exam/${e.id}`} className="text-sm font-semibold underline underline-offset-4">{finished ? "Ver análise" : "Retomar prova"}</Link>
                <button className="text-xs text-muted hover:text-danger" onClick={async () => { if (!(await confirm("Excluir este simulado? As respostas já registradas continuam nas estatísticas."))) return; const r=await supabase().from("exams").delete().eq("id",e.id); if(r.error) fail(new Error(r.error.message)); else reload(); }}>Excluir</button></div>
            </Card>;
          })}</div>}
      </section>
      {setup && <Card className="space-y-5 md:p-6">
        {data && data.templates.length > 0 && <Select label="Configuração salva" value="" onChange={(e) => { const t = data.templates.find((x) => x.id === e.target.value); if (t) setC({ ...initial, ...t.config }); }}>
          <option value="">Carregar…</option>{data.templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>}
        <Input label="Nome do simulado (opcional)" placeholder="Ex.: Revisão de Nutrição" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <fieldset><legend className="text-sm text-muted">Matérias (nenhuma = todas)</legend>
          <div className="flex flex-wrap gap-4">{subjects.map((s) => <Check key={s.id} label={s.name} checked={c.subjects.includes(s.id)}
            onChange={() => setC({ ...c, subjects: toggle(c.subjects, s.id), topics: c.topics.filter((t) => topics.find((x) => x.id === t)?.subject_id !== s.id) })} />)}</div></fieldset>
        {c.subjects.length > 0 && <fieldset><legend className="text-sm text-muted">Assuntos (nenhum = todos)</legend>
          <div className="flex flex-wrap gap-4">{topics.filter((t) => c.subjects.includes(t.subject_id)).map((t) => <Check key={t.id} label={t.name} checked={c.topics.includes(t.id)} onChange={() => setC({ ...c, topics: toggle(c.topics, t.id) })} />)}</div></fieldset>}
        <div className="grid sm:grid-cols-2 gap-3 border-t border-line pt-4">
          <Input label="Quantidade" type="number" min={1} max={300} value={c.count} onChange={(e) => setC({ ...c, count: Math.min(300, Math.max(1, Number(e.target.value))) })} />
          <Input label="Tempo (min, 0 = livre)" type="number" min={0} value={c.minutes} onChange={(e) => setC({ ...c, minutes: Math.max(0, Number(e.target.value)) })} />
          <Select label="Dificuldade" value={c.difficulty} onChange={(e) => setC({ ...c, difficulty: e.target.value })}><option value="">Todas</option><option value="1">Fácil</option><option value="2">Média</option><option value="3">Difícil</option></Select>
          <Select label="Questões" value={c.pool} onChange={(e) => setC({ ...c, pool: e.target.value as Config["pool"] })}><option value="all">Todas</option><option value="new">Inéditas</option><option value="answered">Já respondidas</option></Select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => generate(false)}>Criar e iniciar</Button>
          <Button variant="outline" disabled={busy} onClick={() => generate(true)}>Inteligente (focar pontos fracos)</Button>
          <Button variant="ghost" onClick={async () => {
            const name = prompt("Nome da configuração:")?.trim();
            if (!name) return;
            const r = await supabase().from("exam_templates").insert({ name, config: c });
            if (r.error) fail(new Error(r.error.message)); else { toast("Configuração salva."); reload(); }
          }}>Salvar configuração</Button>
        </div>
      </Card>}
      </div>
    </div>
  );
}
