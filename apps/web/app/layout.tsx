import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";
import { auth } from "@/auth";
import { ApolloClientProvider } from "@/lib/apollo-provider";
import { ThemeProvider } from "@/components/common/ThemeProvider";
import { SessionProvider } from "next-auth/react";
import jwt from "jsonwebtoken";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAFAF8" },
    { media: "(prefers-color-scheme: dark)", color: "#0E0F11" },
  ],
};

export const metadata: Metadata = {
  title: { default: "Social", template: "%s · Social" },
  description: "A thoughtful social network for real conversations, stories, and communities.",
};

const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('social-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var theme = (stored === 'light' || stored === 'dark') ? stored : (prefersDark ? 'dark' : 'light');
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    }
  } catch (e) {}
})();
`;

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await auth();

  // Sign a short-lived JWT for the GraphQL API (same JWT_SECRET as the API).
  // This runs server-side on every request, so the token is always fresh.
  let apiToken: string | null = null;
  const userId = (session?.user as { _id?: string } | undefined)?._id;
  const email = session?.user?.email ?? undefined;
  if (userId && process.env.JWT_SECRET) {
    apiToken = jwt.sign(
      { userId, ...(email && { email }) },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );
  }

  return (
    <html lang="en" suppressHydrationWarning className={cn("font-sans", geist.variable)}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased">
        <ThemeProvider>
          <SessionProvider session={session}>
            <ApolloClientProvider token={apiToken}>
              {children}
            </ApolloClientProvider>
          </SessionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
