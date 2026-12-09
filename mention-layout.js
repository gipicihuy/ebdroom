(function () {
	const GAP = 8;
	const TOP_MARGIN = 72;

	function visibleReply() {
		const rp = document.getElementById('replyPreview');
		return rp && getComputedStyle(rp).display !== 'none' ? rp : null;
	}

	function layout() {
		const box = document.getElementById('mentionSuggest');
		if (!box || box.hidden || !box.parentElement) return;
		const wrapTop = box.parentElement.getBoundingClientRect().top;
		const rp = visibleReply();
		const anchorTop = rp ? Math.min(wrapTop, rp.getBoundingClientRect().top) : wrapTop;
		box.style.bottom = 'calc(100% + ' + (wrapTop - anchorTop + GAP) + 'px)';
		const available = anchorTop - GAP - TOP_MARGIN;
		box.style.maxHeight = Math.max(120, Math.min(248, available)) + 'px';
	}

	function init() {
		const wrap = document.querySelector('.input-wrapper');
		if (!wrap) return;
		new MutationObserver(layout).observe(wrap, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['hidden']
		});
		const rp = document.getElementById('replyPreview');
		if (rp) {
			new MutationObserver(layout).observe(rp, {
				attributes: true,
				attributeFilter: ['style', 'class']
			});
		}
		window.addEventListener('resize', layout);
		if (window.visualViewport) window.visualViewport.addEventListener('resize', layout);
	}

	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
