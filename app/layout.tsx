import type { Metadata } from "next";
import "./globals.css";
import { Geist } from "next/font/google";

const geist = Geist({ subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: "ePrezent | Portal Universitar",
  description: "O platformă digitală pentru gestionarea prezențelor academice.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className={geist.className}>{children}</body>
    </html>
  );
}
