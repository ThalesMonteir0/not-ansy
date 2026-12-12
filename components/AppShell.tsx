"use client";

import { usePathname } from "next/navigation";
import Nav from "@/components/Nav";

// Menu lateral + conteúdo. A tela de login não tem menu, então não reserva espaço.
export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const bare = path.startsWith("/login");
  return (
    <>
      <Nav />
      <div className={bare ? "" : "md:pl-[var(--sidebar)]"}>{children}</div>
    </>
  );
}
