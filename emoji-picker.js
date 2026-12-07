(function () {
	const EMOJIS = [
		'😀','😁','😂','🤣','😃','😄','😅','😆','😉','😊','😋','😎','😍','😘','🥰','😗','😙','😚','🙂','🤗',
		'🤩','🤔','🤨','😐','😑','😶','🙄','😏','😣','😥','😮','🤐','😯','😪','😫','🥱','😴','😌','😛','😜',
		'😝','🤤','😒','😓','😔','😕','🙃','🤑','😲','☹️','🙁','😖','😞','😟','😤','😢','😭','😦','😧','😨',
		'😩','🤯','😬','😰','😱','🥵','🥶','😳','🤪','😵','🥴','😠','😡','🤬','😷','🤒','🤕','🤢','🤮','🤧',
		'😇','🥳','🥺','🤠','🤡','🤥','🤫','🤭','🧐','🤓','😈','👿','💀','☠️','👻','👽','🤖','💩','👍','👎',
		'👌','🤌','🤏','✌️','🤞','🤟','🤘','🤙','👈','👉','👆','👇','☝️','👏','🙌','👐','🤲','🤝','🙏','💪',
		'❤️','🧡','💛','💚','💙','💜','🖤','🤍','💔','❣️','💕','💞','💓','💗','💖','💘','💝','🔥','✨','⭐',
		'🌟','💥','💯','💢','💤','💨','🎉','🎊','🎈','🎁','🏆','🥇','🎮','🎧','🎵','🎶','☕','🍕','🍔','🍟'
	];

	let panel = null;
	let activeTab = 'emoji';
	let reactionTargetId = null;

	function buildPanel() {
		if (panel) return panel;
		panel = document.createElement('div');
		panel.className = 'picker-panel';
		panel.id = 'ebPickerPanel';
		panel.hidden = true;
		panel.innerHTML = `
			<div class="picker-tabs">
				<button type="button" class="picker-tab active" data-tab="emoji"><i class="far fa-smile"></i> Emoji</button>
				<button type="button" class="picker-tab" data-tab="sticker"><i class="far fa-sticky-note"></i> Sticker</button>
				<button type="button" class="picker-close" aria-label="Tutup"><i class="fas fa-times"></i></button>
			</div>
			<div class="picker-body" id="ebEmojiBody"></div>
			<div class="picker-body" id="ebStickerBody" hidden></div>
		`;
		const wrapper = document.querySelector('.input-wrapper');
		if (wrapper) wrapper.appendChild(panel);
		else document.body.appendChild(panel);

		const emojiBody = panel.querySelector('#ebEmojiBody');
		const grid = document.createElement('div');
		grid.className = 'emoji-grid';
		EMOJIS.forEach((em) => {
			const b = document.createElement('button');
			b.type = 'button';
			b.className = 'emoji-cell';
			b.textContent = em;
			b.addEventListener('click', (e) => {
				e.stopPropagation();
				onPickEmoji(em);
			});
			grid.appendChild(b);
		});
		emojiBody.appendChild(grid);

		panel.querySelectorAll('.picker-tab').forEach((btn) => {
			btn.addEventListener('click', (e) => {
				e.stopPropagation();
				switchTab(btn.dataset.tab);
			});
		});

		panel.querySelector('.picker-close').addEventListener('click', (e) => {
			e.stopPropagation();
			close();
		});

		const inp = document.getElementById('messageInput');
		if (inp) {
			inp.addEventListener('click', () => {
				if (panel && !panel.hidden) close();
			});
		}

		document.addEventListener('click', (e) => {
			if (panel && !panel.hidden && reactionTargetId && !e.target.closest('#ebPickerPanel') && !e.target.closest('#pickerToggleBtn')) {
				close();
			}
		});
		return panel;
	}

	function onPickEmoji(em) {
		if (reactionTargetId) {
			if (window.ebReactions) window.ebReactions.toggle(reactionTargetId, em);
			reactionTargetId = null;
			close();
			return;
		}
		const inp = document.getElementById('messageInput');
		if (!inp || inp.disabled) return;
		const start = inp.selectionStart ?? inp.value.length;
		const end = inp.selectionEnd ?? inp.value.length;
		inp.value = inp.value.slice(0, start) + em + inp.value.slice(end);
		const pos = start + em.length;
		if (window.matchMedia('(pointer: fine)').matches) inp.focus();
		inp.setSelectionRange(pos, pos);
		inp.dispatchEvent(new Event('input'));
	}

	function switchTab(tab) {
		activeTab = tab;
		const p = buildPanel();
		p.querySelectorAll('.picker-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
		p.querySelector('#ebEmojiBody').hidden = tab !== 'emoji';
		p.querySelector('#ebStickerBody').hidden = tab !== 'sticker';
		if (tab === 'sticker' && window.ebStickerPanel) {
			window.ebStickerPanel.mount(p.querySelector('#ebStickerBody'));
		}
	}

	function afterOpen() {
		const inp = document.getElementById('messageInput');
		if (inp && document.activeElement === inp && !window.matchMedia('(pointer: fine)').matches) inp.blur();
		document.body.classList.add('picker-open');
		setTimeout(() => {
			if (typeof isUserAtBottom !== 'undefined' && isUserAtBottom && typeof scrollToBottom === 'function') scrollToBottom();
		}, 60);
	}

	function toggle() {
		const p = buildPanel();
		reactionTargetId = null;
		if (!p.hidden) {
			close();
			return;
		}
		p.hidden = false;
		switchTab(activeTab);
		afterOpen();
	}

	function openForReaction(msgId) {
		const p = buildPanel();
		reactionTargetId = msgId;
		p.hidden = false;
		switchTab('emoji');
		afterOpen();
	}

	function close() {
		if (panel) panel.hidden = true;
		reactionTargetId = null;
		document.body.classList.remove('picker-open');
	}

	window.ebEmojiPicker = {
		toggle,
		openForReaction,
		close,
	};
})();
