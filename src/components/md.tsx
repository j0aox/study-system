"use client";
import { useEffect, useMemo, useRef } from "react";
import { renderMarkdown } from "@/lib/markdown";
import { supabase } from "@/lib/supabase/client";

export function Md({ text, cloze = "show", className = "" }: { text: string; cloze?: "hide" | "show"; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const html = useMemo(() => renderMarkdown(text, cloze), [text, cloze]);
  useEffect(() => {
    ref.current?.querySelectorAll<HTMLImageElement>("img[data-storage]").forEach(async (img) => {
      const { data } = await supabase().storage.from("media").createSignedUrl(img.dataset.storage!, 3600);
      if (data) img.src = data.signedUrl;
    });
  }, [html]);
  return <div ref={ref} className={`md break-words ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
