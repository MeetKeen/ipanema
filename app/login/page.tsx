import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.calendar ? "/admin" : "/my");

  return (
    <main className="mx-auto max-w-xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Вход</h1>
      <LoginForm />
      <p className="text-sm">
        Нет аккаунта администратора?{" "}
        <Link href="/" className="underline">
          Зарегистрироваться
        </Link>
      </p>
    </main>
  );
}
