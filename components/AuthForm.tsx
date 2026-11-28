"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";
import { responseError } from "@/app/providers";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const isRegister = mode === "register";
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      if (isRegister) {
        const response = await fetch("/api/v1/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.get("name"),
            email: form.get("email"),
            password: form.get("password"),
            role: form.get("role"),
          }),
        });
        if (!response.ok) throw new Error(await responseError(response));
      }

      const result = await signIn("credentials", {
        email: form.get("email"),
        password: form.get("password"),
        redirect: false,
      });
      if (!result || result.error) throw new Error("Nem sikerült bejelentkezni. Ellenőrizd az adatokat.");
      router.push("/");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Nem sikerült a művelet.");
    } finally {
      setBusy(false);
    }
  }

  async function social(provider: "google" | "facebook") {
    setError("");
    try {
      await signIn(provider, { callbackUrl: "/" });
    } catch {
      setError("Az OAuth szolgáltató nincs konfigurálva. Állítsd be a kliensazonosítót és a titkot a környezetben.");
    }
  }

  return (
    <div className="auth-wrap">
      <section className="auth-card">
        <span className="eyebrow">{isRegister ? "Új fiók" : "Üdv újra"}</span>
        <h1>{isRegister ? "Legyél ott." : "Jó újra látni."}</h1>
        <p>{isRegister ? "Hozz létre egy fiókot, és biztosítsd a helyed a következő kedvenc koncerteden." : "Lépj be, hogy elérd a jegyeidet és a foglalásaidat."}</p>
        <form className="form" onSubmit={submit}>
          {isRegister && (
            <>
              <div className="field"><label htmlFor="name">Teljes név</label><input id="name" name="name" autoComplete="name" required minLength={2} maxLength={100} /></div>
              <div className="field">
                <label htmlFor="role">Fiók típusa</label>
                <select id="role" name="role" defaultValue="ROLE_USER">
                  <option value="ROLE_USER">Jegyvásárló</option>
                  <option value="ROLE_PERFORMER">Előadó / fellépő</option>
                </select>
              </div>
            </>
          )}
          <div className="field"><label htmlFor="email">Email cím</label><input id="email" name="email" type="email" autoComplete="email" required /></div>
          <div className="field"><label htmlFor="password">Jelszó</label><input id="password" name="password" type="password" autoComplete={isRegister ? "new-password" : "current-password"} required minLength={isRegister ? 8 : 1} /></div>
          {error && <div className="message error" role="alert">{error}</div>}
          <button className="button" disabled={busy}>{busy ? "Folyamatban…" : isRegister ? "Fiók létrehozása" : "Belépés"}</button>
        </form>
        <div className="divider">vagy folytatás ezzel</div>
        <div className="auth-providers">
          <button className="button secondary" onClick={() => social("google")}>Google-fiók</button>
          <button className="button secondary" onClick={() => social("facebook")}>Facebook-fiók</button>
        </div>
        <p className="notice">
          {isRegister ? <>Már van fiókod? <Link className="text-link" href="/login">Belépés</Link></> : <>Még nincs fiókod? <Link className="text-link" href="/register">Regisztráció</Link></>}
        </p>
      </section>
    </div>
  );
}
