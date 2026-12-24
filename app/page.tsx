import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LogoutButton } from "./logout-button";
import { RegisterForm } from "./register-form";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (user?.calendar) redirect("/admin");

  return (
    <main className="mx-auto max-w-xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Онлайн-запись: регистрация администратора</h1>
      {user && (
        <div className="flex gap-2 text-sm">
          <span>
            Вы вошли как {user.firstName} {user.lastName}.
          </span>
          <LogoutButton returnTo="/" />
        </div>
      )}
      <RegisterForm />
      <p className="text-sm">
        Уже зарегистрированы?{" "}
        <Link href="/login" className="underline">
          Войти
        </Link>
      </p>
    </main>
  );
}
