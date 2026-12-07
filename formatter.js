(function () {
	function esc(s) {
		return String(s || '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#039;');
	}

	function formatSegment(raw) {
		const codeTokens = [];
		let s = esc(raw).replace(/`([^`\n]+)`/g, (_, code) => {
			const idx = codeTokens.length;
			codeTokens.push(`<code class="chat-code">${code}</code>`);
			return `\x00C${idx}\x00`;
		});

		const linkTokens = [];
		s = s.replace(/https?:\/\/[^\s<>"']+/gi, (url) => {
			const clean = url.replace(/[.,!?;:)]+$/, '');
			const trail = url.slice(clean.length);
			const idx = linkTokens.length;
			linkTokens.push(
				`<a class="chat-link" href="${clean}" target="_blank" rel="noopener noreferrer">${clean}</a>${trail}`
			);
			return `\x00L${idx}\x00`;
		});

		s = s
			.replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>')
			.replace(/_([^_\n]+)_/g, '<em>$1</em>')
			.replace(/~([^~\n]+)~/g, '<s>$1</s>');

		s = s.replace(/\x00L(\d+)\x00/g, (_, i) => linkTokens[Number(i)] || '');
		s = s.replace(/\x00C(\d+)\x00/g, (_, i) => codeTokens[Number(i)] || '');
		return s;
	}

	window.ebFormatter = {
		formatSegment,
	};
})();
