(function () {
	function html(size, extraClass) {
		const cls = extraClass ? ' ' + extraClass : '';
		const sz = size ? ' style="width:' + size + ';height:' + size + '"' : '';
		return (
			'<span role="status" class="twin-orbit' +
			cls +
			'"' +
			sz +
			'>' +
			'<span aria-hidden="true" class="twin-orbit-dot twin-orbit-dot-a"></span>' +
			'<span aria-hidden="true" class="twin-orbit-dot twin-orbit-dot-b"></span>' +
			'<span class="sr-only">Loading</span>' +
			'</span>'
		);
	}

	function blockHtml(label, size, extraClass) {
		const textHtml = label ? '<span class="twin-orbit-label">' + label + '</span>' : '';
		return '<div class="twin-orbit-wrap">' + html(size, extraClass) + textHtml + '</div>';
	}

	window.ebTwinOrbit = {
		html,
		blockHtml,
	};
})();
