/** Vraag de browser de opslag niet op te ruimen (Safari wist anders na een tijd ongebruikt). */
export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}

export async function storageStatus(): Promise<{ persisted: boolean; usedMB?: number }> {
  const persisted = (await navigator.storage?.persisted?.()) ?? false;
  const est = await navigator.storage?.estimate?.();
  return { persisted, usedMB: est?.usage !== undefined ? est.usage / 1024 / 1024 : undefined };
}
