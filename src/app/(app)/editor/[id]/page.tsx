"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useRef, useState } from "react";
import { must, useApp, LoadState, useLoad } from "@/components/app";
import { Md } from "@/components/md";
import { Button, Card, Input, Loading, PageHeader, Select, Textarea, Title } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { dedupeKey } from "@/lib/importer";
import { DIFFICULTY, type Option, type Question } from "@/lib/types";

type Form = {
  type: "mcq" | "flashcard"; statement: string; back: string; options: Option[]; correct_option: string | null; explanation: string;
  notes: string; subject_id: string; topic_id: string | null; tags: string; difficulty: number; source: string;
};
const blank: Form = { type: "mcq", statement: "", back: "", options: ["a", "b", "c", "d"].map((id) => ({ id, text: "" })), correct_option: null,
  explanation: "", notes: "", subject_id: "", topic_id: null, tags: "", difficulty: 2, source: "manual" };

export default function Editor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const isNew = id === "new";
  const router = useRouter();
  const { user, subjects, topics, toast, fail } = useApp();
  const [form, setForm] = useState<Form>();
  const [preview, setPreview] = useState(false);
  const [saved, setSaved] = useState("");
  const [versions, setVersions] = useState<{ created_at: string; snapshot: Question }[]>([]);
  const [busy, setBusy] = useState(false);
  const dirty = useRef(false);
  const lastArea = useRef<{ el: HTMLTextAreaElement; key: "statement" | "back" | "explanation" }>(null);
  const key = `question:${id}`;

  useEffect(() => {
    (async () => {
      const db = supabase();
      let base: Form = { ...blank, subject_id: subjects[0]?.id ?? "" };
      if (!isNew) {
        const q = must(await db.from("questions").select("*").eq("id", id).single()) as Question;
        base = { ...blank, ...q, options: q.options.length ? q.options : blank.options, tags: q.tags.join(", ") };
        setVersions(must(await db.from("question_versions").select("created_at,snapshot").eq("question_id", id).order("created_at", { ascending: false }).limit(20)));
      }
      const draft = must(await db.from("drafts").select("data").eq("key", key).maybeSingle()) as { data: Form } | null;
      if (draft) { base = { ...base, ...draft.data }; dirty.current = true; setSaved("Rascunho recuperado (ainda não salvo na biblioteca)."); }
      setForm(base);
    })().catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // salvamento automático do rascunho (sincroniza entre dispositivos)
  useEffect(() => {
    if (!form || !dirty.current) return;
    const t = setTimeout(async () => {
      if (!dirty.current) return; // já salvo ou descartado
      const { error } = await supabase().from("drafts").upsert({ user_id: user.id, key, data: form, updated_at: new Date().toISOString() });
      setSaved(error ? "Falha ao salvar rascunho: verifique a conexão." : `Rascunho salvo às ${new Date().toLocaleTimeString("pt-BR")}`);
    }, 1200);
    return () => clearTimeout(t);
  }, [form, key, user.id]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  if (!form) return <Loading />;
  const set = (patch: Partial<Form>) => { dirty.current = true; setForm((f) => ({ ...f!, ...patch })); };

  function wrap(before: string, after = before) {
    const target = lastArea.current;
    if (!target) return toast("Clique primeiro em um campo de texto.");
    const { el, key } = target;
    const v = form![key];
    set({ [key]: v.slice(0, el.selectionStart) + before + v.slice(el.selectionStart, el.selectionEnd) + after + v.slice(el.selectionEnd) });
    el.focus();
  }
  async function image(file: File) {
    if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type) || file.size > 5 * 1024 * 1024)
      return toast("Use PNG, JPG, WEBP ou GIF de até 5 MB.");
    const path = `${user.id}/${crypto.randomUUID()}.${file.type.split("/")[1]}`;
    const db = supabase();
    const up = await db.storage.from("media").upload(path, file, { contentType: file.type });
    if (up.error) return fail(new Error(up.error.message));
    const reg = await db.from("files").insert({ path, mime: file.type, size: file.size });
    if (reg.error) return fail(new Error(reg.error.message));
    wrap(`\n![imagem](storage:${path})\n`, "");
  }
  async function save() {
    const f = form!;
    const options = f.type === "mcq" ? f.options.filter((o) => o.text.trim()) : [];
    if (!f.statement.trim()) return toast("Escreva o enunciado.");
    if (!f.subject_id) return toast("Selecione uma matéria.");
    if (f.type === "mcq" && (options.length < 2 || !options.some((o) => o.id === f.correct_option))) return toast("Preencha ao menos 2 alternativas e marque a correta.");
    if (f.type === "flashcard" && !f.back.trim() && !/\{\{c\d+::/.test(f.statement)) return toast("Preencha o verso ou use lacunas {{c1::…}}.");
    setBusy(true);
    try {
      const db = supabase();
      const tags = [...new Set(f.tags.split(",").map((t) => t.trim().slice(0, 60)).filter(Boolean))];
      const row = { type: f.type, statement: f.statement, back: f.type === "flashcard" ? f.back : "", options,
        correct_option: f.type === "mcq" ? f.correct_option : null, explanation: f.explanation, notes: f.notes, subject_id: f.subject_id,
        topic_id: f.topic_id || null, tags, difficulty: f.difficulty, source: f.source, dedupe_key: dedupeKey(f.statement) };
      if (isNew) {
        const dup = must(await db.from("questions").select("id").eq("dedupe_key", row.dedupe_key).is("deleted_at", null).limit(1)) as { id: string }[];
        if (dup.length) toast("Atenção: já existe uma questão com o mesmo enunciado.");
        must(await db.from("questions").insert(row));
      } else must(await db.from("questions").update(row).eq("id", id));
      if (tags.length) must(await db.from("tags").upsert(tags.map((name) => ({ name })), { onConflict: "user_id,name", ignoreDuplicates: true }));
      dirty.current = false;
      must(await db.from("drafts").delete().eq("key", key));
      toast("Questão salva.");
      router.push("/library");
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  const area = (k: "statement" | "back" | "explanation", label: string) =>
    <Textarea label={label} rows={k === "statement" ? 5 : 3} value={form[k]} onChange={(e) => set({ [k]: e.target.value })}
      onFocus={(e) => { lastArea.current = { el: e.currentTarget, key: k }; }} />;

  if (!subjects.length) return <><Title>Editor</Title><Card>Crie uma <Link href="/subjects" className="underline">matéria</Link> antes de adicionar questões.</Card></>;
  return (
    <>
      <PageHeader eyebrow="CONSTRUÇÃO DO CONHECIMENTO" title={isNew ? "Criar questão" : "Editar questão"}
        description="Escreva, classifique e confira como o conteúdo ficará durante a revisão."
        actions={<><Button variant="outline" onClick={() => setPreview(!preview)}>{preview ? "Voltar ao editor" : "Pré-visualizar"}</Button><Button variant="ghost" onClick={async () => { await supabase().from("drafts").delete().eq("key", key); dirty.current = false; router.push("/library"); }}>Descartar</Button><Button disabled={busy} onClick={save}>Salvar questão</Button></>} />
      <p className="text-xs text-muted mb-2" aria-live="polite">{saved}</p>
      {preview ? (
        <Card className="space-y-3"><Md text={form.statement} cloze="hide" /><hr className="border-line" />
          {form.type === "flashcard" ? <><Md text={form.statement.includes("{{c") ? form.statement : ""} /><Md text={form.back} /></>
            : form.options.filter((o) => o.text).map((o, i) => <div key={o.id} className="flex gap-2"><b>{"ABCDEFGHIJ"[i]}</b><Md text={o.text} />{o.id === form.correct_option && " ✓"}</div>)}
          <Md text={form.explanation} /></Card>
      ) : (
        <div className="grid gap-5 xl:grid-cols-12 items-start">
          <div className="xl:col-span-7 grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem] items-start min-w-0">
          <Card className="space-y-4 md:!p-6">
            <div className="flex items-center justify-between gap-3"><div><p className="eyebrow">CONTEÚDO</p><h2 className="font-semibold mt-1">O que você quer aprender?</h2></div><span className="text-[10px] text-muted">EDITOR</span></div>
            <div className="flex flex-wrap gap-1 border-y border-line py-3">
              <Button variant="outline" onClick={() => wrap("**")}><b>N</b></Button>
              <Button variant="outline" onClick={() => wrap("_")}><i>I</i></Button>
              <Button variant="outline" onClick={() => wrap("\n- ", "")}>Lista</Button>
              <Button variant="outline" onClick={() => wrap("$")}>Fórmula</Button>
              <Button variant="outline" onClick={() => wrap("{{c1::", "}}")}>Cloze</Button>
              <label className="inline-flex items-center rounded-full border border-line px-4 text-sm font-medium cursor-pointer hover:bg-subtle min-h-10 focus-within:border-primary">Imagem
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) image(f); e.target.value = ""; }} /></label>
            </div>
            {area("statement", form.type === "flashcard" ? "Frente" : "Enunciado")}
            {form.type === "flashcard" ? area("back", "Verso") : (
              <fieldset className="space-y-2"><legend className="text-sm text-muted mb-1">Alternativas (marque a correta)</legend>
                {form.options.map((o, i) => (
                  <div key={o.id} className="flex gap-2 items-center">
                    <input type="radio" name="correct" aria-label={`Alternativa ${i + 1} correta`} checked={form.correct_option === o.id} onChange={() => set({ correct_option: o.id })} />
                    <Input placeholder={`Alternativa ${"ABCDEFGHIJ"[i]}`} value={o.text} onChange={(e) => set({ options: form.options.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)) })} />
                    <Button variant="ghost" aria-label="Remover alternativa" disabled={form.options.length <= 2} onClick={() => set({ options: form.options.filter((x) => x.id !== o.id) })}>✕</Button>
                  </div>))}
                <Button variant="outline" disabled={form.options.length >= 10} onClick={() => set({ options: [...form.options, { id: "abcdefghij".split("").find((c) => !form.options.some((o) => o.id === c))!, text: "" }] })}>+ Alternativa</Button>
              </fieldset>)}
            {area("explanation", "Explicação (opcional)")}
          </Card>
          <aside className="space-y-4 lg:sticky lg:top-24">
          <Card className="space-y-3"><h2 className="text-sm font-semibold">Pré-visualização</h2>
            {form.statement ? <Md text={form.statement} cloze="hide" /> : <p className="text-sm text-muted">O enunciado aparece aqui enquanto você digita.</p>}
            {form.type === "mcq" && form.options.filter((o) => o.text).map((o, i) => <div key={o.id} className={`flex gap-2 rounded-lg border p-2 text-sm ${o.id === form.correct_option ? "border-success" : "border-line"}`}><b>{"ABCDEFGHIJ"[i]}</b><Md text={o.text} /></div>)}
          </Card>
          <Card className="grid gap-3">
            <fieldset><legend className="text-xs font-semibold uppercase tracking-wider text-muted mb-2">Formato da questão</legend>
              <div className="grid grid-cols-2 gap-2">
                {([{value:"mcq",label:"Múltipla escolha",hint:"Alternativas e gabarito"},{value:"flashcard",label:"Flashcard",hint:"Frente e verso"}] as const).map((item)=><button key={item.value} type="button" aria-pressed={form.type===item.value} onClick={()=>set({type:item.value})} className={`rounded-xl border p-3 text-left transition ${form.type===item.value?"border-fg bg-subtle ring-1 ring-fg":"border-line hover:bg-subtle"}`}><span className="block text-xs font-semibold">{item.label}</span><span className="block mt-1 text-[10px] text-muted leading-snug">{item.hint}</span></button>)}
              </div>
            </fieldset>
            <Select label="Matéria" value={form.subject_id} onChange={(e) => set({ subject_id: e.target.value, topic_id: null })}>
              <option value="">Selecione</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
            <Select label="Assunto" value={form.topic_id ?? ""} onChange={(e) => set({ topic_id: e.target.value || null })}>
              <option value="">Sem assunto</option>{topics.filter((t) => t.subject_id === form.subject_id).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>
          </Card>
          <Card><details><summary className="cursor-pointer font-medium">Configurações avançadas</summary>
            <div className="grid gap-3 mt-3">
              <Input label="Etiquetas (separadas por vírgula)" value={form.tags} onChange={(e) => set({ tags: e.target.value })} />
              <Select label="Dificuldade" value={form.difficulty} onChange={(e) => set({ difficulty: Number(e.target.value) })}>{[1, 2, 3].map((d) => <option key={d} value={d}>{DIFFICULTY[d]}</option>)}</Select>
              <Input label="Origem" value={form.source} onChange={(e) => set({ source: e.target.value })} />
              <Textarea label="Anotações pessoais" value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
            </div></details></Card>
          {versions.length > 0 && <Card><details><summary className="cursor-pointer font-medium">Histórico de alterações ({versions.length})</summary>
            <ul className="mt-2 space-y-2 text-sm">{versions.map((v) => <li key={v.created_at} className="flex gap-2 items-center justify-between">
              <span className="line-clamp-1">{new Date(v.created_at).toLocaleString("pt-BR")} — {v.snapshot.statement}</span>
              <Button variant="outline" onClick={() => set({ type: v.snapshot.type, statement: v.snapshot.statement, back: v.snapshot.back,
                options: v.snapshot.options.length ? v.snapshot.options : blank.options, correct_option: v.snapshot.correct_option, explanation: v.snapshot.explanation })}>Recuperar</Button></li>)}</ul></details></Card>}
          </aside>
          </div>
          <div className="xl:col-span-5 min-w-0"><Registered /></div>
        </div>
      )}
    </>
  );
}

/** Lista "Cadastradas" ao lado do formulário. Links comuns recarregam a página e reiniciam o formulário. */
function Registered() {
  const [term, setTerm] = useState("");
  const { data, error, reload } = useLoad(async () => {
    const r = await supabase().from("question_overview").select("id,statement", { count: "exact" })
      .ilike("statement", `%${term.replace(/[%\\]/g, " ")}%`).order("created_at", { ascending: false }).limit(30);
    return { rows: (must(r) ?? []) as { id: string; statement: string }[], count: r.count ?? 0 };
  }, [term]);
  return (
    <Card className="space-y-3">
      <h2 className="text-sm font-semibold">Cadastradas ({data?.count ?? 0})</h2>
      <Input placeholder="Buscar pergunta..." value={term} onChange={(e) => setTerm(e.target.value)} />
      {!data ? <LoadState error={error} retry={reload} /> : <ul className="space-y-2 max-h-[70dvh] overflow-y-auto">{data.rows.map((q) =>
        <li key={q.id} className="rounded-xl border border-line bg-subtle p-3 text-xs">
          <p className="line-clamp-2 font-medium">{q.statement}</p>
          <a href={`/editor/${q.id}`} className="mt-1 inline-block font-semibold text-primary">Editar</a>
        </li>)}</ul>}
    </Card>
  );
}
