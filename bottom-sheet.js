(function () {
	const stack = [];
	let popBound = false;

	function bindGlobal() {
		if (popBound) return;
		popBound = true;
		window.addEventListener('popstate', () => {
			const top = stack[stack.length - 1];
			if (top && top.isOpen()) {
				top._closeFromPop();
			}
		});
		document.addEventListener('keydown', (e) => {
			if (e.key === 'Escape') {
				const top = stack[stack.length - 1];
				if (top && top.isOpen()) top.close();
			}
		});
	}

	function create(opts) {
		bindGlobal();
		const cfg = opts || {};
		const id = cfg.id || 'ebSheet_' + Math.random().toString(36).slice(2, 8);
		const maxHeight = cfg.maxHeight || '85dvh';
		let overlay = null;
		let sheet = null;
		let body = null;
		let drag = null;
		let historyPushed = false;

		function ensure() {
			if (sheet) return;
			overlay = document.createElement('div');
			overlay.className = 'bottom-sheet-overlay';
			overlay.id = id + 'Overlay';
			overlay.addEventListener('click', () => close());

			sheet = document.createElement('div');
			sheet.className = 'bottom-sheet';
			sheet.id = id;
			sheet.style.maxHeight = maxHeight;
			sheet.setAttribute('role', 'dialog');
			sheet.setAttribute('aria-modal', 'true');
			sheet.innerHTML = '<div class="bottom-sheet-handle-wrap"><div class="bottom-sheet-handle"></div></div><div class="bottom-sheet-body"></div>';
			body = sheet.querySelector('.bottom-sheet-body');

			document.body.appendChild(overlay);
			document.body.appendChild(sheet);

			const handleWrap = sheet.querySelector('.bottom-sheet-handle-wrap');

			const onStart = (y, fromBody) => {
				if (fromBody && body.scrollTop > 0) return;
				drag = { sy: y, ly: y, lt: performance.now(), vy: 0, dy: 0, active: false };
			};

			const onMove = (y, e) => {
				if (!drag) return;
				const dy = y - drag.sy;
				if (!drag.active) {
					if (dy > 6) {
						drag.active = true;
						sheet.style.transition = 'none';
					} else {
						return;
					}
				}
				if (dy < 0) {
					drag.dy = 0;
					sheet.style.transform = 'translate3d(-50%,0,0)';
					return;
				}
				if (e && e.cancelable) e.preventDefault();
				const now = performance.now();
				const dt = Math.max(1, now - drag.lt);
				drag.vy = (y - drag.ly) / dt;
				drag.ly = y;
				drag.lt = now;
				drag.dy = dy;
				sheet.style.transform = `translate3d(-50%,${dy}px,0)`;
				overlay.style.opacity = String(Math.max(0.15, 1 - dy / 420));
			};

			const onEnd = () => {
				if (!drag) return;
				const cur = drag;
				drag = null;
				if (!cur.active) return;
				sheet.style.transition = '';
				overlay.style.opacity = '';
				if (cur.dy > 110 || cur.vy > 0.45) {
					close();
				} else {
					sheet.style.transform = '';
				}
			};

			handleWrap.addEventListener(
				'touchstart',
				(e) => {
					if (e.touches.length === 1) onStart(e.touches[0].clientY, false);
				},
				{ passive: true }
			);
			body.addEventListener(
				'touchstart',
				(e) => {
					if (e.touches.length === 1) onStart(e.touches[0].clientY, true);
				},
				{ passive: true }
			);
			sheet.addEventListener(
				'touchmove',
				(e) => {
					if (e.touches.length === 1) onMove(e.touches[0].clientY, e);
				},
				{ passive: false }
			);
			sheet.addEventListener('touchend', onEnd, { passive: true });
			sheet.addEventListener('touchcancel', onEnd, { passive: true });

			handleWrap.addEventListener('pointerdown', (e) => {
				if (e.pointerType === 'touch') return;
				handleWrap.setPointerCapture(e.pointerId);
				onStart(e.clientY, false);
			});
			handleWrap.addEventListener('pointermove', (e) => {
				if (e.pointerType !== 'touch') onMove(e.clientY, e);
			});
			handleWrap.addEventListener('pointerup', (e) => {
				if (e.pointerType !== 'touch') onEnd();
			});
			handleWrap.addEventListener('pointercancel', (e) => {
				if (e.pointerType !== 'touch') onEnd();
			});
		}

		function isOpen() {
			return Boolean(sheet && sheet.classList.contains('open'));
		}

		function open(html) {
			ensure();
			if (typeof html === 'string') body.innerHTML = html;
			body.scrollTop = 0;
			sheet.style.transform = '';
			overlay.style.opacity = '';
			overlay.classList.add('open');
			sheet.classList.add('open');
			if (!stack.includes(api)) stack.push(api);
			if (!history.state || history.state.ebSheetId !== id) {
				history.pushState({ ...(history.state || {}), ebSheetId: id }, '');
				historyPushed = true;
			}
			return body;
		}

		function finishClose(skipHistoryBack) {
			if (!isOpen()) return;
			sheet.style.transform = '';
			overlay.style.opacity = '';
			overlay.classList.remove('open');
			sheet.classList.remove('open');
			const idx = stack.indexOf(api);
			if (idx >= 0) stack.splice(idx, 1);
			if (historyPushed && !skipHistoryBack && history.state && history.state.ebSheetId === id) {
				historyPushed = false;
				history.back();
			} else {
				historyPushed = false;
			}
			if (typeof cfg.onClose === 'function') cfg.onClose();
		}

		function close(skipHistoryBack) {
			finishClose(skipHistoryBack);
		}

		function _closeFromPop() {
			historyPushed = false;
			finishClose(true);
		}

		const api = {
			ensure,
			open,
			close,
			isOpen,
			getBody: () => {
				ensure();
				return body;
			},
			_closeFromPop,
		};
		return api;
	}

	window.ebBottomSheet = { create };
})();
