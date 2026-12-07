(function () {
	const original = window.replyToMessage;

	function describe(msg) {
		const p = msg.querySelector('.message-content > p');
		let text = '';
		if (p) {
			const clone = p.cloneNode(true);
			clone.querySelectorAll('.timestamp-inline').forEach((el) => el.remove());
			text = clone.textContent.trim();
		}
		if (text) return text;
		if (msg.classList.contains('sticker-message') || msg.querySelector('.sticker-wrap')) return 'Sticker';
		if (msg.querySelector('img.chat-media')) return '\u{1F4F7} Foto';
		if (msg.querySelector('video.chat-media')) return '\u{1F3A5} Video';
		const link = msg.querySelector('.message-content a');
		if (link) return '\u{1F4CE} ' + link.textContent.replace(/^\s*Download File:\s*/, '').trim();
		return 'Pesan';
	}

	window.replyToMessage = function (id, e) {
		if (e && e.stopPropagation) e.stopPropagation();
		const msg = document.getElementById('message-' + id);
		const bar = document.getElementById('replyPreview');
		if (!msg || !bar) return original ? original(id, e) : undefined;

		const nameEl = msg.querySelector('.user-name-text') || msg.querySelector('.message-content .user');
		const user = msg.dataset.uname || (nameEl ? nameEl.textContent.trim() : '');
		const userId = msg.dataset.uid || '';
		const isMine = msg.classList.contains('mine') || (typeof currentUser !== 'undefined' && currentUser && userId === currentUser.id);
		const text = describe(msg);
		const img = msg.querySelector('img.chat-sticker, img.chat-media');
		const thumb = img ? img.getAttribute('src') || '' : '';

		document.getElementById('replyUser').textContent = isMine ? 'Anda' : user;
		document.getElementById('replyText').textContent = text.length > 40 ? text.slice(0, 40) + '...' : text;
		bar.style.display = 'flex';

		if (typeof replyTo !== 'undefined') {
			replyTo = { messageId: id, user, userId, text, thumb };
		} else if (original) {
			original(id);
		}

		const input = document.getElementById('messageInput');
		if (input) input.focus();
	};
})();
