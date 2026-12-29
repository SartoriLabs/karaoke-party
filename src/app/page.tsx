import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function Home() {
  return (
    <main className="relative flex flex-1 flex-col items-center justify-center gap-8 p-8 text-center">
      <ThemeToggle className="absolute right-4 top-4" />
      <h1 className="text-5xl font-black tracking-tight">
        <span className="text-primary dark:text-accent-text">Karaoke</span>{" "}
        <span className="text-pink">Party</span> 🎤
      </h1>
      <p className="max-w-md text-lg text-muted">
        Abra esta página na TV, crie uma sala e a galera entra pelo QR code para pedir músicas,
        reagir e dar notas.
      </p>
      <Link
        href="/admin"
        className="rounded-xl bg-primary px-6 py-3 font-semibold text-snow transition hover:bg-primary-dark"
      >
        Abrir na TV
      </Link>
      <p className="text-sm text-muted">Convidado? Escaneie o QR code que está na TV.</p>
    </main>
  );
}
