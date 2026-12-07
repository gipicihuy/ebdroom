(function () {
	const THRESHOLD = 54;
	const MAX_DRAG = 72;
	let active = null;

	function isMobile() {
		return window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 768;
	}

	function createIndicator() {
		const el = document.createElement('div');
		el.className = 'swipe-reply-indicator';
		el.innerHTML = '<i class="fas fa-reply"></i>';
		return el;
	}

	function init() {
		const box = document.getElementById('messages');
		if (!box) return;

		box.addEventListener(
			'touchstart',
			(e) => {
				if (!isMobile() || e.touches.length !== 1) return;
				const msg = e.target.closest('.message');
				if (!msg || msg.classList.contains('deleted-message') || !msg.id.startsWith('message-')) return;
				const t = e.touches[0];
				active = {
					msg,
					id: msg.id.replace('message-', ''),
					sx: t.clientX,
					sy: t.clientY,
					dx: 0,
					locked: false,
					cancelled: false,
					vibrated: false,
					indicator: null,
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
					if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
						active.cancelled = true;
						return;
					}
					if (dx > 12 && dx > Math.abs(dy) * 1.35) {
						active.locked = true;
						active.indicator = createIndicator();
						active.msg.appendChild(active.indicator);
					} else {
						return;
					}
				}
				const clamped = Math.max(0, Math.min(MAX_DRAG, dx));
				active.dx = clamped;
				active.msg.style.transition = 'none';
				active.msg.style.transform = `translateX(${clamped}px)`;
				if (active.indicator) {
					const ratio = Math.min(1, clamped / THRESHOLD);
					active.indicator.style.opacity = String(ratio);
					active.indicator.style.transform = `translateY(-50%) scale(${0.6 + ratio * 0.45})`;
					active.indicator.classList.toggle('ready', clamped >= THRESHOLD);
				}
				if (clamped >= THRESHOLD && !active.vibrated) {
					active.vibrated = true;
					if (navigator.vibrate) navigator.vibrate(14);
				} else if (clamped < THRESHOLD) {
					active.vibrated = false;
				}
			},
			{ passive: true }
		);

		const finish = () => {
			if (!active) return;
			const cur = active;
			active = null;
			const triggered = cur.locked && cur.dx >= THRESHOLD;
			cur.msg.style.transition = 'transform .18s cubic-bezier(.2,.8,.2,1)';
			cur.msg.style.transform = '';
			if (cur.indicator) cur.indicator.remove();
			setTimeout(() => {
				cur.msg.style.transition = '';
			}, 200);
			if (triggered && typeof window.replyToMessage === 'function') {
				window.replyToMessage(cur.id);
			}
		};

		box.addEventListener('touchend', finish, { passive: true });
		box.addEventListener('touchcancel', finish, { passive: true });
	}

	window.ebSwipeReply = { init };
})();
