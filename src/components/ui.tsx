"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const field = "w-full rounded-lg border border-line bg-card px-3 py-2 text-sm min-h-10 transition hover:border-muted/50 focus:border-primary disabled:opacity-50 placeholder:text-muted/70";

type Variant = "primary" | "outline" | "ghost" | "danger";
/** Aparência de botão, também usada em links que agem como botão. */
export const button = (variant: Variant = "primary", className?: string) => cx(
  "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium min-h-10 transition disabled:opacity-50 disabled:cursor-not-allowed",
  variant === "primary" && "bg-primary text-on-primary hover:brightness-110 active:brightness-95",
  variant === "outline" && "border border-line hover:bg-subtle",
  variant === "ghost" && "text-muted hover:bg-subtle hover:text-fg",
  variant === "danger" && "bg-danger text-on-danger hover:brightness-110",
  className);
export function Button({ variant, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button {...p} className={button(variant, className)} />;
}

/** Filtro ou aba em pílulas. */
export const Segmented = <T extends string>({ label, value, onChange, options, className }: { label: string; value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; className?: string }) =>
  <div role="group" aria-label={label} className={cx("flex flex-wrap w-fit max-w-full gap-1 rounded-3xl bg-card p-1 border border-(--card-line)", className)}>
    {options.map(([v, text]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
      className={cx("whitespace-nowrap rounded-full px-4 min-h-9 text-sm transition", value === v ? "bg-primary text-on-primary font-medium" : "text-muted hover:text-fg")}>{text}</button>)}
  </div>;

/** Barra de progresso. */
export const Progress = ({ percent, label, color }: { percent: number; label: string; color?: string }) =>
  <div role="progressbar" aria-label={label} aria-valuenow={percent} className="h-2 rounded-full bg-subtle overflow-hidden">
    <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(100, percent)}%`, background: color }} /></div>;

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
    <div><h1 className={SUBS[String(children)] ? "sr-only" : "text-xl font-bold"}>{children}</h1>{sub && <p className="text-sm text-muted mt-1">{sub}</p>}</div>
    <div className="flex flex-wrap gap-2">{actions}</div></div>;
/** Indicadores: uma faixa única com as métricas da tela. */
export const Stats = ({ items, className }: { items: (readonly [string, React.ReactNode])[]; className?: string }) =>
  <Card className="mb-4 !py-4">
    <dl className={cx("grid gap-4", className ?? "grid-cols-2 sm:grid-cols-4")}>
      {items.map(([label, value]) => <div key={label} className="min-w-0 break-words">
        <dt className="eyebrow">{label}</dt><dd className="text-xl font-semibold tracking-tight tabular-nums">{value}</dd></div>)}
    </dl>
  </Card>;
export const Empty = ({ title, children }: { title: string; children?: React.ReactNode }) =>
  <Card className="border-dashed text-center py-14 space-y-3"><p className="font-medium">{title}</p><div className="text-sm text-muted flex flex-wrap justify-center gap-2">{children}</div></Card>;
export const Loading = () => <p role="status" className="text-sm text-muted p-6 animate-pulse">Carregando…</p>;
export const Badge = ({ children, color }: { children: React.ReactNode; color?: string }) =>
  <span className="inline-flex items-center gap-1 rounded-full bg-subtle px-2.5 py-1 text-xs font-medium text-muted">
    {color && <span className="size-2 rounded-full" style={{ background: color }} />}{children}</span>;
export const Bar = ({ value, max, label }: { value: number; max: number; label: string }) =>
  <div><div className="flex justify-between text-sm mb-1"><span>{label}</span><span className="text-muted">{value}/{max}</span></div>
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemax={max} className="h-2 rounded-full bg-subtle overflow-hidden">
      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(100, max ? (100 * value) / max : 0)}%` }} /></div></div>;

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
      <circle cx={60 - 50 * Math.cos((Math.PI * p) / 100)} cy={62 - 50 * Math.sin((Math.PI * p) / 100)} r="6" fill="var(--card)" stroke="currentColor" strokeWidth="3.5" />
      <text x="60" y="60" textAnchor="middle" fill="currentColor" fontSize="22" fontWeight="700">{p}%</text></svg>
    <figcaption className="text-xs opacity-80 mt-1">{label}</figcaption></figure>;
};


/** Cabeçalho consistente para páginas internas. */
export function PageHeader({ eyebrow, title, description, actions }: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return <header className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
      <h2 className="text-2xl md:text-3xl font-semibold tracking-tight">{title}</h2>
      {description && <p className="mt-1.5 max-w-2xl text-sm text-muted">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </header>;
}

/** Métrica compacta: valor em destaque e contexto sempre visível. */
export function MetricCard({ label, value, detail, icon: Icon }: {
  label: string;
  value: React.ReactNode;
  detail: React.ReactNode;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
}) {
  return <Card className="!p-4 md:!p-5">
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs font-medium text-muted">{label}</span>
      {Icon && <Icon size={17} className="text-muted" aria-hidden />}
    </div>
    <p className="mt-3 text-2xl md:text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
    <p className="mt-1 text-xs text-muted">{detail}</p>
  </Card>;
}
