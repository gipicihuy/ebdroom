(function () {
	function html(size, label) {
		const safeLabel = label.replace(/[&<>"']/g, char => ({
			'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
		})[char]);
		return `<span class="loading-dots" role="status" style="--loading-dot-size:${size}px">
			<span class="loading-dot" aria-hidden="true"></span>
			<span class="loading-dot" aria-hidden="true"></span>
			<span class="loading-dot" aria-hidden="true"></span>
			<span class="loading-dot" aria-hidden="true"></span>
			<span class="sr-only">${safeLabel}</span>
		</span>`;
	}

	window.ebLoadingDots = { html };
})();
