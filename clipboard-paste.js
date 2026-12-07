(function () {
	let initialized = false;
	function init() {
		if (initialized) return;
		const input = document.getElementById('messageInput');
		if (!input) return;
		initialized = true;
		input.addEventListener('paste', (e) => {
			const items = e.clipboardData && e.clipboardData.items;
			if (!items) return;
			for (const item of items) {
				if (item.type && item.type.startsWith('image/')) {
					const file = item.getAsFile();
					if (file && typeof window.handleFileSelect === 'function') {
						e.preventDefault();
						window.handleFileSelect({ target: { files: [file] } });
						break;
					}
				}
			}
		});
	}

	window.ebClipboard = { init };
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
