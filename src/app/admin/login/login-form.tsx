"use client";

import { useState } from "react";
import { CODE_LENGTH } from "@/lib/auth/code-length";

const inputClass =
  "w-full rounded-md border border-neutral-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-neutral-500";

const ERRORS: Record<number, string> = {
  429: "Trop de demandes. Réessayez dans une heure.",
  502: "L'envoi du code a échoué. Réessayez.",
};

// `withPassword` : mot de passe partagé, sur un seul écran. Sinon, code par email.
export function LoginForm({ withPassword }: { withPassword: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        withPassword ? { email, password } : step === "email" ? { email } : { email, code }
      ),
    }).catch(() => null);
    if (res?.ok && (withPassword || step === "code")) {
      window.location.href = "/admin";
      return;
    }
    setBusy(false);
    if (res?.ok) setStep("code");
    else if (res?.status === 401) {
      setError(
        withPassword
          ? "Email non autorisé ou mot de passe incorrect."
          : step === "email"
            ? "Email non autorisé."
            : "Code invalide ou expiré."
      );
    } else setError(ERRORS[res?.status ?? 0] ?? "Connexion impossible. Réessayez.");
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-16">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo.png" alt="Minah" className="h-6 w-auto self-start" />
      <h1 className="mt-6 text-xl font-semibold tracking-tight">Admin</h1>
      <p className="mt-1 text-sm text-neutral-500">
        {withPassword
          ? "Accès réservé à l'équipe Minah."
          : step === "email"
          ? "Accès réservé à l'équipe Minah. Un code vous est envoyé par email."
          : `Code à ${CODE_LENGTH} chiffres envoyé à ${email}.`}
      </p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        {step === "email" ? (
          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
              autoComplete="email"
            />
          </div>
        ) : (
          <div>
            <label htmlFor="code" className="mb-1 block text-sm font-medium">
              Code
            </label>
            <input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={CODE_LENGTH}
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className={`${inputClass} text-center text-lg tracking-[6px]`}
            />
          </div>
        )}
        {withPassword && (
          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium">
              Mot de passe
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
              autoComplete="current-password"
            />
          </div>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-md bg-marsala py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {step === "email" && !withPassword
            ? busy
              ? "Envoi…"
              : "Recevoir le code"
            : busy
              ? "Connexion…"
              : "Se connecter"}
        </button>
        {step === "code" && (
          <button
            type="button"
            onClick={() => {
              setStep("email");
              setCode("");
              setError(null);
            }}
            className="w-full text-center text-xs text-neutral-500 hover:underline"
          >
            ← Modifier l&apos;email ou redemander un code
          </button>
        )}
      </form>
    </main>
  );
}
