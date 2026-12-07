(function () {
	let initialized = false;

	function esc(s) {
		return String(s || '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;');
	}

	function renderBackdrop(val) {
		const backdrop = document.getElementById('mentionBackdrop');
		if (!backdrop) return;
		if (!val) {
			backdrop.innerHTML = '';
			return;
		}
		let html = '';
		if (typeof findMentions === 'function') {
			const list = findMentions(val);
			let idx = 0;
			list.forEach((m) => {
				html += esc(val.slice(idx, m.start));
				html += `<span class="input-mention">${esc(val.slice(m.start, m.end))}</span>`;
				idx = m.end;
			});
			html += esc(val.slice(idx));
		} else {
			html = esc(val).replace(/(^|\s)(@[^\s@]+)/g, '$1<span class="input-mention">$2</span>');
		}
		if (val.endsWith('\n')) html += '\n ';
		backdrop.innerHTML = html;
	}

	function sync() {
		const inp = document.getElementById('messageInput');
		const backdrop = document.getElementById('mentionBackdrop');
		if (!inp || !backdrop) return;
		renderBackdrop(inp.value);
		backdrop.scrollTop = inp.scrollTop;
	}

	function init() {
		if (initialized) return;
		const inp = document.getElementById('messageInput');
		if (!inp) return;
		initialized = true;
		inp.addEventListener('input', sync);
		inp.addEventListener('scroll', () => {
			const backdrop = document.getElementById('mentionBackdrop');
			if (backdrop) backdrop.scrollTop = inp.scrollTop;
		});
		inp.addEventListener('keyup', sync);
		inp.addEventListener('change', sync);
		sync();
	}

	window.ebMentionHighlight = { init, sync };
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
