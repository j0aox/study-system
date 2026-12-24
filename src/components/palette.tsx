"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Modal } from "./ui";

/** Busca rápida (Ctrl+K ou ⌘K): telas, matérias e questões. */
export function Palette({ items }: { items: (readonly [string, string])[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const router = useRouter();
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setQ(""); setOpen(true); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  if (!open) return null;
  const go = (href: string) => { setOpen(false); router.push(href); };
  const found = items.filter((i) => i[1].toLowerCase().includes(q.toLowerCase()));
  const all = q ? [...found, [`/library?q=${encodeURIComponent(q)}`, `Buscar “${q}” nas questões`] as const] : found;
  return <Modal title="Ir para" onClose={() => setOpen(false)}>
    <form onSubmit={(e) => { e.preventDefault(); if (all[0]) go(all[0][0]); }}>
      <input autoFocus aria-label="Buscar tela, matéria ou questão" placeholder="Tela, matéria ou questão" value={q} onChange={(e) => setQ(e.target.value)} className="w-full border border-line bg-subtle px-3 min-h-11 text-sm" />
    </form>
    <ul className="mt-3 max-h-72 overflow-y-auto">{all.map(([href, label]) => <li key={href + label}>
      <button onClick={() => go(href)} className="w-full text-left rounded-lg px-3 py-2 text-sm hover:bg-subtle">{label}</button></li>)}</ul>
  </Modal>;
}
