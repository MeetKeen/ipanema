import { logout } from "./actions";

export function LogoutButton({ returnTo = "/login", label = "Выйти" }: { returnTo?: string; label?: string }) {
  return (
    <form action={logout.bind(null, returnTo)}>
      <button className="underline">{label}</button>
    </form>
  );
}
