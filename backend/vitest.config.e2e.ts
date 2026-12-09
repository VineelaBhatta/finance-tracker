import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/main.ts', 'src/migrations/**', 'src/**/*.spec.ts', 'src/data-source.ts'],
      reporter: ['text-summary', 'lcov'],
      // A floor just under today's numbers (95.6% lines, 73% branches): coverage can't quietly erode.
      thresholds: { lines: 90, functions: 90, statements: 88, branches: 65 },
    },
  },
});
