// ESLint for the backend (KAN-96). Rules follow CONVENTIONS.md; run with `npm run lint`.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'prisma/**', 'uploads/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts'],
    rules: {
      // CONVENTIONS.md §5: no `any` — use `unknown` and check it.
      '@typescript-eslint/no-explicit-any': 'error',
      // Unused code is noise; an intentionally unused argument starts with `_`.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // `===` everywhere; `!= null` is allowed as the short «null or undefined» check.
      eqeqeq: ['error', 'smart'],
      // Logs go through Nest's Logger, so they have a context and a level.
      'no-console': 'error',
      'prefer-const': 'error',
    },
  },
);
