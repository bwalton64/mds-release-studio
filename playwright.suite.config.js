const { defineConfig } = require( '@playwright/test' );

module.exports = defineConfig( {
	testDir: './tests/e2e',
	testMatch: [
		'system-manager-overhaul.spec.js',
		'suite-e2e-persistence.spec.js',
		'suite-permissions-wcag-ui.spec.js',
		'core-spas.spec.js',
		'studio-modals.spec.js',
		'admin-console-audit.spec.js',
		'release-editor-usability.spec.js',
		'artist-editor-usability.spec.js',
		'label-editor-usability.spec.js',
		'dashboard-redesign.spec.js',
	],
	workers: 1,
	timeout: 120000,
	expect: { timeout: 15000 },
	retries: 0,
	reporter: [
		[ 'list' ],
		[ 'json', { outputFile: 'test-results/suite-e2e-results.json' } ],
	],
	use: {
		baseURL: 'http://bgw-dev.local',
		browserName: 'chromium',
		headless: true,
		ignoreHTTPSErrors: true,
		viewport: { width: 1440, height: 920 },
		actionTimeout: 15000,
		navigationTimeout: 30000,
		trace: 'on-first-retry',
		screenshot: 'only-on-failure',
	},
} );
