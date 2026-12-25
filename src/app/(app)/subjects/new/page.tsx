"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/app";
import { Button, Card, Input, PageHeader } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";


export default function NewSubject() {
  const { subjects, reload, fail } = useApp();
  const router = useRouter();
  const [name, setName] = useState("");
  const [list, setList] = useState([""]);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const db = supabase();
    const r = await db.from("subjects").insert({ name: name.trim(), color: "#737373", icon: "book", priority: 0, position: subjects.length }).select("id").single();
    if (r.error) { setBusy(false); return fail(new Error(r.error.code === "23505" ? "Já existe uma matéria com esse nome." : r.error.message)); }
    const names = [...new Set(list.map((t) => t.trim()).filter(Boolean))];
    if (names.length) {
      const t = await db.from("topics").insert(names.map((n, position) => ({ subject_id: (r.data as { id: string }).id, name: n, position })));
      if (t.error) fail(new Error("Matéria criada, mas os assuntos não foram salvos: " + t.error.message));
    }
    await reload();
    router.push("/subjects");
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link href="/subjects" className="inline-flex text-sm text-muted underline underline-offset-4">← Voltar para matérias</Link>
      <PageHeader eyebrow="ORGANIZAÇÃO DO CONHECIMENTO" title="Nova matéria" description="Crie uma área de estudo e, se quiser, já comece organizando seus assuntos." />
      <form className="grid gap-4 lg:grid-cols-[.85fr_1.15fr]" onSubmit={save}>
        <Card className="!p-6 md:!p-7 space-y-5">
          <div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-xl bg-fg text-bg text-xs font-semibold">01</span><div><p className="eyebrow">IDENTIFICAÇÃO</p><h2 className="font-semibold mt-0.5">Área de estudo</h2></div></div>
          <Input label="Nome da matéria" placeholder="Ex.: Fisiologia, Bioquímica..." required value={name} onChange={(e)=>setName(e.target.value)} />
          <div className="rounded-xl bg-subtle p-4"><p className="text-sm font-medium">Uma estrutura simples</p><p className="mt-1 text-xs leading-relaxed text-muted">A matéria funciona como uma coleção. Os assuntos ajudam a filtrar questões e entender onde seu desempenho precisa melhorar.</p></div>
        </Card>
        <Card className="!p-6 md:!p-7 space-y-4">
          <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-xl bg-fg text-bg text-xs font-semibold">02</span><div><p className="eyebrow">ESTRUTURA INICIAL</p><h2 className="font-semibold mt-0.5">Assuntos</h2></div></div><span className="text-xs text-muted">{list.filter(x=>x.trim()).length} adicionados</span></div>
          <p className="text-sm text-muted">Adicione os principais tópicos agora ou deixe para organizar depois.</p>
          <div className="space-y-2">{list.map((v,i)=><div key={i} className="flex items-center gap-2 rounded-xl border border-line p-2"><span className="grid size-7 shrink-0 place-items-center rounded-lg bg-subtle text-xs font-semibold tabular-nums">{String(i+1).padStart(2,"0")}</span><Input aria-label={`Assunto ${i+1}`} placeholder={`Nome do assunto ${i+1}`} value={v} onChange={(e)=>setList(list.map((x,n)=>n===i?e.target.value:x))} className="border-0 bg-transparent shadow-none focus:border-0" /><Button type="button" variant="ghost" aria-label="Remover assunto" disabled={list.length===1} onClick={()=>setList(list.filter((_,n)=>n!==i))}>×</Button></div>)}</div>
          <Button type="button" variant="outline" className="w-full" onClick={()=>setList([...list,""])}>+ Adicionar outro assunto</Button>
        </Card>
        <div className="lg:col-span-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2"><Button type="button" variant="outline" onClick={()=>router.push("/subjects")}>Cancelar</Button><Button disabled={busy} className="sm:min-w-44">{busy?"Criando…":"Criar matéria"}</Button></div>
      </form>
    </div>
  );
}
