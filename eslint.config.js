import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'storage', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
    rules: { 'no-console': 'error' },
  },
  {
    files: ['frontend/**/*.js'],
    languageOptions: { globals: globals.browser },
    rules: {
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
