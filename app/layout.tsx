import type { Metadata } from "next";
import "@fontsource-variable/instrument-sans";
import "@fontsource/alata/400.css";
import "@fontsource-variable/spline-sans-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "RSVP | Inimigos da Bebida",
  description: "Confirme sua presença no encontro dos Inimigos da Bebida em Itaguaí.",
  robots: { index: false, follow: false },
  icons: { icon: "/inimigos_da_bebida.jpg" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
