import type { Metadata, Viewport } from "next";
import { AppHeader } from "@/components/AppHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: "GitKolay — GitHub'dan kolayca indirin",
  description:
    "GitHub'daki programları bulun ve cihazınıza uygun dosyayı tek tıkla indirin.",
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body className="bg-page font-sans text-ink antialiased">
        <div className="flex min-h-screen flex-col">
          <AppHeader />
          <div className="flex-1">{children}</div>
          <footer className="border-t border-line">
            <div className="mx-auto max-w-content px-4 py-6 text-sm text-muted sm:px-6 lg:px-8">
              <p>
                Dosyalar doğrudan GitHub&apos;dan iner. GitKolay, GitHub&apos;ın
                resmî sitesi değildir.
              </p>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
