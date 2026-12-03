import js from '@eslint/js'
import globals from 'globals'
import vue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'

export default [
  { ignores: ['dist/**', 'node_modules/**', 'playwright-report/**', 'test-results/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...vue.configs['flat/essential'],
  { files: ['**/*.vue'], languageOptions: { parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.vue'] } },
    rules: { 'vue/multi-word-component-names': 'off' } },
  { files: ['src/**/*.{js,ts,vue}'], languageOptions: { globals: { ...globals.browser, ...globals.serviceworker } } },
  { files: ['**/*.config.{js,ts}', 'tests/**/*.ts'], languageOptions: { globals: globals.node } },
]
