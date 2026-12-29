function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

/**
 * Gives each order submission its own ID. Retrying the same content after a failure keeps the ID, so the
 * server returns the order it already saved. A new order with identical items gets a new ID.
 */
export function createRequestIds() {
  let content = '';
  let id = '';
  return {
    idFor(payload: unknown): string {
      const next = JSON.stringify(payload);
      if (!id || next !== content) {
        content = next;
        id = newId();
      }
      return id;
    },
    done() {
      content = '';
      id = '';
    },
  };
}
