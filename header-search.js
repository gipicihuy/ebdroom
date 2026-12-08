(function () {
	let active = false;
	let toolbarEl = null;
	let searchBtn = null;
	let debounceTimer = null;
	let matches = [];
	let activeIdx = -1;
	let initialized = false;

	function ensureToolbar() {
		if (toolbarEl) return toolbarEl;
		toolbarEl = document.createElement('div');
		toolbarEl.id = 'searchToolbar';
		toolbarEl.className = 'search-toolbar';
		toolbarEl.hidden = true;
		toolbarEl.innerHTML = `
			<button type="button" class="icon-btn search-back-btn" id="searchBackBtn" aria-label="Tutup pencarian"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg></button>
			<div class="search-input-wrap">
				<input type="text" id="searchInput" class="search-toolbar-input" placeholder="Cari pesan..." autocomplete="off">
				<button type="button" class="icon-btn search-clear-btn" id="searchClearBtn" aria-label="Hapus teks" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
			</div>
			<span class="search-toolbar-count" id="searchCount" hidden></span>
			<div class="search-nav-actions">
				<button type="button" class="icon-btn" id="searchPrevBtn" aria-label="Hasil sebelumnya" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg></button>
				<button type="button" class="icon-btn" id="searchNextBtn" aria-label="Hasil berikutnya" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
			</div>
		`;
		const header = document.querySelector('.header');
		if (header && header.parentNode) header.parentNode.insertBefore(toolbarEl, header.nextSibling);
		else document.body.appendChild(toolbarEl);

		const inp = toolbarEl.querySelector('#searchInput');
		const clearBtn = toolbarEl.querySelector('#searchClearBtn');

		toolbarEl.querySelector('#searchBackBtn').addEventListener('click', close);
		clearBtn.addEventListener('click', () => {
			inp.value = '';
			clearBtn.hidden = true;
			clearTimeout(debounceTimer);
			runSearch('');
			inp.focus();
		});
		inp.addEventListener('input', () => {
			clearBtn.hidden = !inp.value;
			clearTimeout(debounceTimer);
			debounceTimer = setTimeout(() => runSearch(inp.value), 150);
		});
		inp.addEventListener('keydown', (e) => {
			if (e.key === 'Escape') {
				e.preventDefault();
				close();
			} else if (e.key === 'Enter') {
				e.preventDefault();
				step(e.shiftKey ? 1 : -1);
			}
		});
		toolbarEl.querySelector('#searchPrevBtn').addEventListener('click', () => step(-1));
		toolbarEl.querySelector('#searchNextBtn').addEventListener('click', () => step(1));
		return toolbarEl;
	}

	function clearHighlights() {
		const box = document.getElementById('messages');
		if (!box) return;
		box.querySelectorAll('mark.search-hit').forEach((mark) => {
			const parent = mark.parentNode;
			if (!parent) return;
			parent.replaceChild(document.createTextNode(mark.textContent), mark);
			parent.normalize();
		});
	}

	function highlightMessage(msgEl, queryLower) {
		const containers = msgEl.querySelectorAll('.message-text, .message-caption');
		const marks = [];
		const qLen = queryLower.length;
		containers.forEach((root) => {
			const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
				acceptNode(node) {
					if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
					const p = node.parentElement;
					if (p && p.closest('.timestamp-inline, .edited-label')) return NodeFilter.FILTER_REJECT;
					return NodeFilter.FILTER_ACCEPT;
				},
			});
			const textNodes = [];
			let cur;
			while ((cur = walker.nextNode())) textNodes.push(cur);

			textNodes.forEach((node) => {
				const text = node.nodeValue;
				const lower = text.toLowerCase();
				let idx = lower.indexOf(queryLower);
				if (idx === -1) return;
				const frag = document.createDocumentFragment();
				let pos = 0;
				while (idx !== -1) {
					if (idx > pos) frag.appendChild(document.createTextNode(text.slice(pos, idx)));
					const mark = document.createElement('mark');
					mark.className = 'search-hit';
					mark.textContent = text.slice(idx, idx + qLen);
					frag.appendChild(mark);
					marks.push(mark);
					pos = idx + qLen;
					idx = lower.indexOf(queryLower, pos);
				}
				if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
				if (node.parentNode) node.parentNode.replaceChild(frag, node);
			});
		});
		return marks;
	}

	function updateBarState(hasQuery) {
		if (!toolbarEl) return;
		const countEl = toolbarEl.querySelector('#searchCount');
		const prevBtn = toolbarEl.querySelector('#searchPrevBtn');
		const nextBtn = toolbarEl.querySelector('#searchNextBtn');
		if (!hasQuery) {
			countEl.hidden = true;
			countEl.textContent = '';
			prevBtn.disabled = true;
			nextBtn.disabled = true;
			return;
		}
		countEl.hidden = false;
		if (!matches.length) {
			countEl.textContent = 'Tidak ditemukan';
			prevBtn.disabled = true;
			nextBtn.disabled = true;
			return;
		}
		countEl.textContent = activeIdx + 1 + ' dari ' + matches.length;
		prevBtn.disabled = matches.length <= 1;
		nextBtn.disabled = matches.length <= 1;
	}

	function focusMatch(idx) {
		matches.forEach((m) => m.marks.forEach((mk) => mk.classList.remove('active')));
		if (idx < 0 || idx >= matches.length) {
			activeIdx = -1;
			return;
		}
		activeIdx = idx;
		const item = matches[activeIdx];
		item.marks.forEach((mk) => mk.classList.add('active'));
		if (typeof window.jumpToMessage === 'function') {
			window.jumpToMessage(item.msgId);
		} else {
			item.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
		}
		updateBarState(true);
	}

	function step(delta) {
		if (!matches.length) return;
		const next = (activeIdx + delta + matches.length) % matches.length;
		focusMatch(next);
	}

	function runSearch(rawQuery) {
		clearHighlights();
		matches = [];
		activeIdx = -1;
		const q = String(rawQuery || '').trim().toLowerCase();
		if (!q) {
			updateBarState(false);
			return;
		}
		const box = document.getElementById('messages');
		if (!box) {
			updateBarState(true);
			return;
		}
		const nodes = box.querySelectorAll('.message[id^="message-"]');
		nodes.forEach((el) => {
			if (el.classList.contains('deleted-message') || el.classList.contains('system-join') || el.classList.contains('typing-indicator-row')) return;
			const marks = highlightMessage(el, q);
			if (marks.length) {
				matches.push({ msgId: el.id.slice('message-'.length), el, marks });
			}
		});
		if (matches.length) {
			focusMatch(matches.length - 1);
		} else {
			updateBarState(true);
		}
	}

	function open() {
		if (active) return;
		if (window.ebSelectMode && typeof window.ebSelectMode.isActive === 'function' && window.ebSelectMode.isActive()) {
			window.ebSelectMode.exit();
		}
		const tb = ensureToolbar();
		active = true;
		tb.hidden = false;
		document.body.classList.add('search-mode');
		const inp = tb.querySelector('#searchInput');
		const clearBtn = tb.querySelector('#searchClearBtn');
		clearBtn.hidden = !inp.value;
		requestAnimationFrame(() => inp.focus());
	}

	function close() {
		if (!active) return;
		clearTimeout(debounceTimer);
		active = false;
		clearHighlights();
		matches = [];
		activeIdx = -1;
		if (toolbarEl) {
			const inp = toolbarEl.querySelector('#searchInput');
			const clearBtn = toolbarEl.querySelector('#searchClearBtn');
			if (inp) inp.value = '';
			if (clearBtn) clearBtn.hidden = true;
			updateBarState(false);
			toolbarEl.hidden = true;
		}
		document.body.classList.remove('search-mode');
	}

	function onDocKeydown(e) {
		if (active && e.key === 'Escape') {
			e.preventDefault();
			close();
		}
	}

	function init() {
		if (initialized) return;
		const header = document.querySelector('.header');
		const userInfo = document.getElementById('userInfo');
		if (!header || !userInfo) return;
		initialized = true;
		searchBtn = document.createElement('button');
		searchBtn.type = 'button';
		searchBtn.className = 'icon-btn header-search-btn';
		searchBtn.id = 'headerSearchBtn';
		searchBtn.setAttribute('aria-label', 'Cari pesan');
		searchBtn.title = 'Cari pesan';
		searchBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
		header.insertBefore(searchBtn, userInfo);
		searchBtn.addEventListener('click', open);
		document.addEventListener('keydown', onDocKeydown);
	}

	window.ebHeaderSearch = {
		open,
		close,
		isActive: () => active,
	};
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
