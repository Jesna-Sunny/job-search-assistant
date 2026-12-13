"use client";

import { useSyncExternalStore } from "react";

/**
 * Where the user's GitHub token lives. By default only in this browser tab
 * (sessionStorage: gone when the tab closes). "Remember" keeps it in this
 * browser's localStorage. It's never stored in backups, the database or sent
 * to this app's server.
 */
const KEY = "github-token";
const LOGIN_KEY = "github-login";
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export interface GitHubConnection {
  token: string;
  login: string;
  remembered: boolean;
}

let cache: { raw: string; value: GitHubConnection | null } | null = null;

function read(): GitHubConnection | null {
  if (typeof window === "undefined") return null;
  const s = sessionStorage.getItem(KEY), l = localStorage.getItem(KEY);
  const token = s ?? l;
  const login = sessionStorage.getItem(LOGIN_KEY) ?? localStorage.getItem(LOGIN_KEY) ?? "";
  const raw = `${token}|${login}|${!!l}`;
  if (cache?.raw === raw) return cache.value;
  cache = { raw, value: token ? { token, login, remembered: !s && !!l } : null };
  return cache.value;
}

export function saveConnection(token: string, login: string, remember: boolean) {
  clearConnection(false);
  const store = remember ? localStorage : sessionStorage;
  store.setItem(KEY, token);
  store.setItem(LOGIN_KEY, login);
  emit();
}

export function clearConnection(notify = true) {
  for (const s of [sessionStorage, localStorage]) {
    s.removeItem(KEY);
    s.removeItem(LOGIN_KEY);
  }
  if (notify) emit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === LOGIN_KEY) l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

/** undefined while rendering on the server, null when not connected. */
export function useGitHubConnection(): GitHubConnection | null | undefined {
  return useSyncExternalStore(subscribe, read, () => undefined);
}
