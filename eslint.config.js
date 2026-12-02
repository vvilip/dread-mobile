const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettier = require('eslint-config-prettier');

module.exports = defineConfig([
  expoConfig,
  prettier,
  {
    ignores: [
      'dist/*',
      '.expo/*',
      'ios/*',
      'android/*',
      'node_modules/*',
      'src/components/reader/pdfViewerHtml.generated.ts',
      'scripts/pdf-viewer/*',
    ],
  },
]);
