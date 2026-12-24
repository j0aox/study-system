"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const field = "w-full rounded-lg border border-line bg-card px-3 py-2 text-sm min-h-10 transition hover:border-muted/50 focus:border-primary disabled:opacity-50 placeholder:text-muted/70";

export function Button({ variant = "primary", className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "outline" | "ghost" | "danger" }) {
  return <button {...p} className={cx(
    "inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium min-h-10 transition disabled:opacity-50 disabled:cursor-not-allowed",
    variant === "primary" && "bg-primary text-white hover:brightness-110 active:brightness-95",
    variant === "outline" && "border border-line bg-card hover:bg-subtle",
    variant === "ghost" && "text-muted hover:bg-subtle hover:text-fg",
    variant === "danger" && "bg-red-600 text-white hover:bg-red-700",
    className)} />;
}

function Labeled({ label, children }: { label?: string; children: React.ReactNode }) {
  return label ? <label className="block text-sm space-y-1"><span className="text-muted">{label}</span>{children}</label> : <>{children}</>;
}
export const Input = ({ label, className, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) =>
  <Labeled label={label}><input aria-label={label ? undefined : p.placeholder} {...p} className={cx(field, className)} /></Labeled>;
export const Textarea = ({ label, className, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) =>
  <Labeled label={label}><textarea rows={3} {...p} className={cx(field, className)} /></Labeled>;
export const Select = ({ label, className, ...p }: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) =>
  <Labeled label={label}><select {...p} className={cx(field, className)} /></Labeled>;
export const Check = ({ label, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) =>
  <label className="flex items-center gap-2 text-sm min-h-8"><input type="checkbox" {...p} className="size-4 accent-(--primary)" />{label}</label>;

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) =>
  <div {...p} className={cx("card border border-line bg-card p-5 shadow-(--shadow)", className)} />;
const SUBS: Record<string, string> = {
  "Meu dia": "O que revisar hoje e como montar sua sessão.", "Simulados": "Monte uma prova e compare seus resultados.",
  "Matérias": "Organize matérias e assuntos.", "Biblioteca": "Todas as suas questões em um só lugar.",
  "Importar do NotebookLM": "Traga questões em JSON ou CSV.", "Estatísticas": "Como seu desempenho evolui.",
  "Caderno de erros": "Volte ao que ainda não firmou.", "Metas": "Ritmo, sequência e conquistas.", "Configurações": "Conta, aparência e estudo.",
};
export const Title = ({ children, actions, sub }: { children: React.ReactNode; actions?: React.ReactNode; sub?: React.ReactNode }) =>
  <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
    <div><h1 className="text-[1.75rem] font-bold tracking-tight">{children}</h1>{(sub ?? SUBS[String(children)]) && <p className="text-sm text-muted mt-1">{sub ?? SUBS[String(children)]}</p>}</div>
    <div className="flex flex-wrap gap-2">{actions}</div></div>;
const TONES = ["border-primary/20 bg-primary", "border-success/20 bg-success", "border-warning/20 bg-warning", "border-danger/20 bg-danger", "border-muted/20 bg-muted"];
/** Indicadores: um cartão por métrica. */
export const Stats = ({ items, className }: { items: (readonly [string, React.ReactNode])[]; className?: string }) =>
  <dl className={cx("grid gap-3", className)}>
    {items.map(([label, value]) => <Card key={label} className="last:odd:max-sm:col-span-2">
      <span aria-hidden className={cx("block h-1 w-8 rounded-full mb-4", TONES[items.findIndex((x) => x[0] === label) % TONES.length])} /><dt className="eyebrow">{label}</dt><dd className="text-3xl font-semibold tracking-tight tabular-nums mt-2">{value}</dd></Card>)}
  </dl>;
export const Empty = ({ title, children }: { title: string; children?: React.ReactNode }) =>
  <Card className="border-dashed text-center py-14 space-y-3"><p className="font-medium">{title}</p><div className="text-sm text-muted flex flex-wrap justify-center gap-2">{children}</div></Card>;
export const Loading = () => <p role="status" className="text-sm text-muted p-6 animate-pulse">Carregando…</p>;
export const Badge = ({ children, color }: { children: React.ReactNode; color?: string }) =>
  <span className="inline-flex items-center gap-1 rounded-md bg-subtle px-2 py-1 text-xs font-medium text-muted">
    {color && <span className="size-2 rounded-full" style={{ background: color }} />}{children}</span>;
export const Bar = ({ value, max, label }: { value: number; max: number; label: string }) =>
  <div><div className="flex justify-between text-sm mb-1"><span>{label}</span><span className="text-muted">{value}/{max}</span></div>
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemax={max} className="h-2 rounded-full bg-line overflow-hidden">
      <div className="h-full bg-primary transition-all" style={{ width: `${Math.min(100, max ? (100 * value) / max : 0)}%` }} /></div></div>;

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title}
      className="w-[min(36rem,calc(100vw-2rem))] max-h-[85dvh] rounded-2xl border border-line bg-card text-fg p-6 shadow-2xl">
      <div className="flex justify-between items-center mb-4"><h2 className="font-semibold">{title}</h2>
        <Button variant="ghost" aria-label="Fechar" onClick={onClose}><X size={16} /></Button></div>
      {children}
    </dialog>
  );
}

/** Medidor semicircular. */
export const Gauge = ({ value, max, label, className }: { value: number; max: number; label: string; className?: string }) => {
  const p = max ? Math.min(100, Math.round((100 * value) / max)) : 0;
  return <figure className={cx("w-44 mx-auto text-center", className)}>
    <svg viewBox="0 0 120 68" role="img" aria-label={`${label}: ${p}%`}>
      <path d="M10 62a50 50 0 0 1 100 0" fill="none" stroke="currentColor" strokeOpacity=".18" strokeWidth="10" strokeLinecap="round" />
      {p > 0 && <path className="gauge" d="M10 62a50 50 0 0 1 100 0" fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" pathLength={100} strokeDasharray={`${p} 100`} />}
      <circle cx={60 - 50 * Math.cos((Math.PI * p) / 100)} cy={62 - 50 * Math.sin((Math.PI * p) / 100)} r="6" fill="#fff" stroke="currentColor" strokeWidth="3.5" />
      <text x="60" y="60" textAnchor="middle" fill="currentColor" fontSize="22" fontWeight="700">{p}%</text></svg>
    <figcaption className="text-xs opacity-80 mt-1">{label}</figcaption></figure>;
};
