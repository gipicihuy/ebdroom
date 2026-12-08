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
		s = s.replace(
			/(https?:\/\/[^\s<>"']+)|(^|[\s(>])((?:www\.)?[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9-]{2,})*\.[a-z]{2,12}(?::\d{2,5})?(?:[\/?#][^\s<>"']*)?)/gi,
			(_, fullUrl, lead, bareUrl) => {
				const rawUrl = fullUrl || bareUrl;
				const clean = rawUrl.replace(/[.,!?;:)]+$/, '');
				const trail = rawUrl.slice(clean.length);
				const href = fullUrl ? clean : `https://${clean}`;
				const idx = linkTokens.length;
				linkTokens.push(
					`<a class="chat-link" href="${href}" target="_blank" rel="noopener noreferrer">${clean}</a>${trail}`
				);
				return `${lead || ''}\x00L${idx}\x00`;
			}
		);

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
