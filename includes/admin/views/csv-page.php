<?php
/**
 * Catalog Import / Export admin page (CSV, JSON, XML).
 *
 * @package MDS_Release_Manager
 */

declare(strict_types=1);

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
?>
<div class="wrap mds-settings-wrap mds-csv-wrap">
	<div id="mds-rs-csv-page-root"></div>
	<div id="mds-csv-export-source" hidden>
	<div id="mds-export-section" class="mds-panel">
		<div class="mds-section-info">
			<span class="dashicons dashicons-download mds-section-info__icon" aria-hidden="true"></span>
			<div class="mds-section-info__body">
				<strong class="mds-section-info__title"><?php esc_html_e( 'Download Spreadsheet, Lossless Backup, or XML Feed', 'mds-release-studio' ); ?></strong>
				<p class="mds-section-info__summary">
					<?php esc_html_e( 'Export your Releases and Artist catalog in CSV (Excel / Google Sheets), lossless JSON (recommended before a Purge & Reload — includes full Artist profiles and multi-format Buy Now links), or structured XML.', 'mds-release-studio' ); ?>
				</p>
			</div>
		</div>

		<form method="post" action="#" class="mds-export-form" data-rest-url="<?php echo esc_url( (string) ( $args['rest_export_url'] ?? '' ) ); ?>" data-rest-nonce="<?php echo esc_attr( (string) ( $args['rest_nonce'] ?? '' ) ); ?>">

			<div class="mds-control-group">
				<h3 class="mds-control-group__title"><?php esc_html_e( 'Format & Spreadsheet Options', 'mds-release-studio' ); ?></h3>
				<p class="mds-control-group__description"><?php esc_html_e( 'Choose an export file format and how streaming provider URLs are structured for CSV exports.', 'mds-release-studio' ); ?></p>
				<div class="mds-export-grid">
					<div class="mds-export-field">
						<label class="mds-style-field__label" for="mds_export_format"><?php esc_html_e( 'Export Format', 'mds-release-studio' ); ?></label>
						<select name="export_format" id="mds_export_format">
							<option value="csv"><?php esc_html_e( 'CSV (Excel / Google Sheets)', 'mds-release-studio' ); ?></option>
							<option value="json"><?php esc_html_e( 'JSON (Lossless Backup — Artists + Multi-Format Links)', 'mds-release-studio' ); ?></option>
							<option value="xml"><?php esc_html_e( 'XML (Structured Catalog Feed)', 'mds-release-studio' ); ?></option>
						</select>
					</div>

					<div class="mds-export-field mds-export-csv-only">
						<label class="mds-style-field__label" for="mds_streaming_format"><?php esc_html_e( 'Streaming Links (CSV)', 'mds-release-studio' ); ?></label>
						<select name="streaming_format" id="mds_streaming_format">
							<option value="columns"><?php esc_html_e( 'Separate Provider Columns (Recommended)', 'mds-release-studio' ); ?></option>
							<option value="json"><?php esc_html_e( 'Single JSON Column (Legacy)', 'mds-release-studio' ); ?></option>
							<option value="both"><?php esc_html_e( 'Both Provider Columns & JSON', 'mds-release-studio' ); ?></option>
						</select>
					</div>

					<div class="mds-export-field mds-export-csv-only mds-export-field--checkbox">
						<label for="mds_include_bom">
							<input type="hidden" name="include_bom" value="0" />
							<input type="checkbox" name="include_bom" id="mds_include_bom" value="1" checked="checked" />
							<?php esc_html_e( 'Include Excel-safe UTF-8 BOM', 'mds-release-studio' ); ?>
						</label>
					</div>
				</div>
			</div>

			<div class="mds-control-group">
				<h3 class="mds-control-group__title"><?php esc_html_e( 'Catalog Filters', 'mds-release-studio' ); ?></h3>
				<p class="mds-control-group__description"><?php esc_html_e( 'Leave all filters at their defaults to export your complete catalog.', 'mds-release-studio' ); ?></p>
				<div class="mds-export-grid">
					<div class="mds-export-field">
						<label class="mds-style-field__label" for="mds_filter_artist"><?php esc_html_e( 'Filter by Artist', 'mds-release-studio' ); ?></label>
						<select name="filter_artist" id="mds_filter_artist">
							<option value=""><?php esc_html_e( 'All Artists', 'mds-release-studio' ); ?></option>
							<?php foreach ( (array) ( $args['artists'] ?? array() ) as $artist_opt ) : ?>
								<option value="<?php echo esc_attr( $artist_opt['uuid'] ); ?>"><?php echo esc_html( $artist_opt['name'] ); ?></option>
							<?php endforeach; ?>
						</select>
					</div>

					<div class="mds-export-field">
						<label class="mds-style-field__label" for="mds_filter_type"><?php esc_html_e( 'Filter by Release Type', 'mds-release-studio' ); ?></label>
						<select name="filter_type" id="mds_filter_type">
							<option value="0"><?php esc_html_e( 'All Release Types', 'mds-release-studio' ); ?></option>
							<?php foreach ( (array) ( $args['release_types'] ?? array() ) as $type_opt ) : ?>
								<option value="<?php echo esc_attr( (string) $type_opt['id'] ); ?>"><?php echo esc_html( $type_opt['name'] ); ?></option>
							<?php endforeach; ?>
						</select>
					</div>

					<div class="mds-export-field">
						<label class="mds-style-field__label" for="mds_filter_status"><?php esc_html_e( 'Release Status', 'mds-release-studio' ); ?></label>
						<select name="filter_status" id="mds_filter_status">
							<option value="any"><?php esc_html_e( 'All Statuses (Recommended for Backup)', 'mds-release-studio' ); ?></option>
							<option value="publish"><?php esc_html_e( 'Published Only', 'mds-release-studio' ); ?></option>
						</select>
					</div>
				</div>
			</div>

			<div class="mds-export-actions">
				<button type="submit" name="export_action" value="export" id="mds_export_submit_btn" class="button button-primary"><?php esc_html_e( 'Export to CSV', 'mds-release-studio' ); ?></button>
				<button type="submit" name="export_action" value="template" class="button button-secondary"><?php esc_html_e( 'Download Blank CSV Template', 'mds-release-studio' ); ?></button>
				<span id="mds_export_status" role="status" aria-live="polite" style="margin-left:8px;"></span>
			</div>
		</form>
		<script>
		(function(){
			var form = document.querySelector('.mds-export-form');
			if (!form) return;
			var lastAction = 'export';
			form.querySelectorAll('button[type="submit"]').forEach(function(btn){
				btn.addEventListener('click', function(){ lastAction = btn.value || 'export'; });
			});
			form.addEventListener('submit', function(e){
				e.preventDefault();
				var status = document.getElementById('mds_export_status');
				if (status) status.textContent = 'Generating export…';
				var payload = {
					export_action: lastAction,
					export_format: (form.querySelector('#mds_export_format') || {}).value || 'csv',
					streaming_format: (form.querySelector('#mds_streaming_format') || {}).value || 'columns',
					include_bom: !!(form.querySelector('#mds_include_bom') || {}).checked,
					filter_artist: (form.querySelector('#mds_filter_artist') || {}).value || '',
					filter_type: parseInt((form.querySelector('#mds_filter_type') || {}).value || '0', 10) || 0,
					filter_status: (form.querySelector('#mds_filter_status') || {}).value || 'any'
				};
				window.wp.apiFetch({
					url: form.dataset.restUrl,
					method: 'POST',
					data: payload
				}).then(function(res){
					if (!res || !res.ok) {
						if (status) status.textContent = (res && res.error) ? res.error : 'Export failed.';
						return;
					}
					var blob = new Blob([res.content || ''], { type: res.mime || 'text/plain;charset=utf-8' });
					var url = URL.createObjectURL(blob);
					var a = document.createElement('a');
					a.href = url;
					a.download = res.filename || 'mds-export.csv';
					document.body.appendChild(a);
					a.click();
					document.body.removeChild(a);
					URL.revokeObjectURL(url);
					if (status) status.textContent = 'Downloaded ' + (res.filename || 'export') + '.';
				}).catch(function(){
					if (status) status.textContent = 'Network error during export.';
				});
			});
		})();
		</script>
	</div>
	</div>

	<div id="mds-csv-import-source" hidden>
	<div id="mds-import-section" class="mds-panel">
		<div class="mds-section-info">
			<span class="dashicons dashicons-upload mds-section-info__icon" aria-hidden="true"></span>
			<div class="mds-section-info__body">
				<strong class="mds-section-info__title"><?php esc_html_e( 'Smart CSV Mapper, Lossless JSON/XML Restore & Purge-and-Reload', 'mds-release-studio' ); ?></strong>
				<p class="mds-section-info__summary">
					<?php
					printf(
						/* translators: %1$s and %2$s: literal column names; %3$s: accepted release type values. */
						esc_html__( 'Upload a CSV (MDS Export, DistroKid, TuneCore, CD Baby, Symphonic, Bandcamp) or an MDS JSON / XML backup. Every imported release requires %1$s and %2$s (%3$s — or a default fallback type).', 'mds-release-studio' ),
						'<code>UPC/EAN</code>',
						'<code>Release Type</code>',
						'Single, EP, Album, Digital'
					);
					?>
				</p>
			</div>
		</div>

		<div id="mds-csv-wizard-root" class="mds-csv-wizard-root"></div>
		<noscript>
			<div class="notice notice-warning inline">
				<p><?php esc_html_e( 'JavaScript is disabled. Falling back to classic CSV import (requires exact MDS Export headers: UPC/EAN and Release Type).', 'mds-release-studio' ); ?></p>
			</div>
			<form class="mds-csv-import" method="post" enctype="multipart/fors-data"
				action="<?php echo esc_url( $args['admin_url'] ); ?>">
				<?php // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Generated by wp_nonce_field(). ?>
				<?php echo $args['nonce_field']; ?>
				<input type="hidden" name="action" value="mds_rs_import_csv" />
				<table class="fors-table">
					<tr>
						<th scope="row"><label for="mds_csv_file"><?php esc_html_e( 'CSV File', 'mds-release-studio' ); ?></label></th>
						<td><input type="file" name="mds_csv_file" id="mds_csv_file" accept=".csv" required /></td>
					</tr>
				</table>
				<p class="submit">
					<button type="submit" class="button button-primary"><?php esc_html_e( 'Import CSV', 'mds-release-studio' ); ?></button>
				</p>
			</form>
		</noscript>
	</div>
	</div>
</div>
