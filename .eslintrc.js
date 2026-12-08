/**
 * ESLint config — standalone (no @wordpress/scripts dependency).
 *
 * `import/core-modules` whitelists the exact-match `@newspack-nodes/*` aliases
 * (build alias + jest moduleNameMapper resolve them at runtime); the subpath
 * `@newspack-nodes/shared/*` is whitelisted via the no-unresolved `ignore`.
 */
const typescript = require( './scripts/eslint-typescript.cjs' );

module.exports = {
	root: true,
	extends: [
		'plugin:@wordpress/eslint-plugin/recommended',
		'plugin:@wordpress/eslint-plugin/i18n',
	],
	// Every supported browser ships ES2021; the base env predates it.
	env: { es2021: true },
	rules: {
		// knip suppression tag: an export that exists for its unit test, not
		// for callers. jsdoc/check-tag-names rejects unknown tags otherwise.
		'jsdoc/check-tag-names': [ 'error', { definedTags: [ 'testonly' ] } ],
		'@wordpress/i18n-text-domain': [
			'error',
			{ allowedTextDomain: [ 'newspack-intelligence' ] },
		],
		// The Message TYPE field is a bitmask; bitwise ops are idiomatic here.
		'no-bitwise': 'off',
		// warn/error are real logging; still flag stray console.log/debug/info.
		'no-console': [ 'error', { allow: [ 'warn', 'error' ] } ],
		// The `.ts` rule's options, so the two languages agree.
		'no-unused-vars': [ 'error', typescript.unusedVars ],
		'react/forbid-component-props': [
			'error',
			{
				forbid: [
					{
						propName: 'isSmall',
						message: 'Deprecated in WP 6.2 — use size="small".',
					},
				],
			},
		],
		// `@newspack-nodes/shared/*` resolves at runtime (esbuild + jest).
		'import/no-unresolved': [
			'error',
			{ ignore: [ '^@newspack-nodes/shared/' ] },
		],
	},
	overrides: [
		{
			files: [
				'**/@(test|__tests__)/**/*.@(js|jsx|ts|tsx)',
				'**/?(*.)test.@(js|jsx|ts|tsx)',
			],
			extends: [ 'plugin:@wordpress/eslint-plugin/test-unit' ],
		},
		{
			// Build/CLI scripts run under Node; console logging is fine.
			files: [ 'scripts/**/*.@(js|mjs)' ],
			env: { node: true },
			rules: {
				'no-console': 'off',
				'jsdoc/require-param': 'off',
			},
		},
		typescript.override,
	],
	settings: {
		'import/core-modules': [
			'@newspack-nodes/runtime',
			'@newspack-nodes/runtime/guards',
			'@newspack-nodes/debug-overlay',
		],
	},
};
