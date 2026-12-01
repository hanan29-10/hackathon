import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Pin the process timezone so tests prove the engine never depends on the host TZ.
    env: {
      TZ: 'Pacific/Kiritimati',
      DATABASE_URL: 'postgresql://user:password@localhost:5432/taskflow_test',
    },
  },
});
