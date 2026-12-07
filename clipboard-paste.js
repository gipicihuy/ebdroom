(function () {
	function init() {
		const input = document.getElementById('messageInput');
		if (!input) return;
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
})();
