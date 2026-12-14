// localStorage that cannot throw. Some in-app browsers and privacy modes block
// storage outright or refuse writes; without this a single read at boot blanks
// the game. Anything that could not be persisted is kept in memory for the
// visit, so the session still behaves normally.
const memory = new Map<string, string>();

export const storage = {
  getItem(key: string): string | null {
    const held = memory.get(key);
    if (held !== undefined) return held;
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },

  setItem(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
      memory.delete(key);
    } catch {
      memory.set(key, value);
    }
  },

  removeItem(key: string): void {
    memory.delete(key);
    try {
      localStorage.removeItem(key);
    } catch {
      // Nothing was persisted, so there is nothing to remove.
    }
  },
};
