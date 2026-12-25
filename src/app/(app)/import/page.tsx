"use client";
import { useState } from "react";
import { FileCheck2, FileUp, ListChecks } from "lucide-react";
import { fetchAll, must, useApp, useLoad } from "@/components/app";
import { Badge, Button, Card, Check, Input, Modal, PageHeader, Select, Textarea } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { convert, dedupeKey, FIELD_LABELS, fieldNames, guessMapping, MAX_FILE_BYTES, parseFile, revalidate, type Field, type Item, type Mapping, type Raw } from "@/lib/importer";

type Row = Item & { skip: boolean; duplicate: boolean };
type Past = { id: string; filename: string; imported: number; total: number; status: string; errors: { line: number; errors: string[] }[]; created_at: string };

export default function Import() {
  const { subjects, topics, toast, fail, confirm } = useApp();
  const [file, setFile] = useState<{ name: string; format: string; records: Raw[] }>();
  const [map, setMap] = useState<Mapping>({});
  const [rows, setRows] = useState<Row[]>();
  const [existing, setExisting] = useState<Set<string>>(new Set());
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [editing, setEditing] = useState<number>();
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const past = useLoad(async () => must(await supabase().from("imports").select("*").order("created_at", { ascending: false }).limit(30)) as Past[], []);

  function build(records: Raw[], mapping: Mapping, known: Set<string>) {
    const seen = new Set<string>();
    setRows(records.map((r) => {
      const it = convert(r, mapping);
      const k = dedupeKey(it.statement);
      const duplicate = !!k && (known.has(k) || seen.has(k));
      seen.add(k);
      return { ...it, duplicate, skip: duplicate || it.errors.length > 0 };
    }));
    setPage(0);
  }
  async function choose(f: File) {
    try {
      if (f.size > MAX_FILE_BYTES) throw new Error("Arquivo maior que 5 MB.");
      const parsed = parseFile(f.name, await f.text());
      const all = await fetchAll<{ statement: string }>(() => supabase().from("question_overview").select("statement").order("id"));
      const known = new Set(all.map((q) => dedupeKey(q.statement)));
      const mapping = guessMapping(parsed.records);
      setExisting(known); setFile({ name: f.name, ...parsed }); setMap(mapping);
      build(parsed.records, mapping, known);
    } catch (e) { setFile(undefined); setRows(undefined); fail(e); }
  }
  const ready = rows?.filter((r) => !r.skip && !r.errors.length) ?? [];

  async function run() {
    if (!subject) return toast("Selecione a matéria de destino.");
    setBusy(true);
    try {
      const items = ready.map(({ errors, skip, duplicate, ...r }) => ({ ...r, subject_id: subject, topic_id: topic || null, source: file!.name, dedupe_key: dedupeKey(r.statement) }));
      const report = rows!.flatMap((r, i) => r.skip || r.errors.length ? [{ line: i + 1, errors: r.errors.length ? r.errors : [r.duplicate ? "Duplicata ignorada" : "Desmarcada"] }] : []);
      must(await supabase().rpc("import_questions", { p_filename: file!.name, p_format: file!.format, p_items: items, p_errors: report }));
      toast(`${items.length} questões importadas.`);
      setFile(undefined); setRows(undefined); past.reload();
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  const update = (i: number, patch: Partial<Row>) => setRows(rows!.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const current = editing !== undefined ? rows?.[editing] : undefined;
  const fix = (patch: Partial<Row>) => {
    const next = revalidate({ ...current!, ...patch });
    update(editing!, { ...current!, ...patch, errors: next.errors, skip: next.errors.length > 0 });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader eyebrow="ENTRADA DE CONTEÚDO" title="Importar questões" description="Traga seus materiais estruturados. Confira os campos e só então adicione tudo à biblioteca." />
      <ol className="grid grid-cols-3 gap-2">
        {([{label:"Selecionar arquivo",icon:FileUp},{label:"Conferir conteúdo",icon:ListChecks},{label:"Importar questões",icon:FileCheck2}] as const).map((step,i)=>{
          const current=rows?2:file?1:0; const Icon=step.icon;
          return <li key={step.label} aria-current={i===current?"step":undefined} className={`rounded-2xl border p-3 md:p-4 ${i===current?"border-fg bg-subtle":"border-line bg-card"}`}>
            <div className="flex items-center gap-2"><span className={`grid size-8 place-items-center rounded-xl ${i<=current?"bg-fg text-bg":"bg-subtle text-muted"}`}><Icon size={16}/></span><span className="text-[10px] md:text-xs font-semibold">{String(i+1).padStart(2,"0")}</span></div>
            <p className="mt-3 text-xs md:text-sm font-medium">{step.label}</p><p className="mt-1 text-[10px] text-muted">{i<current?"Concluído":i===current?"Etapa atual":"Próxima etapa"}</p>
          </li>;
        })}
      </ol>
      <Card className="!p-0 overflow-hidden">
        <div className="grid md:grid-cols-[1fr_auto]">
          <div className="p-5 md:p-7"><p className="eyebrow uppercase tracking-[.18em]">ADICIONAR AO ACERVO</p><h3 className="mt-2 text-xl font-semibold">Escolha seu arquivo de questões</h3><p className="mt-2 max-w-xl text-sm text-muted">Aceitamos JSON e CSV. Você poderá revisar o mapeamento, corrigir problemas e ignorar duplicatas antes de salvar.</p>
            <div className="mt-5"><Input label="Selecionar arquivo (máximo 5 MB)" type="file" accept=".json,.csv,.tsv,.txt" onChange={(e)=>{const f=e.target.files?.[0];if(f)choose(f);e.target.value="";}} /></div>
          </div>
          <div className="bg-subtle border-t md:border-t-0 md:border-l border-line p-5 md:w-64 flex flex-col justify-center gap-3"><div className="grid size-12 place-items-center rounded-2xl bg-fg text-bg"><FileUp size={21}/></div><p className="text-sm font-semibold">Importação segura</p><p className="text-xs text-muted leading-relaxed">Nenhuma IA é usada. Nada é gravado antes da sua confirmação.</p><div className="flex gap-2 text-[10px] text-muted"><Badge>JSON</Badge><Badge>CSV</Badge><Badge>TSV</Badge></div></div>
        </div>
      </Card>

      {file && rows && <>
        <Card className="mb-4"><details open={rows.every((r) => r.errors.length)}><summary className="cursor-pointer font-medium">Mapeamento de campos — {file.name}</summary>
          <div className="grid sm:grid-cols-3 gap-3 mt-3">{(Object.keys(FIELD_LABELS) as Field[]).map((k) =>
            <Select key={k} label={FIELD_LABELS[k]} value={map[k] ?? ""} onChange={(e) => { const m = { ...map, [k]: e.target.value || undefined }; setMap(m); build(file.records, m, existing); }}>
              <option value="">—</option>{fieldNames(file.records).map((n) => <option key={n}>{n}</option>)}</Select>)}</div>
        </details></Card>
        <Card className="mb-4 grid sm:grid-cols-3 gap-3 items-end">
          <Select label="Matéria de destino" value={subject} onChange={(e) => { setSubject(e.target.value); setTopic(""); }}>
            <option value="">Selecione</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          <Select label="Assunto (opcional)" value={topic} onChange={(e) => setTopic(e.target.value)}>
            <option value="">Sem assunto</option>{topics.filter((t) => t.subject_id === subject).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>
          <Button disabled={busy || !ready.length || !subject} onClick={run}>{busy ? "Importando…" : `Importar ${ready.length} de ${rows.length}`}</Button>
          {!subjects.length && <p className="text-sm sm:col-span-3">Crie uma matéria antes de importar.</p>}
        </Card>
        <p className="text-sm text-muted mb-2">{rows.filter((r) => r.errors.length).length} com erro · {rows.filter((r) => r.duplicate).length} possíveis duplicatas</p>
        <ul className="list mb-3">{rows.slice(page * 25, page * 25 + 25).map((r, n) => {
          const i = page * 25 + n;
          return <li key={i}><Card className="!p-3 flex gap-3 items-start">
            <input type="checkbox" className="mt-1 size-4" aria-label={`Importar item ${i + 1}`} checked={!r.skip && !r.errors.length} disabled={!!r.errors.length} onChange={() => update(i, { skip: !r.skip })} />
            <div className="flex-1 min-w-0"><p className="line-clamp-2 text-sm">{i + 1}. {r.statement || "(vazio)"}</p>
              <p className="text-xs text-muted line-clamp-1">{r.type === "mcq" ? r.options.map((o) => (o.id === r.correct_option ? "✓ " : "") + o.text).join(" | ") : r.back}</p>
              <div className="flex flex-wrap gap-1 mt-1">{r.duplicate && <Badge color="var(--warning)">Duplicata</Badge>}{r.errors.map((e) => <Badge key={e} color="var(--danger)">{e}</Badge>)}</div></div>
            <Button variant="outline" onClick={() => setEditing(i)}>Editar</Button>
          </Card></li>;
        })}</ul>
        {rows.length > 25 && <div className="flex justify-between mb-4"><Button variant="outline" disabled={!page} onClick={() => setPage(page - 1)}>Anterior</Button>
          <Button variant="outline" disabled={(page + 1) * 25 >= rows.length} onClick={() => setPage(page + 1)}>Próxima</Button></div>}
      </>}

      <h2 className="font-medium mt-6 mb-2">Histórico de importações</h2>
      {!past.data?.length ? <p className="text-sm text-muted">{past.error || "Nenhuma importação ainda."}</p> : <ul className="list">{past.data.map((p) =>
        <li key={p.id}><Card className="!p-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2 items-center"><span>{p.filename} · {p.imported}/{p.total} · {new Date(p.created_at).toLocaleString("pt-BR")}</span>
            {p.status === "undone" ? <Badge>Desfeita</Badge> : <Button variant="outline" onClick={async () => {
              if (!(await confirm("Desfazer? As questões deste lote vão para a lixeira; o histórico de respostas é mantido."))) return;
              const r = await supabase().rpc("undo_import", { p_id: p.id });
              if (r.error) fail(new Error(r.error.message)); else { toast(`${r.data} questões removidas.`); past.reload(); }
            }}>Desfazer</Button>}</div>
          {p.errors.length > 0 && <details><summary className="cursor-pointer text-muted">Relatório ({p.errors.length})</summary>
            <ul>{p.errors.map((e) => <li key={e.line}>Item {e.line}: {e.errors.join(", ")}</li>)}</ul></details>}
        </Card></li>)}</ul>}

      {current && <Modal title={`Editar item ${editing! + 1}`} onClose={() => setEditing(undefined)}>
        <div className="space-y-3">
          <Textarea label="Enunciado / frente" value={current.statement} onChange={(e) => fix({ statement: e.target.value })} />
          {current.type === "flashcard" ? <Textarea label="Verso" value={current.back} onChange={(e) => fix({ back: e.target.value })} />
            : current.options.map((o) => <div key={o.id} className="flex gap-2 items-center">
              <input type="radio" name="c" aria-label="Correta" checked={current.correct_option === o.id} onChange={() => fix({ correct_option: o.id })} />
              <Input placeholder="Alternativa" value={o.text} onChange={(e) => fix({ options: current.options.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)) })} /></div>)}
          <Textarea label="Explicação" value={current.explanation} onChange={(e) => fix({ explanation: e.target.value })} />
          {current.duplicate && <Check label="Importar mesmo sendo duplicata" checked={!current.skip} disabled={!!current.errors.length} onChange={(e) => update(editing!, { skip: !e.target.checked })} />}
          {current.errors.map((e) => <p key={e} className="text-sm text-danger">{e}</p>)}
          <Button onClick={() => setEditing(undefined)}>Concluir</Button>
        </div>
      </Modal>}
    </div>
  );
}
