"use client";
import styles from "./AuthForm.module.scss";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";
import { responseError } from "@/app/providers";
import { Button, InlineNotification, Select, SelectItem, TextInput } from "@carbon/react";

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
      if (!result || result.error)
        throw new Error("Nem sikerült bejelentkezni. Ellenőrizd az adatokat.");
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
      setError(
        "Az OAuth szolgáltató nincs konfigurálva. Állítsd be a kliensazonosítót és a titkot a környezetben.",
      );
    }
  }

  return (
    <div className={styles.authWrap}>
      <section className={styles.authCard}>
        <span className={styles.eyebrow}>{isRegister ? "Új fiók" : "Üdv újra"}</span>
        <h1>{isRegister ? "Legyél ott." : "Jó újra látni."}</h1>
        <p>
          {isRegister
            ? "Hozz létre egy fiókot, és biztosítsd a helyed a következő kedvenc koncerteden."
            : "Lépj be, hogy elérd a jegyeidet és a foglalásaidat."}
        </p>
        <form className={styles.form} method="post" onSubmit={submit}>
          {isRegister && (
            <>
              <TextInput
                id="name"
                name="name"
                labelText="Teljes név"
                autoComplete="name"
                required
                minLength={2}
                maxLength={100}
              />
              <Select id="role" name="role" labelText="Fiók típusa" defaultValue="ROLE_USER">
                <SelectItem value="ROLE_USER" text="Jegyvásárló" />
                <SelectItem value="ROLE_PERFORMER" text="Előadó / fellépő" />
              </Select>
            </>
          )}
          <TextInput
            id="email"
            name="email"
            labelText="Email cím"
            type="email"
            autoComplete="email"
            required
          />
          <TextInput
            id="password"
            name="password"
            labelText="Jelszó"
            type="password"
            autoComplete={isRegister ? "new-password" : "current-password"}
            required
            minLength={isRegister ? 8 : 1}
          />
          {error && (
            <InlineNotification
              kind="error"
              lowContrast
              hideCloseButton
              title="Nem sikerült"
              subtitle={error}
            />
          )}
          <Button type="submit" disabled={busy}>
            {busy ? "Folyamatban…" : isRegister ? "Fiók létrehozása" : "Belépés"}
          </Button>
        </form>
        <div className={styles.divider}>vagy folytatás ezzel</div>
        <div className={styles.authProviders}>
          <Button type="button" kind="tertiary" onClick={() => social("google")}>
            Folytatás Google-fiókkal
          </Button>
          <Button type="button" kind="tertiary" onClick={() => social("facebook")}>
            Folytatás Facebook-fiókkal
          </Button>
        </div>
        <p className={styles.notice}>
          {isRegister ? (
            <>
              Már van fiókod?{" "}
              <Link className={styles.textLink} href="/login">
                Belépés
              </Link>
            </>
          ) : (
            <>
              Még nincs fiókod?{" "}
              <Link className={styles.textLink} href="/register">
                Regisztráció
              </Link>
            </>
          )}
        </p>
      </section>
    </div>
  );
}
