import '@testing-library/jest-dom/vitest';

Object.assign(globalThis, {
  chrome: {
    runtime: {
      openOptionsPage: () => undefined,
    },
    storage: {
      local: {
        get: async () => ({}),
        set: async () => undefined,
        remove: async () => undefined,
      },
      onChanged: {
        addListener: () => undefined,
        removeListener: () => undefined,
      },
    },
  },
});
