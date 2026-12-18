// Lint for the pages, the build, the checks and the tests: ESLint's and typescript-eslint's recommended rules, as
// field-kit uses. The vendored design files are checked against their SHA-256 instead (test/vendored.test.ts).
import js from '@eslint/js';
import ts from 'typescript-eslint';

export default ts.config({ ignores: ['dist/', 'node_modules/', '.checks/', 'src/vendor/'] }, js.configs.recommended, ...ts.configs.recommended);
