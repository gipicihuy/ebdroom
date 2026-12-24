(function () {
  'use strict';

  const catalogue = Object.freeze([
    ['none', 'Tanpa frame'], ['orbit', 'Silver Orbit'], ['sakura', 'Sakura'],
    ['ember', 'Ember'], ['aurora', 'Aurora'], ['luna', 'Luna'],
    ['blackhole', 'Purple Black Hole'],
    ['dragon', 'Crimson Dragon'],
    ['cyber', 'Neon Ronin'],
    ['seraph', 'Seraph Ascendant'],
    ['reaper', 'Void Reaper'],
    ['tide', 'Abyssal Tide'],
    ['gilded', 'Imperial Laurel'],
    ['glacier', 'Frost Crown'],
    ['volt', 'Thunder Ring'],
    ['venom', 'Venom Thorns'],
    ['king', 'KING'],
    ['ambatron', 'Ambatron']
  ]);
  const allowed = new Set(catalogue.map(([id]) => id));
  const overlays = new Map([
    ['king', '<span class="eb-frame-overlay eb-king-emblems" aria-hidden="true"><i></i><i></i><i></i><i></i></span>'],
    ['ambatron', '<span class="eb-frame-overlay" aria-hidden="true"><span class="eb-ambatron-trails"></span><span class="eb-ambatron-portraits"><i></i><i></i><i></i><i></i><i></i></span></span>']
  ]);
  const selector = '[data-avatar-user]';
  const validUser = id => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const clean = id => allowed.has(id) ? id : 'none';
  const cache = new Map();
  const pending = new Set();
  const inflight = new Set();
  let client, account, channel, timer, generation = 0;
  let picker = null;

  // Pause offscreen room avatars rather than spinning hundreds of layers on mobile.
  const roomAnimations = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(entries => {
        for (const entry of entries) entry.target.classList.toggle('eb-frame-offscreen', !entry.isIntersecting);
      })
    : null;

  function paint(el, id) {
    if (!el) return;
    const frame = clean(id);
    const previousFrame = el.dataset.frame;
    if (previousFrame === frame) return;
    el.dataset.frame = frame;
    if (overlays.has(previousFrame)) el.querySelector(':scope > .eb-frame-overlay')?.remove();
    const overlay = overlays.get(frame);
    if (overlay) el.insertAdjacentHTML('beforeend', overlay);
    if (roomAnimations && el.classList.contains('eb-message-frame')) {
      if (el.dataset.frame === 'none') {
        roomAnimations.unobserve(el);
        el.classList.remove('eb-frame-offscreen');
      } else {
        el.classList.add('eb-frame-offscreen');
        roomAnimations.observe(el);
      }
    }
  }

  function releaseRoomAnimations(node) {
    if (!roomAnimations || node.nodeType !== 1 || node.isConnected) return;
    if (node.matches('.eb-message-frame')) roomAnimations.unobserve(node);
    node.querySelectorAll('.eb-message-frame').forEach(el => roomAnimations.unobserve(el));
  }

  function repaint(ids) {
    document.querySelectorAll(selector).forEach(el => {
      if (!ids || ids.has(el.dataset.avatarUser)) paint(el, cache.get(el.dataset.avatarUser)?.frame);
    });
  }

  function request(id, force = false) {
    if (!account || !validUser(id) || inflight.has(id)) return;
    const stored = cache.get(id);
    if (!force && stored && Date.now() - stored.time < 300000) return;
    pending.add(id);
    if (!timer) timer = setTimeout(flush, 55);
  }

  async function flush() {
    timer = null;
    if (!client || !account) return;
    const token = generation;
    const ids = Array.from(pending).slice(0, 100);
    ids.forEach(id => { pending.delete(id); inflight.add(id); });
    if (pending.size) timer = setTimeout(flush, 55);
    if (!ids.length) return;
    const before = new Map(ids.map(id => [id, cache.get(id)]));
    try {
      const { data, error } = await client.from('avatar_decorations').select('user_id,frame_id').in('user_id', ids);
      if (token !== generation) return;
      if (error) throw error;
      const rows = new Map((data || []).map(row => [row.user_id, clean(row.frame_id)]));
      ids.forEach(id => {
        // A realtime update received during the query takes precedence.
        if (cache.get(id) === before.get(id)) cache.set(id, { frame: rows.get(id) || 'none', time: Date.now() });
      });
      repaint(new Set(ids));
    } catch {
      if (token === generation) ids.forEach(id => {
        if (cache.get(id) === before.get(id)) cache.set(id, { frame: before.get(id)?.frame || 'none', time: Date.now() - 240000 });
      });
    } finally {
      if (token === generation) ids.forEach(id => inflight.delete(id));
    }
  }

  function scan(root, force = false) {
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    const visit = el => {
      const id = el.dataset.avatarUser;
      paint(el, cache.get(id)?.frame);
      request(id, force);
    };
    if (root.matches?.(selector)) visit(root);
    root.querySelectorAll(selector).forEach(visit);
  }

  function bind(el, id) {
    if (!el) return;
    el.dataset.avatarUser = validUser(id) ? id : '';
    scan(el);
  }

  function setAccount(nextClient, id) {
    if (client === nextClient && account === id) return;
    generation++;
    clearTimeout(timer); timer = null;
    pending.clear(); inflight.clear(); cache.clear();
    if (channel && client) client.removeChannel(channel);
    channel = null; client = nextClient; account = validUser(id) ? id : null;
    repaint();
    if (!account) return;
    scan(document);
    const token = generation;
    // Defer network subscription outside Supabase's auth-state callback.
    setTimeout(() => {
      if (token !== generation || !account || typeof client.channel !== 'function') return;
      channel = client.channel('avatar-decorations-' + account)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'avatar_decorations' }, event => {
          if (token !== generation) return;
          const user = event.new?.user_id || event.old?.user_id;
          if (!validUser(user)) return;
          cache.set(user, { frame: clean(event.new?.frame_id), time: Date.now() });
          repaint(new Set([user]));
        }).subscribe(status => { if (token === generation && status === 'SUBSCRIBED') scan(document, true); });
    }, 0);
  }

  function updatePreview(src, letter, background) {
    if (!picker) return;
    picker.options.querySelectorAll('.eb-frame-sample').forEach(sample => {
      const img = sample.querySelector('img');
      const initial = sample.querySelector('.eb-frame-initial');
      img.hidden = !src;
      if (src) { if (img.getAttribute('src') !== src) img.setAttribute('src', src); }
      else img.removeAttribute('src');
      initial.hidden = Boolean(src);
      initial.textContent = letter || '?';
      initial.style.background = background || '';
    });
  }

  async function mountPicker(nextClient, id, preview, avatar) {
    const root = document.getElementById('avatarFramePicker');
    if (!root || !validUser(id)) return;
    if (picker?.id === id) return;
    setAccount(nextClient, id);
    const options = root.querySelector('.eb-frame-options');
    const status = root.querySelector('.eb-frame-status');
    const apply = root.querySelector('.eb-frame-apply');
    const state = { id, options, root, saved: 'none', selected: 'none', ready: false, busy: false };
    picker = state;
    options.replaceChildren();
    for (const [frame, label] of catalogue) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'eb-frame-option';
      button.dataset.choice = frame;
      button.setAttribute('aria-pressed', 'false');
      button.innerHTML = '<span class="eb-avatar-frame eb-frame-sample" aria-hidden="true"><img alt="" hidden><span class="eb-frame-initial">?</span></span><span></span>';
      button.lastElementChild.textContent = label;
      paint(button.firstElementChild, frame);
      button.addEventListener('click', () => {
        if (!state.ready || state.busy || picker !== state) return;
        state.selected = frame;
        status.textContent = frame === state.saved ? 'Frame aktif' : 'Belum disimpan';
        render();
      });
      options.append(button);
    }
    function render() {
      if (picker !== state) return;
      options.querySelectorAll('button').forEach(button => {
        button.disabled = !state.ready || state.busy;
        button.setAttribute('aria-pressed', String(button.dataset.choice === state.selected));
      });
      apply.disabled = !state.ready || state.busy || state.selected === state.saved;
      apply.textContent = state.busy ? 'Menyimpan…' : 'Simpan frame';
      paint(avatar, state.selected);
    }
    root.hidden = false;
    status.textContent = 'Memuat frame…';
    updatePreview(preview.src, preview.letter, preview.background);
    render();
    apply.onclick = async () => {
      if (picker !== state || !state.ready || state.busy || state.selected === state.saved) return;
      state.busy = true;
      const chosen = state.selected;
      status.textContent = 'Menyimpan…';
      render();
      try {
        const { error } = await nextClient.from('avatar_decorations').upsert({ user_id: id, frame_id: chosen }, { onConflict: 'user_id' });
        if (error) throw error;
        if (picker !== state) return;
        state.saved = chosen;
        cache.set(id, { frame: chosen, time: Date.now() });
        status.textContent = 'Frame tersimpan';
        repaint(new Set([id]));
      } catch {
        if (picker === state) status.textContent = 'Gagal menyimpan. Coba lagi.';
      } finally {
        state.busy = false;
        render();
      }
    };
    try {
      const { data, error } = await nextClient.from('avatar_decorations').select('frame_id').eq('user_id', id).maybeSingle();
      if (picker !== state) return;
      if (error) throw error;
      state.saved = state.selected = clean(data?.frame_id);
      state.ready = true;
      status.textContent = 'Frame aktif';
    } catch {
      if (picker === state) status.textContent = 'Frame belum tersedia. Muat ulang nanti.';
    }
    render();
  }

  function resetPicker() {
    if (picker) picker.root.hidden = true;
    picker = null;
  }

  new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.removedNodes) releaseRoomAnimations(node);
      for (const node of record.addedNodes) if (node.isConnected) scan(node);
    }
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) scan(document, true); });
  window.ebAvatarFrames = { setAccount, bind, mountPicker, updatePreview, resetPicker };
})();
