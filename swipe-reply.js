(function () {
	const THRESHOLD = 56;
	const OVERSHOOT = 22;
	const LOCK_SLOP = 10;
	const ICON_SIZE = 32;
	let active = null;
	let frame = 0;
	let initialized = false;

	function rubber(pull) {
		if (pull <= THRESHOLD) return pull;
		const over = pull - THRESHOLD;
		return THRESHOLD + OVERSHOOT * (1 - Math.exp(-over / OVERSHOOT));
	}

	function metrics(pull) {
		const x = rubber(pull);
		const ratio = Math.min(1, pull / THRESHOLD);
		return {
			x,
			iconX: Math.min(x, THRESHOLD) * 0.5 - ICON_SIZE * 0.6,
			scale: 0.5 + 0.5 * ratio,
			opacity: Math.max(0, (ratio - 0.15) / 0.85)
		};
	}

	function createIndicator() {
		const el = document.createElement('div');
		el.className = 'swipe-reply-indicator';
		el.innerHTML = '<i class="fas fa-reply"></i>';
		return el;
	}

	function getTargets(msg) {
		const list = [];
		const avatar = msg.querySelector('.eb-message-frame, .message-avatar');
		const content = msg.querySelector('.message-content, .sticker-wrap');
		if (avatar) list.push(avatar);
		if (content) list.push(content);
		return list.length ? list : [msg];
	}

	function render() {
		frame = 0;
		if (!active || !active.locked) return;
		const m = metrics(active.pull);
		active.targets.forEach((el) => {
			el.style.transform = 'translate3d(' + m.x + 'px,0,0)';
		});
		active.indicator.style.opacity = String(m.opacity);
		active.indicator.style.transform = 'translate3d(' + m.iconX + 'px,-50%,0) scale(' + m.scale + ')';
		active.indicator.classList.toggle('ready', active.pull >= THRESHOLD);
	}

	function finish(e) {
		if (!active) return;
		const cur = active;
		active = null;
		cancelAnimationFrame(frame);
		frame = 0;
		if (!cur.locked) return;

		const triggered = e.type !== 'touchcancel' && cur.pull >= THRESHOLD;
		const m = metrics(cur.pull);

		cur.targets.forEach((el) => {
			el.style.transform = '';
			el.style.willChange = '';
			el.animate(
				[
					{ transform: 'translate3d(' + m.x + 'px,0,0)' },
					{ transform: 'translate3d(0,0,0)' }
				],
				{ duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' }
			);
		});
		cur.msg.classList.remove('swiping');

		const base = 'translate3d(' + m.iconX + 'px,-50%,0)';
		const exit = cur.indicator.animate(
			[
				{ opacity: m.opacity, transform: base + ' scale(' + m.scale + ')' },
				{ opacity: 0, transform: base + ' scale(' + (triggered ? 1.3 : 0.5) + ')' }
			],
			{ duration: triggered ? 240 : 180, easing: 'ease-out', fill: 'forwards' }
		);
		exit.onfinish = () => cur.indicator.remove();

		if (triggered && typeof window.replyToMessage === 'function') {
			window.replyToMessage(cur.id);
		}
	}

	function init() {
		if (initialized) return;
		const box = document.getElementById('messages');
		if (!box) return;
		initialized = true;

		box.addEventListener(
			'touchstart',
			(e) => {
				if ((window.ebSelectMode && window.ebSelectMode.isActive()) || e.touches.length !== 1) return;
				const msg = e.target.closest('.message');
				if (!msg || msg.classList.contains('deleted-message') || !msg.id.startsWith('message-')) return;
				if (e.target.closest('a, button, video, audio, input, textarea')) return;
				const t = e.touches[0];
				active = {
					msg,
					targets: getTargets(msg),
					id: msg.id.replace('message-', ''),
					sx: t.clientX,
					sy: t.clientY,
					origin: 0,
					pull: 0,
					locked: false,
					cancelled: false,
					vibrated: false,
					indicator: null
				};
			},
			{ passive: true }
		);

		box.addEventListener(
			'touchmove',
			(e) => {
				if (!active || active.cancelled || e.touches.length !== 1) return;
				const t = e.touches[0];
				const dx = t.clientX - active.sx;
				const dy = t.clientY - active.sy;

				if (!active.locked) {
					if (Math.abs(dy) > LOCK_SLOP && Math.abs(dy) >= Math.abs(dx)) {
						active.cancelled = true;
						return;
					}
					if (dx > LOCK_SLOP && dx > Math.abs(dy) * 1.2) {
						active.locked = true;
						active.origin = dx;
						active.indicator = createIndicator();
						active.msg.appendChild(active.indicator);
						active.msg.classList.add('swiping');
						active.targets.forEach((el) => {
							el.style.willChange = 'transform';
						});
					} else {
						return;
					}
				}

				if (e.cancelable) e.preventDefault();
				active.pull = Math.max(0, dx - active.origin);

				if (active.pull >= THRESHOLD && !active.vibrated) {
					active.vibrated = true;
					if (navigator.vibrate) navigator.vibrate(12);
				} else if (active.pull < THRESHOLD) {
					active.vibrated = false;
				}

				if (!frame) frame = requestAnimationFrame(render);
			},
			{ passive: false }
		);

		box.addEventListener('touchend', finish, { passive: true });
		box.addEventListener('touchcancel', finish, { passive: true });
	}

	window.ebSwipeReply = { init };
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
