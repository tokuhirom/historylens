import { vi } from 'vitest';

// Minimal Chrome API mock for tests.
// The real `chrome` type comes from @types/chrome; the mock is cast so that
// production code keeps the accurate type information.
globalThis.chrome = {
  storage: {
    sync: {
      get: vi.fn(),
      set: vi.fn()
    },
    local: {
      get: vi.fn(),
      set: vi.fn()
    }
  },
  runtime: {
    sendMessage: vi.fn()
  }
} as unknown as typeof chrome;
