(function () {
	const SEND_MS = 300;
	const LEAVE_MS = 260;
	const ENTER_MS = 450;
	const RECENT_MS = 2500;

	let removeTimer = null;
	let enterTimer = null;
	let roster = [];
	const lastTyping = new Map();
	let observer = null;

	function currentRow() {
		const row = typeof typingIndicatorEl !== 'undefined' ? typingIndicatorEl : null;
		return row && row.isConnected ? row : null;
	}

	function makeRow() {
		const row = document.createElement('div');
		row.className = 'typing-indicator-row typing-v2 enter';
		row.id = 'typingIndicatorRow';
		row.setAttribute('aria-live', 'polite');
		row.setAttribute('aria-atomic', 'true');
		const bubble = document.createElement('span');
		bubble.className = 'typing-bubble';
		bubble.setAttribute('aria-hidden', 'true');
		bubble.innerHTML = window.ebLoadingDots?.html(4) || '';
		const name = document.createElement('span');
		name.className = 'typing-indicator-name';
		row.appendChild(bubble);
		row.appendChild(name);
		const action = document.createElement('span');
		action.className = 'sr-only';
		action.textContent = ' sedang mengetik';
		row.appendChild(action);
		return row;
	}

	function setLabel(row, list) {
		const el = row.querySelector('.typing-indicator-name');
		const parts = buildTypingNameParts(list);
		const key = parts.map((p) => p.text).join('|');
		if (el.dataset.key === key) return;
		el.dataset.key = key;
		el.innerHTML = '';
		parts.forEach((p) => {
			const span = document.createElement('span');
			span.textContent = p.text;
			if (p.colored) span.style.color = stringToColor(p.text);
			el.appendChild(span);
		});
	}

	function scrollIfPinned() {
		if (typeof isUserAtBottom !== 'undefined' && isUserAtBottom && typeof scrollToBottom === 'function') scrollToBottom();
	}

	function retire(mode) {
		const row = currentRow();
		if (!row) return;
		if (row.classList.contains('sending') || row.classList.contains('leaving')) return;
		row.classList.add(mode);
		if (mode === 'sending') row.classList.add('ghost');
		clearTimeout(removeTimer);
		removeTimer = setTimeout(
			() => {
				if (row.parentNode) row.parentNode.removeChild(row);
				if (typeof typingIndicatorEl !== 'undefined' && typingIndicatorEl === row) typingIndicatorEl = null;
			},
			mode === 'sending' ? SEND_MS : LEAVE_MS
		);
	}

	function render(list) {
		const box = document.getElementById('messages');
		if (!box) return;
		roster = (list || []).slice();
		window.dispatchEvent(new CustomEvent('ebtyping', { detail: { roster: roster.slice() } }));
		const now = Date.now();
		roster.forEach((u) => lastTyping.set(u.user_id, now));

		if (!roster.length) {
			retire('leaving');
			return;
		}

		let row = currentRow();
		if (row && (row.classList.contains('sending') || row.classList.contains('leaving'))) {
			clearTimeout(removeTimer);
			row.classList.remove('sending', 'leaving', 'ghost');
			row.classList.remove('enter');
			void row.offsetWidth;
			row.classList.add('enter');
		}
		const isNew = !row;
		if (isNew) {
			row = makeRow();
			typingIndicatorEl = row;
		}
		clearTimeout(removeTimer);
		setLabel(row, roster);
		if (box.lastElementChild !== row) box.appendChild(row);
		if (isNew || row.classList.contains('enter')) {
			clearTimeout(enterTimer);
			enterTimer = setTimeout(() => row.classList.remove('enter'), ENTER_MS);
		}
		if (isNew) scrollIfPinned();
	}

	function onAdded(node) {
		if (!node.classList || !node.classList.contains('message')) return;
		const uid = node.dataset.uid;
		if (!uid || (typeof currentUser !== 'undefined' && currentUser && currentUser.id === uid)) return;
		const at = lastTyping.get(uid);
		if (!at || Date.now() - at > RECENT_MS) return;
		const row = currentRow();
		const next = node.nextElementSibling;
		if (next && next !== row) return;
		const typingNow = roster.some((u) => u.user_id === uid);
		if (row && typingNow) {
			retire('sending');
			node.style.setProperty('--pop-delay', '70ms');
			scrollIfPinned();
		}
		node.classList.add('msg-pop');
		node.addEventListener('animationend', () => node.classList.remove('msg-pop'), { once: true });
	}

	function init() {
		const box = document.getElementById('messages');
		if (!box || observer) return;
		observer = new MutationObserver((records) => {
			records.forEach((r) => r.addedNodes.forEach(onAdded));
		});
		observer.observe(box, { childList: true });
	}

	window.renderTypingIndicator = render;
	window.ebTyping = {
		getRoster: () => roster.slice(),
	};
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
