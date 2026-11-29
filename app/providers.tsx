"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { SessionProvider, useSession } from "next-auth/react";

type ApiContextValue = {
  token: string | null;
  ready: boolean;
  request: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
};

const ApiContext = createContext<ApiContextValue | null>(null);

function ApiTokenProvider({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const [token, setToken] = useState<string | null>(null);
  const [tokenReady, setTokenReady] = useState(false);

  useEffect(() => {
    let active = true;
    if (status === "loading") return;
    if (status === "unauthenticated") {
      setToken(null);
      setTokenReady(true);
      return;
    }

    setTokenReady(false);
    fetch("/api/v1/auth/token", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not create an API access token.");
        const body = await response.json();
        if (active) setToken(body.accessToken);
      })
      .catch((error: unknown) => {
        console.error("API authentication bridge failed:", error);
        if (active) setToken(null);
      })
      .finally(() => {
        if (active) setTokenReady(true);
      });

    return () => {
      active = false;
    };
  }, [status]);

  const request = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const requestHeaders = new Headers(init.headers);
      if (token) requestHeaders.set("Authorization", `Bearer ${token}`);
      const response = await fetch(input, { ...init, headers: requestHeaders });
      if (response.status !== 401 || !token) return response;

      const refreshed = await fetch("/api/v1/auth/token", { cache: "no-store" });
      if (!refreshed.ok) return response;
      const tokenBody = await refreshed.json();
      setToken(tokenBody.accessToken);
      requestHeaders.set("Authorization", `Bearer ${tokenBody.accessToken}`);
      return fetch(input, { ...init, headers: requestHeaders });
    },
    [token],
  );

  const value = useMemo(
    () => ({
      token,
      ready: status !== "loading" && tokenReady,
      request,
    }),
    [request, status, token, tokenReady],
  );

  return <ApiContext.Provider value={value}>{children}</ApiContext.Provider>;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <ApiTokenProvider>{children}</ApiTokenProvider>
    </SessionProvider>
  );
}

export function useApi() {
  const value = useContext(ApiContext);
  if (!value) throw new Error("useApi must be used within Providers.");
  return value;
}

export async function responseError(response: Response): Promise<string> {
  try {
    const problem = await response.json();
    return problem.detail || problem.title || `Request failed (${response.status}).`;
  } catch {
    return `Request failed (${response.status}).`;
  }
}
