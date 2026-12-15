(function () {
	const GAP = 12;
	let frame = 0;

	function update() {
		frame = 0;
		const area = document.getElementById('inputAreaBottom');
		if (!area) return;
		const lift = Math.max(0, window.innerHeight - area.getBoundingClientRect().top);
		const offset = Math.round(lift + GAP) + 'px';
		const style = document.documentElement.style;
		if (style.getPropertyValue('--scroll-btn-bottom') === offset) return;
		const messages = document.getElementById('messages');
		const pinned = messages && messages.scrollHeight - messages.clientHeight - messages.scrollTop <= 3;
		style.setProperty('--scroll-btn-bottom', offset);
		if (pinned) messages.scrollTop = messages.scrollHeight;
	}

	function schedule() {
		if (!frame) frame = requestAnimationFrame(update);
	}

	function init() {
		const area = document.getElementById('inputAreaBottom');
		if (!area) return;
		if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(area);
		new MutationObserver(schedule).observe(area, { attributes: true, attributeFilter: ['style', 'class'] });
		window.addEventListener('resize', schedule);
		if (window.visualViewport) {
			window.visualViewport.addEventListener('resize', schedule);
			window.visualViewport.addEventListener('scroll', schedule);
		}
		schedule();
	}

	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
