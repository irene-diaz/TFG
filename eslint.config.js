const globals = require('globals');

module.exports = [
  {
    ignores: ['node_modules/**', 'public/src/**'],
  },
  {
    files: ['src/**/*.js', 'scripts/**/*.js', 'test/api.test.js', 'eslint.config.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: globals.node,
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-redeclare': 'error',
    },
  },
  {
    files: ['public/js/**/*.js', 'test/domain.test.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node, bootstrap: 'readonly', AOS: 'readonly' },
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-redeclare': 'error',
    },
  },
];
