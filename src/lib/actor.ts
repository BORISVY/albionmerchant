// Nome do usuário da sessão atual do navegador (sem React, pode ser usado em qualquer módulo).
const STORAGE_KEY = "albion-merchant.actor";
let currentActor: string | null = null;

export function readActor(): string | null {
  if (typeof window === "undefined") return currentActor;
  const stored = window.sessionStorage.getItem(STORAGE_KEY);
  currentActor = stored && stored.trim() ? stored.trim() : null;
  return currentActor;
}

export function storeActor(name: string) {
  currentActor = name;
  if (typeof window !== "undefined") window.sessionStorage.setItem(STORAGE_KEY, name);
}

export function clearActor() {
  currentActor = null;
  if (typeof window !== "undefined") window.sessionStorage.removeItem(STORAGE_KEY);
}
