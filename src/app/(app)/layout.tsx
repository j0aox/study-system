import { AppProvider } from "@/components/app";
import { Shell } from "@/components/shell";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AppProvider><Shell>{children}</Shell></AppProvider>;
}
