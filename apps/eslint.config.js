import path from 'node:path';
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  js.configs.recommended,
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: path.resolve(import.meta.dirname, '..'),
      },
    },
    rules: { 'no-console': 'error' },
  },
  {
    files: ['apps/frontend/**/*.js'],
    languageOptions: { globals: globals.browser },
    rules: {
      // Leaving a property out with `{ skipped, ...rest }` is intended.
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
      // Use confirmAction() and toast() from the components.
      'no-alert': 'error',
      // Building HTML from strings is how XSS gets in. Use utils/dom.js instead.
      'no-restricted-properties': [
        'error',
        { property: 'innerHTML', message: 'Use el() from utils/dom.js.' },
        { property: 'outerHTML', message: 'Use el() from utils/dom.js.' },
        { property: 'insertAdjacentHTML', message: 'Use el() from utils/dom.js.' },
      ],
    },
  },
);
