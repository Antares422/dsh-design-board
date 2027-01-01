import tseslint from 'typescript-eslint'

export default [{
  files: ['src/**/*.{ts,tsx}'],
  languageOptions: { parser: tseslint.parser },
  plugins: { '@typescript-eslint': tseslint.plugin },
  rules: {
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/ban-ts-comment': ['error', { 'ts-expect-error': true, 'ts-check': true }],
    'no-restricted-syntax': ['error', {
      selector: 'TSAsExpression > TSAsExpression',
      message: 'Validate the value instead of using a double assertion.',
    }],
  },
}]
