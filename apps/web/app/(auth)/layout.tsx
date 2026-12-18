import { redirect } from "next/navigation";
import { auth } from "@/auth";

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (session) {
    redirect("/feed");
  }

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: "var(--color-surface)", color: "var(--color-text-primary)" }}
    >
      {children}
    </div>
  );
}
