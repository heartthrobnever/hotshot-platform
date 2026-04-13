import type { Metadata } from "next";
import "./globals.css";
import "leaflet/dist/leaflet.css";
import { AuthProvider } from "@/components/auth/auth-context";
import { ThemeProvider } from "@/components/theme/theme-context";
import Navbar from "@/components/layout/navbar";
import ChatWidget from "@/components/chat/chat-widget";

export const metadata: Metadata = {
  title: "Hotshot Platform",
  description: "Direct freight marketplace connecting shippers with dispatchers and drivers",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased bg-gray-50 dark:bg-purple-950 min-h-screen transition-colors">
        <ThemeProvider>
          <AuthProvider>
            <Navbar />
            <main>{children}</main>
            <ChatWidget />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
