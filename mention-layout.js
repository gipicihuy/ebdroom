(function () {
	const TOP_MARGIN = 72;
	const GAP = 6;

	function limitMention() {
		const box = document.getElementById('mentionSuggest');
		if (!box || box.hidden || !box.parentElement) return;
		const top = box.parentElement.getBoundingClientRect().top;
		box.style.maxHeight = Math.max(120, Math.min(248, top - GAP - TOP_MARGIN)) + 'px';
	}

	function init() {
		const wrap = document.querySelector('.input-wrapper');
		const area = document.getElementById('inputAreaBottom');
		const list = document.getElementById('messages');
		if (wrap) {
			new MutationObserver(limitMention).observe(wrap, {
				childList: true,
				subtree: true,
				attributes: true,
				attributeFilter: ['hidden']
			});
		}
		if (area && list && 'ResizeObserver' in window) {
			let height = area.offsetHeight;
			new ResizeObserver(() => {
				const delta = area.offsetHeight - height;
				height = area.offsetHeight;
				limitMention();
				const gap = list.scrollHeight - list.scrollTop - list.clientHeight;
				if (delta > 0 && gap < 150 + delta) list.scrollTop = list.scrollHeight;
			}).observe(area);
		}
		window.addEventListener('resize', limitMention);
		if (window.visualViewport) window.visualViewport.addEventListener('resize', limitMention);
	}

	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
