"use client";
import Link from "next/link";
import { useState } from "react";
import Papa from "papaparse";
import { fetchAll, must, useApp, useLoad } from "@/components/app";
import { Button, Card, Check, Input, Select } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { createBackup, download, readBackup, restoreBackup } from "@/lib/backup-client";
import { DEFAULT_PREFS } from "@/lib/prefs";
import { scheduler } from "@/lib/fsrs";
import type { Question } from "@/lib/types";

const TABS = ["Minha conta", "Aparência", "Estudos", "Repetição espaçada", "Notificações", "Backup e dados", "Personalização"] as const;
const KEYS = { flip: "Virar cartão", again: "Errei", hard: "Difícil", good: "Bom", easy: "Fácil", next: "Próxima", prev: "Anterior" } as const;
const safeCell = (v: string) => (/^[=+\-@\t\r]/.test(v) ? "'" + v : v); // evita fórmulas em planilhas

export default function Settings() {
  const { user, prefs, savePrefs, subjects, toast, fail, confirm } = useApp();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Minha conta");
  const [name, setName] = useState<string>(user.user_metadata?.full_name ?? "");
  const [email, setEmail] = useState(user.email ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [weights, setWeights] = useState(prefs.fsrs.weights?.join(", ") ?? "");
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const history = useLoad(async () => {
    const db = supabase();
    return {
      backups: must(await db.from("backups").select("*").order("created_at", { ascending: false }).limit(30)) as { id: string; storage_path: string; size: number; created_at: string }[],
      log: must(await db.from("activity_log").select("*").order("created_at", { ascending: false }).limit(30)) as { id: number; action: string; created_at: string }[],
    };
  }, []);
  const task = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); if (ok) toast(ok); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const num = (label: string, value: number, min: number, max: number, set: (n: number) => void, step = 1) =>
    <Input label={label} type="number" min={min} max={max} step={step} defaultValue={value} key={label + value}
      onBlur={(e) => set(Math.min(max, Math.max(min, Number(e.target.value))))} />;

  async function restore(text: string) {
    const file = await readBackup(text);
    const counts = file.data.tables;
    const msg = `Backup de ${new Date(file.data.exported_at).toLocaleString("pt-BR")} com ${counts.questions?.length ?? 0} questões e ${counts.review_logs?.length ?? 0} revisões. `
      + (mode === "replace" ? "SUBSTITUIR apaga os dados atuais." : "MESCLAR adiciona apenas o que falta.");
    if (!(await confirm(msg, mode === "replace" ? "SUBSTITUIR" : undefined))) return;
    if (mode === "replace") {
      const safety = await createBackup();
      download(`antes-de-restaurar-${Date.now()}.json`, JSON.stringify(safety), "application/json");
    }
    await restoreBackup(file, mode, user.id);
    toast("Restauração concluída. Recarregando…");
    setTimeout(() => location.reload(), 1500);
  }
  async function exportData(format: "json" | "csv") {
    const rows = await fetchAll<Question>(() => supabase().from("questions").select("*").is("deleted_at", null).order("created_at").order("id"));
    const data = rows.map((q) => ({ question: q.statement, back: q.back, options: q.options.map((o) => ({ text: o.text, isCorrect: o.id === q.correct_option })),
      explanation: q.explanation, tags: q.tags, difficulty: q.difficulty, subject: subjects.find((s) => s.id === q.subject_id)?.name }));
    if (format === "json") download("questoes.json", JSON.stringify({ questions: data }, null, 2), "application/json");
    else download("questoes.csv", Papa.unparse(rows.map((q) => ({ pergunta: safeCell(q.statement), verso: safeCell(q.back),
      a: safeCell(q.options[0]?.text ?? ""), b: safeCell(q.options[1]?.text ?? ""), c: safeCell(q.options[2]?.text ?? ""), d: safeCell(q.options[3]?.text ?? ""), e: safeCell(q.options[4]?.text ?? ""),
      gabarito: q.type === "mcq" ? "ABCDEFGHIJ"[q.options.findIndex((o) => o.id === q.correct_option)] : "", explicacao: safeCell(q.explanation) }))), "text/csv;charset=utf-8");
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <section><p className="eyebrow mb-2">PREFERÊNCIAS DO SISTEMA</p><h2 className="text-3xl font-semibold tracking-tight">Configurações</h2><p className="text-sm text-muted mt-2">Ajuste sua experiência, seus métodos de estudo e seus dados.</p></section>
<div className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)] items-start max-w-5xl mx-auto">
      <nav aria-label="Seções de configuração" className="rounded-2xl border border-line bg-card p-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1 lg:sticky lg:top-24">
        {TABS.map((t,i)=><button key={t} type="button" aria-current={tab===t?"page":undefined} onClick={()=>setTab(t)} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm transition ${tab===t?"bg-fg text-bg font-semibold":"text-muted hover:bg-subtle hover:text-fg"}`}>
          <span className={`grid size-7 shrink-0 place-items-center rounded-lg text-[10px] ${tab===t?"bg-bg/15":"bg-subtle"}`}>{String(i+1).padStart(2,"0")}</span><span className="min-w-0 leading-tight">{t}</span>
        </button>)}
      </nav>
      <Card className="space-y-5 md:!p-7 min-w-0">
        {tab === "Minha conta" && <>
          <Input label="Nome" value={name} onChange={(e) => setName(e.target.value)} />
          <Button disabled={busy} onClick={() => task(async () => {
            must(await supabase().auth.updateUser({ data: { full_name: name } }));
            must(await supabase().from("profiles").upsert({ user_id: user.id, display_name: name }));
          }, "Dados atualizados.")}>Salvar nome</Button>
          <Input label="E-mail (o novo endereço precisa estar em allowed_emails)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button variant="outline" disabled={busy || email === user.email} onClick={() => task(async () => { must(await supabase().auth.updateUser({ email })); }, "Confirme a alteração pelo e-mail.")}>Alterar e-mail</Button>
          <Input label="Nova senha (mínimo 10 caracteres)" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button variant="outline" disabled={busy || password.length < 10} onClick={() => task(async () => { must(await supabase().auth.updateUser({ password })); setPassword(""); }, "Senha alterada.")}>Alterar senha</Button>
          <Button variant="danger" onClick={async () => { await supabase().auth.signOut({ scope: "global" }); location.assign("/login"); }}>Encerrar todas as sessões</Button>
        </>}
        {tab === "Aparência" && <>
          <Select label="Tema" value={prefs.theme} onChange={(e) => savePrefs({ theme: e.target.value as typeof prefs.theme })}>
            <option value="system">Automático · seguir o dispositivo</option>
            <option value="light">MONO claro</option>
            <option value="dark">MONO escuro</option>
            <option value="sepia">Sépia · leitura confortável</option>
            <option value="ocean">Oceano · azul profundo</option>
          </Select>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line p-3" style={{ background: "var(--card)" }}>
              <div className="mb-3 flex gap-1.5"><span className="size-5 rounded-md" style={{ background: "#f5efe3" }} /><span className="size-5 rounded-md" style={{ background: "#754b36" }} /><span className="size-5 rounded-md" style={{ background: "#a8896b" }} /></div>
              <p className="text-sm font-medium">Sépia</p><p className="mt-1 text-xs text-muted">Papel quente e terracota, para sessões longas de leitura.</p>
            </div>
            <div className="rounded-xl border border-line p-3" style={{ background: "var(--card)" }}>
              <div className="mb-3 flex gap-1.5"><span className="size-5 rounded-md" style={{ background: "#101c2b" }} /><span className="size-5 rounded-md" style={{ background: "#a8c9e8" }} /><span className="size-5 rounded-md" style={{ background: "#30465c" }} /></div>
              <p className="text-sm font-medium">Oceano</p><p className="mt-1 text-xs text-muted">Azul profundo e superfícies frias, com contraste suave.</p>
            </div>
          </div>
          <div className="rounded-xl border border-line bg-subtle p-3 text-sm"><p className="font-medium">Identidade MONO</p><p className="mt-1 text-muted">MONO continua como padrão. Sépia e Oceano são paletas opcionais; verde, vermelho e âmbar permanecem reservados a estados semânticos.</p></div>
          {num("Tamanho da fonte no modo foco", prefs.fontScale, 0.85, 1.6, (n) => savePrefs({ fontScale: n }), 0.05)}
          <Check label="Animações discretas" checked={prefs.animations} onChange={(e) => savePrefs({ animations: e.target.checked })} />
        </>}
        {tab === "Estudos" && <>
          {num("Máximo por sessão", prefs.limits.session, 1, 1000, (n) => savePrefs({ limits: { ...prefs.limits, session: n } }))}
          <Check label="Mostrar cronômetro" checked={prefs.study.showTimer} onChange={(e) => savePrefs({ study: { ...prefs.study, showTimer: e.target.checked } })} />
          <Check label="Explicações recolhidas" checked={prefs.study.collapseExplanation} onChange={(e) => savePrefs({ study: { ...prefs.study, collapseExplanation: e.target.checked } })} />
          <Check label="Embaralhar sessões (exceto revisão automática)" checked={prefs.study.shuffle} onChange={(e) => savePrefs({ study: { ...prefs.study, shuffle: e.target.checked } })} />
          <Input label="Fuso horário" defaultValue={prefs.timezone} onBlur={(e) => {
            try { new Intl.DateTimeFormat("en", { timeZone: e.target.value }); savePrefs({ timezone: e.target.value }); } catch { toast("Fuso inválido."); }
          }} />
          <Link href="/goals" className="underline text-sm text-primary">Gerenciar metas</Link>
        </>}
        {tab === "Repetição espaçada" && <>
          {num("Retenção desejada (0,70 a 0,99)", prefs.fsrs.retention, 0.7, 0.99, (n) => savePrefs({ fsrs: { ...prefs.fsrs, retention: n } }), 0.01)}
          {num("Intervalo máximo (dias)", prefs.fsrs.maxInterval, 1, 36500, (n) => savePrefs({ fsrs: { ...prefs.fsrs, maxInterval: n } }))}
          {num("Questões novas por dia", prefs.limits.newPerDay, 0, 1000, (n) => savePrefs({ limits: { ...prefs.limits, newPerDay: n } }))}
          {num("Revisões por dia", prefs.limits.reviewsPerDay, 0, 5000, (n) => savePrefs({ limits: { ...prefs.limits, reviewsPerDay: n } }))}
          <Input label="Parâmetros FSRS (19 ou 21 números; vazio = padrão)" value={weights} onChange={(e) => setWeights(e.target.value)} />
          <Button variant="outline" onClick={() => {
            const w = weights.trim() ? weights.split(",").map(Number) : null;
            if (w && (![19, 21].includes(w.length) || w.some((n) => !Number.isFinite(n)))) return toast("Informe 19 ou 21 números separados por vírgula.");
            try { scheduler({ ...prefs.fsrs, weights: w }); savePrefs({ fsrs: { ...prefs.fsrs, weights: w } }); toast("Parâmetros salvos."); } catch (e) { fail(e); }
          }}>Salvar parâmetros</Button>
          <p className="text-xs text-muted">Mudanças valem para as próximas revisões. O histórico não é alterado.</p>
          <Link href="/calendar" className="underline text-sm text-primary">Consultar próximas revisões</Link>
        </>}
        {tab === "Notificações" && <>
          {([["enabled", "Ativar lembretes"], ["email", "Também por e-mail"], ["review", "Lembrar revisões pendentes"], ["goals", "Lembrar meta diária"]] as const).map(([k, l]) =>
            <Check key={k} label={l} checked={prefs.notify[k]} onChange={(e) => savePrefs({ notify: { ...prefs.notify, [k]: e.target.checked } })} />)}
          {num("Horário (0–23)", prefs.notify.hour, 0, 23, (n) => savePrefs({ notify: { ...prefs.notify, hour: Math.round(n) } }))}
          <fieldset><legend className="text-sm text-muted">Dias</legend><div className="flex flex-wrap gap-3">{["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d, i) =>
            <Check key={d} label={d} checked={prefs.notify.days.includes(i)} onChange={() => savePrefs({ notify: { ...prefs.notify, days: prefs.notify.days.includes(i) ? prefs.notify.days.filter((x) => x !== i) : [...prefs.notify.days, i] } })} />)}</div></fieldset>
          <p className="text-xs text-muted">O envio depende da tarefa agendada no servidor (ver README); e-mail exige uma chave do Resend.</p>
        </>}
        {tab === "Backup e dados" && <>
          <h2 className="font-medium">Backup completo (restaurável)</h2>
          <Button disabled={busy} onClick={() => task(async () => download(`backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(await createBackup()), "application/json"), "Backup gerado.")}>Baixar backup agora</Button>
          <Select label="Backup automático no servidor" value={prefs.autoBackup} onChange={(e) => savePrefs({ autoBackup: e.target.value as typeof prefs.autoBackup })}>
            <option value="off">Desativado</option><option value="daily">Diário</option><option value="weekly">Semanal</option></Select>
          <Select label="Modo de restauração" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}><option value="merge">Mesclar (adiciona o que falta)</option><option value="replace">Substituir tudo</option></Select>
          <Input label="Restaurar de um arquivo" type="file" accept=".json" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) task(async () => restore(await f.text()), ""); e.target.value = ""; }} />
          {history.data?.backups.map((b) => <div key={b.id} className="flex flex-wrap justify-between gap-2 text-sm items-center">
            <span>{new Date(b.created_at).toLocaleString("pt-BR")} · {Math.ceil(b.size / 1024)} KB</span>
            <Button variant="outline" disabled={busy} onClick={() => task(async () => {
              const r = await supabase().storage.from("backups").download(b.storage_path);
              if (r.error) throw new Error(r.error.message);
              await restore(await r.data.text());
            }, "")}>Restaurar</Button></div>)}
          <p className="text-xs text-muted">Backups automáticos guardam os dados; as imagens continuam no Storage. O download manual inclui as imagens.</p>
          <hr className="border-line" />
          <h2 className="font-medium">Exportar questões (não é backup)</h2>
          <div className="flex gap-2"><Button variant="outline" onClick={() => task(() => exportData("json"), "")}>JSON</Button><Button variant="outline" onClick={() => task(() => exportData("csv"), "")}>CSV</Button></div>
          <Link href="/import" className="underline text-sm text-primary">Importar questões</Link>
          <h2 className="font-medium">Registro de operações</h2>
          <ul className="text-xs text-muted">{history.data?.log.map((l) => <li key={l.id}>{new Date(l.created_at).toLocaleString("pt-BR")} — {l.action}</li>)}</ul>
        </>}
        {tab === "Personalização" && <>
          <h2 className="font-medium">Atalhos (clique no campo e pressione a tecla)</h2>
          {(Object.keys(KEYS) as (keyof typeof KEYS)[]).map((k) => <Input key={k} label={KEYS[k]} readOnly value={prefs.shortcuts[k] === " " ? "Espaço" : prefs.shortcuts[k]}
            onKeyDown={(e) => {
              if (["Tab", "Shift", "Escape", "Control", "Alt", "Meta"].includes(e.key)) return;
              e.preventDefault();
              if (Object.entries(prefs.shortcuts).some(([o, v]) => o !== k && v === e.key)) return toast("Tecla já usada em outro atalho.");
              savePrefs({ shortcuts: { ...prefs.shortcuts, [k]: e.key } });
            }} />)}
          <Button variant="outline" onClick={() => savePrefs({ shortcuts: DEFAULT_PREFS.shortcuts })}>Restaurar atalhos</Button>
          <Button variant="outline" onClick={() => savePrefs({ dashboard: structuredClone(DEFAULT_PREFS.dashboard) })}>Restaurar layout do painel</Button>
          <Link href="/subjects" className="underline text-sm text-primary">Configurações por matéria (ícone, limite e prioridade)</Link>
        </>}
      </Card></div>
    </div>
  );
}
