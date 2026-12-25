import type { Metadata, Viewport } from "next";
import { APP_NAME } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = { title: APP_NAME, description: "Sistema pessoal de estudos", robots: { index: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

// aplica tema e cor salvos antes da primeira pintura
const boot = `try{var p=JSON.parse(localStorage.getItem('look')||'{}');if(p.theme==='dark'||((p.theme||'system')==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: boot }} /></head>
      <body>{children}</body>
    </html>
  );
}
