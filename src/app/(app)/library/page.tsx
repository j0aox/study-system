"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Copy, History, Layers, Star, Trash2, Undo2 } from "lucide-react";
import { fetchAll, LoadState, must, useApp, useLoad } from "@/components/app";
import { button, Badge, Button, Card, Check, Empty, Input, Modal, PageHeader, Select } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { dedupeKey } from "@/lib/importer";
import { DIFFICULTY, STATE, type Overview } from "@/lib/types";

const PAGE = 25;
const EMPTY = { text: "", subject: "", topic: "", difficulty: "", tag: "", status: "", favorite: false };

export default function Page() {
  return <Suspense><Library /></Suspense>;
}

function Library() {
  const { subjects, topics, toast, fail, confirm } = useApp();
  const [f, setF] = useState(EMPTY);
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [trash, setTrash] = useState(false);
  const [dupes, setDupes] = useState<{ key: string; items: { id: string; statement: string }[] }[]>();
  const [history, setHistory] = useState<{ statement: string; rows: { answered_at: string; correct: boolean }[] }>();

  const stats = useLoad(async () => ((await supabase().rpc("topic_stats")).data ?? []) as { subject_id: string; questions: number }[], [subjects, trash]);
  const query = useSearchParams().toString();
  useEffect(() => {
    const p = new URLSearchParams(query);
    setF((v) => ({ ...v, text: p.get("q") ?? "", subject: p.get("subject") ?? "", topic: p.get("topic") ?? "" }));
    setPage(0);
    setPicked(new Set());
  }, [query]);
  const set = (patch: Partial<typeof EMPTY>) => { setF({ ...f, ...patch }); setPage(0); setPicked(new Set()); };

  const { data, error, reload } = useLoad(async () => {
    const db = supabase();
    let q = trash
      ? db.from("questions").select("*", { count: "exact" }).not("deleted_at", "is", null)
      : db.from("question_overview").select("*", { count: "exact" });
    // caracteres com significado no filtro do PostgREST são removidos da busca
    const term = f.text.replace(/[,()%*\\"]/g, " ").trim();
    if (term) q = q.or(`statement.ilike.%${term}%,back.ilike.%${term}%,explanation.ilike.%${term}%`);
    if (f.subject) q = q.eq("subject_id", f.subject);
    if (f.topic) q = q.eq("topic_id", f.topic);
    if (f.difficulty) q = q.eq("difficulty", Number(f.difficulty));
    if (f.tag.trim()) q = q.contains("tags", [f.tag.trim()]);
    if (f.favorite) q = q.eq("favorite", true);
    if (!trash) {
      if (f.status === "hit") q = q.eq("last_correct", true);
      if (f.status === "miss") q = q.eq("last_correct", false);
      if (f.status === "none") q = q.eq("attempts", 0);
    }
    const r = await q.order("created_at", { ascending: false }).order("id").range(page * PAGE, page * PAGE + PAGE - 1);
    return { rows: must(r) as Overview[], count: r.count ?? 0 };
  }, [f, page, trash]);

  async function apply(p: PromiseLike<{ error: { message: string } | null }>, ok: string) {
    const { error } = await p;
    if (error) return fail(new Error(error.message));
    toast(ok); setPicked(new Set()); reload();
  }
  const db = supabase();
  const ids = [...picked];
  const softDelete = async (list: string[]) => {
    if (await confirm(`Mover ${list.length} questão(ões) para a lixeira? O histórico é preservado.`))
      apply(db.from("questions").update({ deleted_at: new Date().toISOString() }).in("id", list), "Movido para a lixeira.");
  };
  async function duplicate(q: Overview) {
    const { id, attempts, hits, misses, last_correct, last_answered, fsrs_state, due, created_at, updated_at, import_id, deleted_at, ...copy } = q as Overview & { user_id?: string };
    delete (copy as { user_id?: string }).user_id;
    apply(db.from("questions").insert(copy), "Questão duplicada.");
  }
  async function findDupes() {
    try {
      const all = await fetchAll<{ id: string; statement: string }>(() => db.from("question_overview").select("id,statement").order("id"));
      const groups = new Map<string, typeof all>();
      for (const q of all) { const k = dedupeKey(q.statement); groups.set(k, [...(groups.get(k) ?? []), q]); }
      setDupes([...groups].filter(([, v]) => v.length > 1).map(([key, items]) => ({ key, items })));
    } catch (e) { fail(e); }
  }
  async function bulkTag(form: HTMLFormElement) {
    const tag = String(new FormData(form).get("tag")).trim();
    if (!tag) return;
    for (const q of data!.rows.filter((r) => picked.has(r.id))) {
      const { error } = await db.from("questions").update({ tags: [...new Set([...q.tags, tag])] }).eq("id", q.id);
      if (error) return fail(new Error(error.message));
    }
    const { error } = await db.from("tags").upsert({ name: tag }, { onConflict: "user_id,name", ignoreDuplicates: true });
    if (error) return fail(new Error(error.message));
    form.reset(); toast("Etiqueta adicionada."); setPicked(new Set()); reload();
  }

  return (
    <>
      <div className="mx-auto max-w-[1440px] space-y-5">
        <PageHeader eyebrow="ACERVO DE APRENDIZAGEM" title={trash ? "Lixeira" : "Biblioteca"}
          description="Encontre, revise e organize seu conhecimento em um só lugar."
          actions={<>
            <Button variant="outline" onClick={findDupes}>Duplicatas</Button>
            <Button variant="outline" onClick={() => { setTrash(!trash); setPage(0); setPicked(new Set()); }}>{trash ? "Voltar" : "Lixeira"}</Button>
            <Link href="/editor/new" className={button()}>Nova questão</Link>
          </>} />
        {!trash && <section className="grid gap-0 overflow-hidden rounded-[1.5rem] border border-line bg-card md:grid-cols-[1fr_auto]">
          <div className="p-5 md:p-7"><p className="eyebrow uppercase tracking-[.2em]">VISÃO DO ACERVO</p><h3 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">Conhecimento organizado.<br className="max-sm:hidden" /> Revisão no momento certo.</h3>
            <p className="mt-2 max-w-xl text-sm text-muted">Encontre uma questão, retome um assunto ou transforme seus erros em uma nova sessão de estudo.</p>
            <div className="mt-5 flex flex-wrap gap-2"><Link href="/today" className={button()}>Estudar agora</Link><Link href="/subjects" className={button("outline")}>Ver matérias</Link></div></div>
          <div className="grid grid-cols-2 md:grid-cols-1 gap-px bg-line md:min-w-44">
            <div className="bg-subtle p-5 flex flex-col justify-center"><span className="text-[10px] uppercase tracking-wider text-muted">Questões encontradas</span><b className="mt-1 text-3xl tabular-nums">{data?.count ?? "—"}</b></div>
            <div className="bg-subtle p-5 flex flex-col justify-center"><span className="text-[10px] uppercase tracking-wider text-muted">Matérias</span><b className="mt-1 text-3xl tabular-nums">{subjects.length}</b></div>
          </div>
        </section>}

      {!trash && subjects.length > 0 && <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-5">{subjects.map((s) =>
        <button key={s.id} aria-pressed={f.subject === s.id} onClick={() => set({ subject: f.subject === s.id ? "" : s.id, topic: "" })} className="text-left">
          <Card className={`h-full flex items-start gap-3 transition-colors hover:border-muted/70 ${f.subject === s.id ? "!border-primary !bg-subtle" : ""}`}>
            <span className="grid place-items-center size-10 shrink-0 rounded-xl bg-subtle text-fg"><Layers size={16} aria-hidden /></span>
            <span className="min-w-0"><b className="block truncate text-sm font-semibold">{s.name}</b>
              <span className="block text-xs text-muted">{topics.filter((t) => t.subject_id === s.id).length} assuntos · {(stats.data ?? []).filter((x) => x.subject_id === s.id).reduce((n, x) => n + x.questions, 0)} cards</span>
              <span className="block text-xs font-medium text-primary mt-2">Abrir perguntas →</span></span>
          </Card></button>)}</div>}

      <section className="rounded-2xl border border-line bg-card p-3 md:p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center"><div className="flex-1"><Input placeholder="Buscar por pergunta, resposta ou explicação..." value={f.text} onChange={(e) => set({ text: e.target.value })} /></div>
          <Button variant="outline" onClick={() => set(EMPTY)}>Limpar busca e filtros</Button></div>
        <details className="group mt-3 border-t border-line pt-3">
          <summary className="cursor-pointer list-none flex items-center justify-between gap-3 text-sm font-medium"><span>Refinar resultados</span><span className="text-xs text-muted group-open:hidden">Mostrar filtros</span><span className="text-xs text-muted hidden group-open:inline">Ocultar filtros</span></summary>
          <div className="grid gap-3 pt-4 sm:grid-cols-2 xl:grid-cols-4">
            <Select aria-label="Matéria" value={f.subject} onChange={(e) => set({ subject: e.target.value, topic: "" })}><option value="">Todas as matérias</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
            <Select aria-label="Assunto" value={f.topic} disabled={!f.subject} onChange={(e) => set({ topic: e.target.value })}><option value="">Todos os assuntos</option>{topics.filter((t) => t.subject_id === f.subject).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>
            <Select aria-label="Dificuldade" value={f.difficulty} onChange={(e) => set({ difficulty: e.target.value })}><option value="">Qualquer dificuldade</option>{[1, 2, 3].map((d) => <option key={d} value={d}>{DIFFICULTY[d]}</option>)}</Select>
            <Input placeholder="Etiqueta exata" value={f.tag} onChange={(e) => set({ tag: e.target.value })} />
            <Select aria-label="Situação" value={f.status} disabled={trash} onChange={(e) => set({ status: e.target.value })}><option value="">Todas as situações</option><option value="hit">Última resposta certa</option><option value="miss">Última resposta errada</option><option value="none">Não respondidas</option></Select>
            <div className="flex items-center"><Check label="Somente favoritas" checked={f.favorite} onChange={(e) => set({ favorite: e.target.checked })} /></div>
          </div>
        </details>
      </section>

      {!data ? <LoadState error={error} retry={reload} /> : data.rows.length === 0 ? <Empty title={trash ? "A lixeira está vazia." : "Nenhuma questão encontrada."}>Ajuste os filtros, crie ou importe questões.</Empty> : (
        <>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <Check label={`Selecionar página (${picked.size})`} checked={picked.size === data.rows.length}
              onChange={(e) => setPicked(new Set(e.target.checked ? data.rows.map((r) => r.id) : []))} />
            {picked.size > 0 && (trash
              ? <Button variant="outline" onClick={() => apply(db.from("questions").update({ deleted_at: null }).in("id", ids), "Restauradas.")}>Restaurar</Button>
              : <>
                <Select aria-label="Mover para" className="!w-auto" value="" onChange={async (e) => {
                  const [s, t] = e.target.value.split(":");
                  if (s && await confirm(`Mover ${ids.length} questão(ões)?`)) apply(db.from("questions").update({ subject_id: s, topic_id: t || null }).in("id", ids), "Movidas.");
                }}><option value="">Mover para…</option>{subjects.map((s) => <optgroup key={s.id} label={s.name}><option value={`${s.id}:`}>(sem assunto)</option>
                  {topics.filter((t) => t.subject_id === s.id).map((t) => <option key={t.id} value={`${s.id}:${t.id}`}>{t.name}</option>)}</optgroup>)}</Select>
                <Select aria-label="Definir dificuldade" className="!w-auto" value="" onChange={(e) => e.target.value && apply(db.from("questions").update({ difficulty: Number(e.target.value) }).in("id", ids), "Atualizado.")}>
                  <option value="">Dificuldade…</option>{[1, 2, 3].map((d) => <option key={d} value={d}>{DIFFICULTY[d]}</option>)}</Select>
                <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); bulkTag(e.currentTarget); }}><Input name="tag" placeholder="Nova etiqueta" /><Button variant="outline">Etiquetar</Button></form>
                <Button variant="danger" onClick={() => softDelete(ids)}>Excluir</Button>
              </>)}
          </div>
          <ul className="list">{data.rows.map((q) => (
            <li key={q.id}><Card className="!p-3 flex flex-wrap sm:flex-nowrap gap-3 items-start">
              <input type="checkbox" className="mt-1 size-4" aria-label="Selecionar questão" checked={picked.has(q.id)}
                onChange={() => { const n = new Set(picked); if (!n.delete(q.id)) n.add(q.id); setPicked(n); }} />
              <div className="flex-1 min-w-0 max-sm:basis-[calc(100%-2rem)]">
                <Link href={`/editor/${q.id}`} className="line-clamp-2 hover:underline">{q.statement}</Link>
                <div className="flex flex-wrap gap-1 mt-1">
                  <Badge>{q.type === "mcq" ? "Múltipla escolha" : "Flashcard"}</Badge>
                  <Badge>{subjects.find((s) => s.id === q.subject_id)?.name}</Badge>
                  <Badge>{DIFFICULTY[q.difficulty]}</Badge>
                  {q.tags.map((t) => <Badge key={t}>#{t}</Badge>)}
                  {!trash && <Badge>{STATE[q.fsrs_state]} · {q.attempts ? `${q.hits}✓ ${q.misses}✗` : "não respondida"}</Badge>}
                </div>
              </div>
              <div className="flex shrink-0 max-sm:ml-auto">{trash ? <Button variant="ghost" aria-label="Restaurar" onClick={() => apply(db.from("questions").update({ deleted_at: null }).eq("id", q.id), "Restaurada.")}><Undo2 size={16} /></Button> : <>
                <Button variant="ghost" aria-label="Favoritar" aria-pressed={q.favorite} onClick={() => apply(db.from("questions").update({ favorite: !q.favorite }).eq("id", q.id), "Atualizado.")}>
                  <Star size={16} className={q.favorite ? "fill-current text-warning" : ""} /></Button>
                <Button variant="ghost" aria-label="Histórico de respostas" onClick={async () => {
                  const r = await db.from("answers").select("answered_at,correct").eq("question_id", q.id).order("answered_at", { ascending: false }).limit(100);
                  if (r.error) fail(new Error(r.error.message)); else setHistory({ statement: q.statement, rows: r.data as { answered_at: string; correct: boolean }[] });
                }}><History size={16} /></Button>
                <Button variant="ghost" aria-label="Duplicar" onClick={() => duplicate(q)}><Copy size={16} /></Button>
                <Button variant="ghost" aria-label="Excluir" onClick={() => softDelete([q.id])}><Trash2 size={16} /></Button>
              </>}</div>
            </Card></li>))}</ul>
          <div className="flex items-center justify-between mt-4 text-sm">
            <Button variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</Button>
            <span className="text-muted">{data.count} questões · página {page + 1} de {Math.max(1, Math.ceil(data.count / PAGE))}</span>
            <Button variant="outline" disabled={(page + 1) * PAGE >= data.count} onClick={() => setPage(page + 1)}>Próxima</Button>
          </div>
        </>
      )}

      {history && <Modal title="Histórico de respostas" onClose={() => setHistory(undefined)}>
        <p className="text-sm mb-2 line-clamp-2">{history.statement}</p>
        {!history.rows.length ? <p className="text-sm text-muted">Sem respostas.</p> : <ul className="text-sm space-y-1">{history.rows.map((r) =>
          <li key={r.answered_at}>{r.correct ? "✓ Acerto" : "✗ Erro"} — {new Date(r.answered_at).toLocaleString("pt-BR")}</li>)}</ul>}
      </Modal>}
      {dupes && <Modal title="Possíveis duplicatas" onClose={() => setDupes(undefined)}>
        {!dupes.length ? <p className="text-sm">Nenhuma duplicata encontrada.</p> : dupes.map((g) => <ul key={g.key} className="border-b border-line py-2 space-y-1">
          {g.items.map((i) => <li key={i.id}><Link className="text-sm underline line-clamp-1" href={`/editor/${i.id}`}>{i.statement}</Link></li>)}</ul>)}
      </Modal>}
      </div>
    </>
  );
}
