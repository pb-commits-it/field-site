// Lint for the pages, the build, the checks and the tests: ESLint's and typescript-eslint's recommended rules, as
// field-kit uses. The vendored design files are checked against their SHA-256 instead (test/vendored.test.ts), and
// scripts/verify-clearance.mjs is installed byte for byte from field-kit's CI profile, which checks it there.
import js from '@eslint/js';
import ts from 'typescript-eslint';

export default ts.config({ ignores: ['dist/', 'node_modules/', '.checks/', 'src/vendor/', 'scripts/verify-clearance.mjs'] }, js.configs.recommended, ...ts.configs.recommended);
