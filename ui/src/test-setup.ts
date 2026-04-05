// Test setup: restore jsdom's localStorage when Node.js 25+ exposes a global
// localStorage that lacks .clear() (requires --localstorage-file). vitest's
// populateGlobal does not include "localStorage" in its override key list so
// the jsdom localStorage instance is shadowed by Node's stub.
if (typeof window !== "undefined" && typeof window.localStorage?.clear !== "function") {
  const storage = new Map<string, string>();
  Object.defineProperty(window, "localStorage", {
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, String(value));
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
      clear: () => {
        storage.clear();
      },
      get length() {
        return storage.size;
      },
      key: (index: number) => {
        return Array.from(storage.keys())[index] ?? null;
      },
    },
    configurable: true,
    writable: true,
  });
}
