(function () {
	const THRESHOLD = 52;
	const MAX_DRAG = 72;
	let active = null;
	let initialized = false;

	function isMobile() {
		return window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
	}

	function createIndicator() {
		const el = document.createElement('div');
		el.className = 'swipe-reply-indicator';
		el.innerHTML = '<i class="fas fa-reply"></i>';
		return el;
	}

	function getTargets(msg) {
		const list = [];
		const av = msg.querySelector('.message-avatar');
		const ct = msg.querySelector('.message-content');
		if (av && !msg.classList.contains('mine')) list.push(av);
		if (ct) list.push(ct);
		return list.length ? list : [msg];
	}

	function init() {
		if (initialized) return;
		const box = document.getElementById('messages');
		if (!box) return;
		initialized = true;

		box.addEventListener(
			'touchstart',
			(e) => {
				if (!isMobile() || e.touches.length !== 1) return;
				const msg = e.target.closest('.message');
				if (!msg || msg.classList.contains('deleted-message') || !msg.id.startsWith('message-')) return;
				const t = e.touches[0];
				active = {
					msg,
					targets: getTargets(msg),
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
					if (Math.abs(dy) > 16 && Math.abs(dy) > Math.abs(dx) * 1.15) {
						active.cancelled = true;
						return;
					}
					if (dx > 8 && dx > Math.abs(dy)) {
						active.locked = true;
						active.indicator = createIndicator();
						active.msg.appendChild(active.indicator);
					} else {
						return;
					}
				}
				if (e.cancelable) e.preventDefault();
				const clamped = Math.max(0, Math.min(MAX_DRAG, dx));
				active.dx = clamped;
				active.targets.forEach((el) => {
					el.style.transition = 'none';
					el.style.transform = `translateX(${clamped}px)`;
				});
				if (active.indicator) {
					const ratio = Math.min(1, clamped / THRESHOLD);
					active.indicator.style.opacity = String(ratio);
					active.indicator.style.transform = `translateY(-50%) scale(${0.55 + ratio * 0.45})`;
					active.indicator.classList.toggle('ready', clamped >= THRESHOLD);
				}
				if (clamped >= THRESHOLD && !active.vibrated) {
					active.vibrated = true;
					if (navigator.vibrate) navigator.vibrate(14);
				} else if (clamped < THRESHOLD) {
					active.vibrated = false;
				}
			},
			{ passive: false }
		);

		const finish = () => {
			if (!active) return;
			const cur = active;
			active = null;
			const triggered = cur.locked && cur.dx >= THRESHOLD;
			cur.targets.forEach((el) => {
				el.style.transition = 'transform .18s cubic-bezier(.2,.8,.2,1)';
				el.style.transform = '';
			});
			if (cur.indicator) cur.indicator.remove();
			setTimeout(() => {
				cur.targets.forEach((el) => {
					el.style.transition = '';
				});
			}, 200);
			if (triggered && typeof window.replyToMessage === 'function') {
				window.replyToMessage(cur.id);
			}
		};

		box.addEventListener('touchend', finish, { passive: true });
		box.addEventListener('touchcancel', finish, { passive: true });
	}

	window.ebSwipeReply = { init };
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
