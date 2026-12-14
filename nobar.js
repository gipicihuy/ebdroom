(function () {
  "use strict";

  const SUPABASE_URL = window.__ENV__ && window.__ENV__.SUPABASE_URL;
  const SUPABASE_ANON_KEY = window.__ENV__ && window.__ENV__.SUPABASE_ANON_KEY;
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || typeof supabase === "undefined") {
    document.body.innerHTML = "<p style='color:#ef4f5a;padding:2rem;font-family:sans-serif'>Konfigurasi Supabase belum dimuat.</p>";
    return;
  }

  const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const NOBAR_API_BASE = ((window.__ENV__ && window.__ENV__.NOBAR_API_URL) || "https://amfinder.web.id/nobar-api").replace(/\/+$/, "");
  let accessToken = "";
  let ws = null;
  let wsReconnectTimer = null;

  async function getAccessToken() {
    if (accessToken) return accessToken;
    const { data } = await sb.auth.getSession();
    accessToken = (data && data.session && data.session.access_token) || "";
    return accessToken;
  }

  async function nobarApi(path, opts) {
    const token = await getAccessToken();
    const o = opts || {};
    const headers = Object.assign({}, o.headers || {}, {
      Authorization: "Bearer " + token,
      "X-Supabase-Key": SUPABASE_ANON_KEY,
    });
    if (o.body && typeof o.body === "object" && !(o.body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(NOBAR_API_BASE + path, {
      method: o.method || "GET",
      headers,
      body: o.body && typeof o.body === "object" && !(o.body instanceof FormData) ? JSON.stringify(o.body) : o.body,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data && data.error) || ("HTTP " + res.status));
    }
    return data;
  }
  const PROXIED_HOSTS = {
    "cdn.zass.in": "/media/zass",
    "athars.space": "/media",
    "cdn.alyaurl.cloud": "/media/alya",
  };

  function toMediaUrl(url) {
    if (!url || typeof url !== "string" || url.startsWith("/media/")) return url || "default-avatar.jpg";
    try {
      const u = new URL(url, window.location.origin);
      if (Object.prototype.hasOwnProperty.call(PROXIED_HOSTS, u.hostname)) {
        return PROXIED_HOSTS[u.hostname] + u.pathname + u.search;
      }
    } catch {}
    return url;
  }

  const AVATAR_COLORS = ["#db7354", "#c4603f", "#78a9d6", "#d97fa0", "#8fd694", "#e9b872", "#a58bd6", "#6fb5a8"];
  function colorForName(name) {
    let h = 0;
    const s = String(name || "U");
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
  }

  function makeAvatarNode(profile, sizeClass) {
    const name = (profile && (profile.display_name || profile.username)) || "User";
    const url = profile && profile.avatar_url ? toMediaUrl(profile.avatar_url) : "";
    if (url) {
      const img = document.createElement("img");
      img.src = url;
      img.alt = name;
      img.onerror = function () {
        const init = document.createElement("div");
        init.className = sizeClass || "nb-member-init";
        init.style.background = colorForName(name);
        init.textContent = name.trim().charAt(0).toUpperCase() || "U";
        if (img.parentNode) img.parentNode.replaceChild(init, img);
      };
      return img;
    }
    const div = document.createElement("div");
    div.className = sizeClass || "nb-member-init";
    div.style.background = colorForName(name);
    div.textContent = name.trim().charAt(0).toUpperCase() || "U";
    return div;
  }

  function formatSec(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return h > 0 ? h + ":" + pad(m) + ":" + pad(r) : m + ":" + pad(r);
  }

  function parseYoutubeUrl(raw) {
    const str = String(raw || "").trim();
    if (!str) return null;
    let u;
    try {
      u = new URL(/^https?:\/\//i.test(str) ? str : "https://" + str);
    } catch {
      return null;
    }
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    let id = "";
    if (host === "youtu.be") {
      id = u.pathname.split("/").filter(Boolean)[0] || "";
    } else if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
      const p = u.pathname.split("/").filter(Boolean);
      if (u.pathname === "/watch" || u.searchParams.has("v")) {
        id = u.searchParams.get("v") || "";
      } else if (p[0] === "shorts" || p[0] === "live" || p[0] === "embed") {
        id = p[1] || "";
      }
    }
    if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) return null;

    let startSec = 0;
    const tParam = u.searchParams.get("t") || u.searchParams.get("start") || "";
    if (/^\d+$/.test(tParam)) {
      startSec = Number(tParam);
    } else if (tParam) {
      const m = tParam.match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i);
      if (m) startSec = (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
    }
    return { videoId: id, startSec: Math.max(0, startSec) };
  }

  async function fetchYoutubeMeta(videoId) {
    const watchUrl = "https://www.youtube.com/watch?v=" + videoId;
    try {
      const res = await fetch("https://www.youtube.com/oembed?url=" + encodeURIComponent(watchUrl) + "&format=json");
      if (res.ok) {
        const j = await res.json();
        return {
          title: String(j.title || "Video YouTube").slice(0, 180),
          thumb: "https://i.ytimg.com/vi/" + videoId + "/mqdefault.jpg",
        };
      }
    } catch {}
    return {
      title: "Video YouTube (" + videoId + ")",
      thumb: "https://i.ytimg.com/vi/" + videoId + "/mqdefault.jpg",
    };
  }

  // DOM refs
  const authScreen = document.getElementById("nbAuthScreen");
  const appEl = document.getElementById("nbApp");
  const backBtn = document.getElementById("nbBackBtn");
  const headerTitle = document.getElementById("nbHeaderTitle");
  const titleWrap = document.getElementById("nbTitleWrap");
  const menuBtn = document.getElementById("nbMenuBtn");
  const lobbyView = document.getElementById("nbLobbyView");
  const roomView = document.getElementById("nbRoomView");
  const myRoomsCard = document.getElementById("nbMyRoomsCard");
  const myRoomsList = document.getElementById("nbMyRoomsList");

  const playerWrap = document.getElementById("nbPlayerWrap");
  const playerShield = document.getElementById("nbPlayerShield");
  const hostBanner = document.getElementById("nbHostBanner");
  const playerControls = document.getElementById("nbPlayerControls");
  const seekBackBtn = document.getElementById("nbSeekBackBtn");
  const centerPlayBtn = document.getElementById("nbCenterPlayBtn");
  const seekFwdBtn = document.getElementById("nbSeekFwdBtn");
  const muteBtn = document.getElementById("nbMuteBtn");
  const fsBtn = document.getElementById("nbFsBtn");
  const playerStateEl = document.getElementById("nbPlayerState");
  const floatLayer = document.getElementById("nbFloatLayer");

  const videoTitleEl = document.getElementById("nbVideoTitle");
  const reqBadge = document.getElementById("nbReqBadge");
  const reqAvatar = document.getElementById("nbReqAvatar");
  const reqText = document.getElementById("nbReqText");
  const syncDot = document.getElementById("nbSyncDot");
  const syncText = document.getElementById("nbSyncText");
  const progressHit = document.getElementById("nbProgressHit");
  const progressFill = document.getElementById("nbProgressFill");
  const scrubTimeEl = document.getElementById("nbScrubTime");
  const timeCur = document.getElementById("nbTimeCur");
  const timeDur = document.getElementById("nbTimeDur");

  const participantsEl = document.getElementById("nbParticipants");
  const queueBtn = document.getElementById("nbQueueBtn");
  const queueBadge = document.getElementById("nbQueueBadge");
  const requestBtn = document.getElementById("nbRequestBtn");
  const inviteBtn = document.getElementById("nbInviteBtn");

  const chatSection = document.getElementById("nbChatSection");
  const chatHead = document.getElementById("nbChatHead");
  const messagesEl = document.getElementById("nbMessages");
  const emptyChatEl = document.getElementById("nbEmptyChat");
  const newMsgChip = document.getElementById("nbNewMsgChip");
  const replyStrip = document.getElementById("nbReplyStrip");
  const replyNameEl = document.getElementById("nbReplyName");
  const replySnippetEl = document.getElementById("nbReplySnippet");
  const cancelReplyBtn = document.getElementById("nbCancelReplyBtn");
  const chatInput = document.getElementById("nbChatInput");
  const charCnt = document.getElementById("nbCharCnt");
  const sendBtn = document.getElementById("nbSendBtn");
  const miniBar = document.getElementById("nbMiniBar");
  const miniThumb = document.getElementById("nbMiniThumb");
  const miniTitle = document.getElementById("nbMiniTitle");
  const miniWatchers = document.getElementById("nbMiniWatchers");
  const miniPlayBtn = document.getElementById("nbMiniPlayBtn");
  const miniNextBtn = document.getElementById("nbMiniNextBtn");

  const fsChatToggle = document.getElementById("nbFsChatToggle");
  const fsToast = document.getElementById("nbFsToast");
  const sheetBackdrop = document.getElementById("nbSheetBackdrop");
  const sheetEl = document.getElementById("nbSheet");
  const sheetBody = document.getElementById("nbSheetBody");
  const toastEl = document.getElementById("nbToast");

  // App state
  let currentUser = null;
  let lastSeekAt = 0;
  let driftClearTimer = null;
  let pendingHostToggle = false;
  let currentProfile = null;
  const profileCache = new Map();
  let roomId = null;
  let room = null;
  let isHost = false;
  let clockOffsetMs = 0; // serverNow - clientNow
  let ytPlayer = null;
  let ytReady = false;
  let loadedVideoId = "";
  let playerDurationCache = 0;
  let userGestureUnlocked = true;
  let localMuted = false;
  let autoMutedByPolicy = false;
  let viewerHasInteracted = false;
  let autoplayCheckTimer = null;

  function markViewerInteracted() {
    viewerHasInteracted = true;
    if (autoMutedByPolicy && ytReady && ytPlayer && !localMutedManual) {
      autoMutedByPolicy = false;
      localMuted = false;
      try { ytPlayer.unMute(); } catch {}
      const ic = document.getElementById("nbMuteIcon");
      if (ic) { ic.setAttribute("data-lucide", "volume-2"); refreshIcons(); }
    }
  }
  let localMutedManual = false;
  document.addEventListener("pointerdown", markViewerInteracted, { passive: true });
  document.addEventListener("keydown", markViewerInteracted, { passive: true });
  let controlsTimer = null;
  let driftTimer = null;
  let progressTimer = null;
  let isScrubbing = false;
  let lastStateWriteAt = 0;
  let queueItems = [];
  let messages = [];
  let messagesById = new Map();
  let presenceUsers = new Map();
  let replyTarget = null;
  let unreadCount = 0;
  let lastChatSentAt = 0;
  let lastReqSentAt = 0;
  let lastSysKey = "";
  let lastSysEl = null;
  let lastSysCount = 0;
  let fsChatOpen = false;
  const speakingUntil = new Map();
  let toastTimer = null;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2500);
  }

  function refreshIcons() {
    if (typeof lucide !== "undefined" && lucide.createIcons) {
      lucide.createIcons();
    }
  }

  function getRoomParam() {
    const p = new URLSearchParams(window.location.search);
    const r = (p.get("room") || "").trim();
    return /^[a-z0-9_-]{3,36}$/i.test(r) ? r : null;
  }

  async function ensureProfile(uid) {
    if (!uid) return { id: uid, display_name: "User", avatar_url: "" };
    if (profileCache.has(uid)) return profileCache.get(uid);
    const { data } = await sb.from("profiles").select("id,display_name,avatar_url,username").eq("id", uid).maybeSingle();
    const prof = data || { id: uid, display_name: "User", avatar_url: "" };
    profileCache.set(uid, prof);
    return prof;
  }

  async function measureClockOffset() {
    try {
      const t0 = Date.now();
      const res = await fetch(NOBAR_API_BASE + "/time");
      const data = await res.json();
      const t1 = Date.now();
      if (data && data.serverNow) {
        const srv = Number(data.serverNow);
        if (!Number.isNaN(srv)) {
          clockOffsetMs = srv - Math.round((t0 + t1) / 2);
        }
      }
    } catch {}
  }

  function serverNow() {
    return Date.now() + clockOffsetMs;
  }

  // Auth handlers
  document.getElementById("nbEmailLoginBtn").addEventListener("click", async () => {
    const email = document.getElementById("nbLoginEmail").value.trim();
    const password = document.getElementById("nbLoginPass").value;
    if (!email || !password) return showToast("Isi email & password dulu");
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) showToast(error.message);
  });

  document.getElementById("nbGoogleLoginBtn").addEventListener("click", async () => {
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.href },
    });
    if (error) showToast(error.message);
  });

  // Bottom sheet helpers
  function openSheet(renderFn) {
    sheetBody.innerHTML = "";
    renderFn(sheetBody);
    sheetBackdrop.hidden = false;
    refreshIcons();
  }

  function closeSheet() {
    sheetBackdrop.hidden = true;
    sheetBody.innerHTML = "";
  }

  sheetBackdrop.addEventListener("click", (e) => {
    if (e.target === sheetBackdrop) closeSheet();
  });

  let sheetTouchY = 0;
  sheetEl.addEventListener("touchstart", (e) => {
    sheetTouchY = e.touches[0].clientY;
  }, { passive: true });
  sheetEl.addEventListener("touchmove", (e) => {
    if (sheetEl.scrollTop <= 0 && e.touches[0].clientY - sheetTouchY > 75) {
      closeSheet();
    }
  }, { passive: true });

  // Lobby logic
  async function initLobby() {
    lobbyView.hidden = false;
    roomView.hidden = true;
    headerTitle.textContent = "Nobar YouTube";
    headerTitle.classList.remove("editable");

    let myRooms = [];
    try {
      const res = await nobarApi("/rooms/mine");
      myRooms = res.rooms || [];
    } catch {}

    if (myRooms && myRooms.length > 0) {
      myRoomsCard.hidden = false;
      myRoomsList.innerHTML = "";
      myRooms.forEach((r) => {
        const row = document.createElement("div");
        row.className = "nb-my-room-item";
        const meta = document.createElement("div");
        meta.className = "nb-my-room-meta";
        const b = document.createElement("b");
        b.textContent = r.title;
        const sm = document.createElement("small");
        sm.textContent = r.id.slice(0, 8) + "…";
        meta.append(b, sm);

        const openBtn = document.createElement("button");
        openBtn.type = "button";
        openBtn.className = "nb-mini-pill";
        openBtn.textContent = "Buka";
        openBtn.onclick = () => { window.location.href = "/nobar?room=" + encodeURIComponent(r.id); };

        const endBtn = document.createElement("button");
        endBtn.type = "button";
        endBtn.className = "nb-mini-pill danger";
        endBtn.textContent = "Akhiri";
        endBtn.onclick = async () => {
          await nobarApi("/rooms/" + encodeURIComponent(r.id), {
            method: "PATCH",
            body: { is_active: false },
          });
          initLobby();
        };

        row.append(meta, openBtn, endBtn);
        myRoomsList.appendChild(row);
      });
    } else {
      myRoomsCard.hidden = true;
    }
  }

  document.getElementById("nbCreateBtn").addEventListener("click", async () => {
    const title = document.getElementById("nbCreateTitle").value.trim() || "Ruang Nobar";
    const videoRaw = document.getElementById("nbCreateVideo").value.trim();
    let parsed = null;
    if (videoRaw) {
      parsed = parseYoutubeUrl(videoRaw);
      if (!parsed) return showToast("Link YouTube tidak valid");
    }

    const btn = document.getElementById("nbCreateBtn");
    btn.disabled = true;
    try {
      let initialState = {};
      let vidTitle = "";
      if (parsed) {
        const meta = await fetchYoutubeMeta(parsed.videoId);
        vidTitle = meta.title;
        initialState = {
          video_id: parsed.videoId,
          title: vidTitle,
          requested_by: currentUser.id,
          status: "playing",
          position: parsed.startSec || 0,
          updated_at: serverNow(),
          rate: 1,
        };
      }

      const res = await nobarApi("/rooms", {
        method: "POST",
        body: {
          title: title.slice(0, 80),
          state: initialState,
          requested_by_name: (currentProfile && (currentProfile.display_name || currentProfile.username)) || "Host",
          requested_by_avatar: (currentProfile && currentProfile.avatar_url) || null,
        },
      });
      const created = res && res.room;
      if (!created || !created.id) throw new Error("Gagal membuat ruang");
      if (parsed) {
        await nobarApi("/rooms/" + encodeURIComponent(created.id) + "/queue", {
          method: "POST",
          body: {
            video_id: parsed.videoId,
            title: vidTitle,
            requested_by_name: (currentProfile && (currentProfile.display_name || currentProfile.username)) || "Host",
            requested_by_avatar: (currentProfile && currentProfile.avatar_url) || null,
            status: "approved",
          },
        });
      }
      window.location.href = "/nobar?room=" + encodeURIComponent(created.id);
    } catch (err) {
      showToast(err && err.message ? err.message : "Gagal membuat ruang");
      btn.disabled = false;
    }
  });

  document.getElementById("nbJoinBtn").addEventListener("click", () => {
    const raw = document.getElementById("nbJoinInput").value.trim();
    if (!raw) return showToast("Tempel link atau ID ruang dulu");
    let targetId = raw;
    try {
      const u = new URL(raw, window.location.origin);
      if (u.searchParams.get("room")) targetId = u.searchParams.get("room");
    } catch {}
    if (!/^[a-z0-9_-]{3,36}$/i.test(targetId)) {
      return showToast("ID ruang tidak valid");
    }
    window.location.href = "/nobar?room=" + encodeURIComponent(targetId);
  });

  // YouTube IFrame API Loader
  function loadYoutubeApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearInterval(poll);
        resolve();
      };
      const poll = setInterval(() => {
        if (window.YT && window.YT.Player) finish();
      }, 250);
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prev) prev();
        finish();
      };
      if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
        const s = document.createElement("script");
        s.src = "https://www.youtube.com/iframe_api";
        document.head.appendChild(s);
      }
    });
  }

  function setPlayerOverlay(type, message, actionLabel, onAction) {
    playerStateEl.innerHTML = "";
    if (!type) {
      playerStateEl.hidden = true;
      return;
    }
    playerStateEl.hidden = false;
    playerStateEl.classList.toggle("is-buffering", type === "buffering");
    if (type === "buffering") {
      const sp = document.createElement("div");
      sp.className = "nb-spinner";
      playerStateEl.appendChild(sp);
    }
    if (message) {
      const p = document.createElement("p");
      p.textContent = message;
      playerStateEl.appendChild(p);
    }
    if (actionLabel && onAction) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "nb-state-btn";
      b.textContent = actionLabel;
      b.onclick = onAction;
      playerStateEl.appendChild(b);
    }
  }

  function setSyncStatus(mode) {
    clearTimeout(driftClearTimer);
    syncDot.className = "nb-sync-dot" + (mode === "drift" ? " drift" : mode === "down" ? " down" : "");
    syncText.textContent = mode === "drift" ? "Menyusul..." : mode === "down" ? "Terputus" : "Tersinkron";
    if (mode === "drift") {
      driftClearTimer = setTimeout(() => {
        if (syncDot.classList.contains("drift")) setSyncStatus("ok");
      }, 2500);
    }
  }

  function expectedPositionOf(st) {
    if (!st || !st.video_id) return 0;
    const base = Number(st.position) || 0;
    if (st.status !== "playing") return base;
    const rate = Number(st.rate) || 1;
    const elapsed = Math.max(0, (serverNow() - (Number(st.updated_at) || serverNow())) / 1000);
    return base + elapsed * rate;
  }

  // Host publishes new state via WebSocket + SQLite persistence
  async function publishHostState(nextState, forceDb) {
    if (!isHost || !room) return;
    room.state = nextState;
    renderVideoInfo();
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "state", patch: { state: nextState } }));
      return;
    }
    const now = Date.now();
    if (forceDb || now - lastStateWriteAt > 800) {
      lastStateWriteAt = now;
      await nobarApi("/rooms/" + encodeURIComponent(room.id), {
        method: "PATCH",
        body: { state: nextState },
      }).catch(() => {});
    }
  }

  function applyRoomStateToPlayer(st) {
    if (!ytReady || !ytPlayer) return;
    if (!st || !st.video_id) {
      setPlayerOverlay(
        "empty",
        "Belum ada video. Host bisa menambahkan link YouTube.",
        isHost ? "Tambah video" : null,
        isHost ? () => openRequestSheet() : null,
      );
      return;
    }

    const targetPos = expectedPositionOf(st);

    if (loadedVideoId !== st.video_id) {
      loadedVideoId = st.video_id;
      playerDurationCache = 0;
      lastSeekAt = Date.now();
      setPlayerOverlay("buffering");
      if (st.status === "playing") {
        if (!isHost && !viewerHasInteracted) {
          try {
            ytPlayer.mute();
            localMuted = true;
            autoMutedByPolicy = true;
            const ic = document.getElementById("nbMuteIcon");
            if (ic) { ic.setAttribute("data-lucide", "volume-x"); refreshIcons(); }
          } catch {}
        }
        ytPlayer.loadVideoById({ videoId: st.video_id, startSeconds: Math.floor(targetPos) });
        scheduleAutoplayFallback();
      } else {
        ytPlayer.cueVideoById({ videoId: st.video_id, startSeconds: Math.floor(targetPos) });
      }
      return;
    }

    if (st.status === "playing") {
      if (!isHost && !viewerHasInteracted) {
        try {
          ytPlayer.mute();
          localMuted = true;
          autoMutedByPolicy = true;
          const ic = document.getElementById("nbMuteIcon");
          if (ic) { ic.setAttribute("data-lucide", "volume-x"); refreshIcons(); }
        } catch {}
      }
      const pState = typeof ytPlayer.getPlayerState === "function" ? ytPlayer.getPlayerState() : -1;
      if (pState === YT.PlayerState.UNSTARTED || pState === YT.PlayerState.CUED) {
        lastSeekAt = Date.now();
        ytPlayer.playVideo();
        scheduleAutoplayFallback();
      } else {
        const curTime = typeof ytPlayer.getCurrentTime === "function" ? ytPlayer.getCurrentTime() : 0;
        if (Math.abs(curTime - targetPos) > 0.7 && Date.now() - lastSeekAt > 900) {
          lastSeekAt = Date.now();
          setSyncStatus("drift");
          ytPlayer.seekTo(targetPos, true);
        }
        if (pState !== YT.PlayerState.PLAYING) {
          ytPlayer.playVideo();
          scheduleAutoplayFallback();
        }
      }
      setPlayerOverlay(null);
    } else if (st.status === "ended") {
      ytPlayer.pauseVideo();
      setPlayerOverlay("ended", "Selesai. Minta video berikutnya?", "Minta video", () => openRequestSheet());
    } else {
      ytPlayer.pauseVideo();
      const curTime = typeof ytPlayer.getCurrentTime === "function" ? ytPlayer.getCurrentTime() : 0;
      if (Math.abs(curTime - targetPos) > 0.3) {
        lastSeekAt = Date.now();
        ytPlayer.seekTo(targetPos, true);
      }
      setPlayerOverlay(null);
    }
  }

  async function renderVideoInfo() {
    const st = (room && room.state) || {};
    videoTitleEl.textContent = st.title || "Menunggu video...";
    miniTitle.textContent = st.title || room.title;
    if (st.video_id) {
      miniThumb.src = "https://i.ytimg.com/vi/" + st.video_id + "/mqdefault.jpg";
    }
    if (st.requested_by && st.requested_by !== room.host_id) {
      const prof = await ensureProfile(st.requested_by);
      reqBadge.hidden = false;
      reqAvatar.src = toMediaUrl(prof.avatar_url || "default-avatar.jpg");
      reqText.textContent = "Diminta " + (prof.display_name || "User");
    } else {
      reqBadge.hidden = true;
    }

    const playIcon = st.status === "playing" ? "pause" : "play";
    document.getElementById("nbCenterPlayIcon").setAttribute("data-lucide", playIcon);
    document.getElementById("nbMiniPlayIcon").setAttribute("data-lucide", playIcon);
    if (isHost && st.video_id && st.status !== "playing") {
      clearTimeout(controlsTimer);
      playerControls.classList.remove("hidden-ctrl");
    }
    refreshIcons();
  }

  function showHostControls() {
    playerControls.classList.remove("hidden-ctrl");
    clearTimeout(controlsTimer);
    if (room && room.state && room.state.status === "playing") {
      controlsTimer = setTimeout(() => {
        playerControls.classList.add("hidden-ctrl");
      }, 3000);
    }
  }

  function scheduleAutoplayFallback() {
    clearTimeout(autoplayCheckTimer);
    autoplayCheckTimer = setTimeout(() => {
      if (!ytReady || !ytPlayer || !room || !room.state || room.state.status !== "playing") return;
      const pState = typeof ytPlayer.getPlayerState === "function" ? ytPlayer.getPlayerState() : -1;
      if (pState !== YT.PlayerState.PLAYING && pState !== YT.PlayerState.BUFFERING) {
        try {
          ytPlayer.mute();
          localMuted = true;
          autoMutedByPolicy = true;
          document.getElementById("nbMuteIcon").setAttribute("data-lucide", "volume-x");
          refreshIcons();
          ytPlayer.playVideo();
          showToast("Ketuk layar untuk menyalakan suara");
        } catch {}
      }
    }, 400);
  }

  playerShield.addEventListener("click", () => {
    if (autoMutedByPolicy && ytReady && ytPlayer) {
      autoMutedByPolicy = false;
      localMuted = false;
      localMutedManual = false;
      ytPlayer.unMute();
      document.getElementById("nbMuteIcon").setAttribute("data-lucide", "volume-2");
      refreshIcons();
      showToast("Suara dinyalakan");
      if (!isHost) return;
    }
    if (isHost) {
      void hostTogglePlay();
    } else {
      showToast("Hanya host yang mengontrol video");
    }
  });

  playerControls.addEventListener("click", (e) => {
    if (isHost && e.target === playerControls) {
      void hostTogglePlay();
    }
  });

  async function hostTogglePlay() {
    if (!isHost) return;
    if (!ytReady || !ytPlayer) {
      pendingHostToggle = true;
      showToast("Menyiapkan video...");
      return;
    }
    userGestureUnlocked = true;
    const st = (room && room.state) || {};
    if (!st.video_id) return openRequestSheet();
    const cur = ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0;
    const rawDur = ytPlayer.getDuration ? Number(ytPlayer.getDuration()) : 0;
    if (Number.isFinite(rawDur) && rawDur > 0) playerDurationCache = rawDur;
    const nextStatus = st.status === "playing" ? "paused" : "playing";
    const nextState = {
      ...st,
      status: nextStatus,
      position: cur,
      duration: playerDurationCache || st.duration || 0,
      updated_at: serverNow(),
      rate: 1,
    };
    applyRoomStateToPlayer(nextState);
    showHostControls();
    await publishHostState(nextState, true);
  }

  async function hostSeekBy(deltaSec) {
    if (!isHost || !ytReady || !ytPlayer) return;
    const st = (room && room.state) || {};
    if (!st.video_id) return;
    const dur = ytPlayer.getDuration ? ytPlayer.getDuration() : 0;
    const cur = ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0;
    const nextPos = Math.max(0, Math.min(dur || 99999, cur + deltaSec));
    const nextState = { ...st, position: nextPos, updated_at: serverNow() };
    ytPlayer.seekTo(nextPos, true);
    showHostControls();
    await publishHostState(nextState, true);
  }

  centerPlayBtn.addEventListener("click", hostTogglePlay);
  miniPlayBtn.addEventListener("click", hostTogglePlay);
  seekBackBtn.addEventListener("click", () => hostSeekBy(-10));
  seekFwdBtn.addEventListener("click", () => hostSeekBy(10));

  muteBtn.addEventListener("click", () => {
    if (!ytReady || !ytPlayer) return;
    localMuted = !localMuted;
    localMutedManual = localMuted;
    autoMutedByPolicy = false;
    if (localMuted) ytPlayer.mute();
    else ytPlayer.unMute();
    document.getElementById("nbMuteIcon").setAttribute("data-lucide", localMuted ? "volume-x" : "volume-2");
    refreshIcons();
  });

  fsBtn.addEventListener("click", async () => {
    const entering = !appEl.classList.contains("is-fullscreen");
    appEl.classList.toggle("is-fullscreen", entering);
    if (entering) {
      try { if (appEl.requestFullscreen) await appEl.requestFullscreen(); } catch {}
      try { if (screen.orientation && screen.orientation.lock) await screen.orientation.lock("landscape"); } catch {}
    } else {
      try { if (document.fullscreenElement) await document.exitFullscreen(); } catch {}
      try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch {}
    }
    document.getElementById("nbFsIcon").setAttribute("data-lucide", entering ? "minimize-2" : "maximize-2");
    refreshIcons();
  });

  // Progress bar (host scrub - AM Finder style)
  function startProgressLoop() {
    clearInterval(progressTimer);
    progressTimer = setInterval(() => {
      if (!ytReady || !ytPlayer || isScrubbing) return;
      const rawDur = typeof ytPlayer.getDuration === "function" ? Number(ytPlayer.getDuration()) : 0;
      if (Number.isFinite(rawDur) && rawDur > 0) playerDurationCache = rawDur;
      const dur = playerDurationCache || Number(room && room.state && room.state.duration) || 0;
      const cur = typeof ytPlayer.getCurrentTime === "function" ? Number(ytPlayer.getCurrentTime()) || 0 : 0;
      const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
      progressFill.style.width = pct + "%";
      timeCur.textContent = formatSec(cur);
      timeDur.textContent = dur > 0 ? formatSec(dur) : "--:--";
    }, 250);
  }

  progressHit.addEventListener("pointerdown", (e) => {
    if (!isHost || !ytReady || !ytPlayer) return;
    const rawDur = ytPlayer.getDuration ? Number(ytPlayer.getDuration()) : 0;
    if (Number.isFinite(rawDur) && rawDur > 0) playerDurationCache = rawDur;
    const dur = playerDurationCache || 0;
    if (dur <= 0) return;

    isScrubbing = true;
    progressHit.classList.add("is-scrubbing");
    if (progressHit.setPointerCapture) {
      try { progressHit.setPointerCapture(e.pointerId); } catch {}
    }

    const seekFromEvent = (ev) => {
      const rect = progressHit.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (ev.clientX - rect.left) / Math.max(1, rect.width)));
      progressFill.style.width = ratio * 100 + "%";
      const targetSec = ratio * dur;
      timeCur.textContent = formatSec(targetSec);
      if (scrubTimeEl) {
        scrubTimeEl.textContent = formatSec(targetSec) + " / " + formatSec(dur);
        scrubTimeEl.hidden = false;
      }
      return ratio;
    };
    seekFromEvent(e);
    const onMove = (ev) => seekFromEvent(ev);
    const onUp = async (ev) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      const ratio = seekFromEvent(ev);
      isScrubbing = false;
      progressHit.classList.remove("is-scrubbing");
      if (scrubTimeEl) scrubTimeEl.hidden = true;
      const nextPos = ratio * dur;
      lastSeekAt = Date.now();
      ytPlayer.seekTo(nextPos, true);
      const st = (room && room.state) || {};
      const nextState = { ...st, position: nextPos, updated_at: serverNow() };
      await publishHostState(nextState, true);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  });

  // Drift check loop (every 1.5s: host anchors real clock, viewers stay synced)
  function startDriftLoop() {
    clearInterval(driftTimer);
    driftTimer = setInterval(() => {
      if (!room || !room.state || !ytReady || !ytPlayer) return;
      const st = room.state;
      if (isHost) {
        if (st.status === "playing" && st.video_id && ytPlayer.getPlayerState && ytPlayer.getPlayerState() === YT.PlayerState.PLAYING) {
          const cur = Number(ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0) || 0;
          const exp = expectedPositionOf(st);
          const needDur = playerDurationCache > 0 && !st.duration;
          if (Math.abs(exp - cur) > 0.6 || needDur) {
            void publishHostState({
              ...st,
              position: cur,
              duration: playerDurationCache || st.duration || 0,
              updated_at: serverNow(),
            }, false);
          }
        }
        return;
      }
      if (!userGestureUnlocked) return;
      if (st.status !== "playing" || !st.video_id) return;
      if (Date.now() - lastSeekAt < 2500) return;
      const pState = typeof ytPlayer.getPlayerState === "function" ? ytPlayer.getPlayerState() : -1;
      if (pState === YT.PlayerState.BUFFERING) return;
      if (pState === YT.PlayerState.UNSTARTED || pState === YT.PlayerState.PAUSED || pState === YT.PlayerState.CUED) {
        if (!viewerHasInteracted) {
          try {
            ytPlayer.mute();
            localMuted = true;
            autoMutedByPolicy = true;
            const ic = document.getElementById("nbMuteIcon");
            if (ic) { ic.setAttribute("data-lucide", "volume-x"); refreshIcons(); }
          } catch {}
        }
        ytPlayer.playVideo();
        scheduleAutoplayFallback();
        return;
      }
      if (pState !== YT.PlayerState.PLAYING) return;
      const expected = expectedPositionOf(st);
      const cur = ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0;
      if (Math.abs(expected - cur) > 1.0) {
        lastSeekAt = Date.now();
        setSyncStatus("drift");
        ytPlayer.seekTo(expected, true);
      }
    }, 1500);
  }

  // Queue helpers
  async function loadQueue() {
    const res = await nobarApi("/rooms/" + encodeURIComponent(room.id) + "/queue").catch(() => ({ queue: [] }));
    const all = res.queue || [];
    queueItems = all.filter((q) => q.status === "pending" || q.status === "approved");
    const badgeCount = isHost
      ? queueItems.length
      : queueItems.filter((q) => q.status === "approved").length;
    queueBadge.hidden = badgeCount === 0;
    queueBadge.textContent = String(badgeCount);
  }

  async function hostPlayQueueItem(item) {
    if (!isHost || !item) return;
    userGestureUnlocked = true;
    await nobarApi("/rooms/" + encodeURIComponent(room.id) + "/queue/" + encodeURIComponent(item.id), {
      method: "PATCH",
      body: { status: "played" },
    });
    const nextState = {
      video_id: item.video_id,
      title: item.title,
      requested_by: item.requested_by,
      status: "playing",
      position: 0,
      updated_at: serverNow(),
      rate: 1,
    };
    await publishHostState(nextState, true);
    applyRoomStateToPlayer(nextState);
    await loadQueue();
  }

  async function hostPlayNextInQueue() {
    if (!isHost) return;
    await loadQueue();
    const next = queueItems.find((q) => q.status === "approved");
    if (next) {
      await hostPlayQueueItem(next);
    } else {
      const st = (room && room.state) || {};
      await publishHostState({ ...st, status: "ended", updated_at: serverNow() }, true);
      applyRoomStateToPlayer(room.state);
    }
  }

  miniNextBtn.addEventListener("click", hostPlayNextInQueue);

  function openQueueSheet() {
    openSheet(async (body) => {
      const h = document.createElement("h3");
      h.textContent = "Antrian video";
      body.appendChild(h);

      const st = (room && room.state) || {};
      if (st.video_id) {
        const curCard = document.createElement("div");
        curCard.className = "nb-queue-item";
        const img = document.createElement("img");
        img.src = "https://i.ytimg.com/vi/" + st.video_id + "/mqdefault.jpg";
        img.alt = "";
        const meta = document.createElement("div");
        meta.className = "nb-queue-meta";
        const b = document.createElement("b");
        b.textContent = st.title || "Sedang diputar";
        const sm = document.createElement("small");
        sm.textContent = "Sedang diputar";
        meta.append(b, sm);
        curCard.append(img, meta);
        body.appendChild(curCard);
      }

      if (queueItems.length === 0) {
        const p = document.createElement("p");
        p.className = "nb-sub";
        p.textContent = "Antrian kosong. Tap Minta video untuk menambahkan.";
        body.appendChild(p);
        return;
      }

      for (const item of queueItems) {
        if (!isHost && item.status !== "approved") continue;
        const prof = await ensureProfile(item.requested_by);
        const row = document.createElement("div");
        row.className = "nb-queue-item";
        const img = document.createElement("img");
        img.src = "https://i.ytimg.com/vi/" + item.video_id + "/mqdefault.jpg";
        img.alt = "";
        const meta = document.createElement("div");
        meta.className = "nb-queue-meta";
        const b = document.createElement("b");
        b.textContent = item.title;
        const sm = document.createElement("small");
        sm.textContent = (item.status === "pending" ? "[Menunggu] " : "") + (item.requested_by === room.host_id ? "Ditambahkan host" : "Diminta " + (prof.display_name || "User"));
        meta.append(b, sm);
        row.append(img, meta);

        if (isHost) {
          const btns = document.createElement("div");
          btns.className = "nb-queue-btns";
          if (item.status === "pending") {
            const okB = document.createElement("button");
            okB.type = "button";
            okB.className = "nb-icon-sm";
            okB.title = "Setujui";
            okB.innerHTML = '<i data-lucide="check"></i>';
            okB.onclick = async () => {
              await nobarApi("/rooms/" + encodeURIComponent(room.id) + "/queue/" + encodeURIComponent(item.id), {
                method: "PATCH",
                body: { status: "approved" },
              });
              await loadQueue();
              openQueueSheet();
            };
            btns.appendChild(okB);
          } else {
            const playB = document.createElement("button");
            playB.type = "button";
            playB.className = "nb-icon-sm";
            playB.title = "Putar sekarang";
            playB.innerHTML = '<i data-lucide="play"></i>';
            playB.onclick = async () => {
              closeSheet();
              await hostPlayQueueItem(item);
            };
            btns.appendChild(playB);
          }
          const delB = document.createElement("button");
          delB.type = "button";
          delB.className = "nb-icon-sm";
          delB.title = "Hapus";
          delB.innerHTML = '<i data-lucide="trash-2"></i>';
          delB.onclick = async () => {
            await nobarApi("/rooms/" + encodeURIComponent(room.id) + "/queue/" + encodeURIComponent(item.id), {
              method: "DELETE",
            });
            await loadQueue();
            openQueueSheet();
          };
          btns.appendChild(delB);
          row.appendChild(btns);
        }
        body.appendChild(row);
      }
      refreshIcons();
    });
  }

  function openRequestSheet() {
    openSheet((body) => {
      const h = document.createElement("h3");
      h.textContent = "Minta video YouTube";
      const inp = document.createElement("input");
      inp.type = "url";
      inp.className = "nb-input";
      inp.placeholder = "Tempel link YouTube (watch, youtu.be, shorts)";

      const prevBox = document.createElement("div");
      prevBox.className = "nb-queue-item";
      prevBox.hidden = true;

      const sendReqBtn = document.createElement("button");
      sendReqBtn.type = "button";
      sendReqBtn.className = "nb-btn-primary";
      sendReqBtn.textContent = "Kirim";
      sendReqBtn.disabled = true;

      let previewMeta = null;
      let parsedCache = null;

      inp.addEventListener("input", async () => {
        const parsed = parseYoutubeUrl(inp.value);
        parsedCache = parsed;
        if (!parsed) {
          prevBox.hidden = true;
          sendReqBtn.disabled = true;
          return;
        }
        previewMeta = await fetchYoutubeMeta(parsed.videoId);
        prevBox.innerHTML = "";
        const im = document.createElement("img");
        im.src = previewMeta.thumb;
        im.alt = "";
        const mt = document.createElement("div");
        mt.className = "nb-queue-meta";
        const b = document.createElement("b");
        b.textContent = previewMeta.title;
        mt.appendChild(b);
        prevBox.append(im, mt);
        prevBox.hidden = false;
        sendReqBtn.disabled = false;
      });

      sendReqBtn.onclick = async () => {
        if (!parsedCache) return;
        const now = Date.now();
        if (now - lastReqSentAt < 2500) return showToast("Tunggu sebentar sebelum minta lagi");
        lastReqSentAt = now;
        sendReqBtn.disabled = true;
        const status = isHost ? "approved" : "pending";
        try {
          await nobarApi("/rooms/" + encodeURIComponent(room.id) + "/queue", {
            method: "POST",
            body: {
              video_id: parsedCache.videoId,
              title: (previewMeta && previewMeta.title) || "Video YouTube",
              requested_by_name: (currentProfile && (currentProfile.display_name || currentProfile.username)) || "Pengguna",
              requested_by_avatar: (currentProfile && currentProfile.avatar_url) || null,
              status,
            },
          });
        } catch (err) {
          showToast("Gagal mengirim permintaan: " + (err && err.message ? err.message : "error"));
          sendReqBtn.disabled = false;
          return;
        }
        closeSheet();
        await loadQueue();
        if (isHost && (!room.state || !room.state.video_id)) {
          await hostPlayNextInQueue();
        } else {
          showToast(isHost ? "Ditambahkan ke antrian" : "Permintaan dikirim ke host");
        }
      };

      body.append(h, inp, prevBox, sendReqBtn);
      setTimeout(() => inp.focus(), 60);
    });
  }

  queueBtn.addEventListener("click", openQueueSheet);
  requestBtn.addEventListener("click", openRequestSheet);
  inviteBtn.addEventListener("click", async () => {
    const shareUrl = window.location.origin + "/nobar?room=" + encodeURIComponent(room.id);
    if (navigator.share) {
      try {
        await navigator.share({ title: room.title + " — Nobar EBD Room", url: shareUrl });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast("Link undangan disalin");
    } catch {
      showToast(shareUrl);
    }
  });

  // Participants rendering
  function renderParticipants() {
    const list = Array.from(presenceUsers.values());
    list.sort((a, b) => (a.id === room.host_id ? -1 : b.id === room.host_id ? 1 : 0));

    const hostPresent = list.some((u) => u.id === room.host_id);
    hostBanner.hidden = hostPresent || isHost;
    miniWatchers.textContent = list.length + " menonton";

    participantsEl.innerHTML = "";
    const shown = list.slice(0, 6);
    const extra = Math.max(0, list.length - 6);
    const now = Date.now();

    shown.forEach((u) => {
      const card = document.createElement("div");
      card.className = "nb-member" + ((speakingUntil.get(u.id) || 0) > now ? " speaking" : "");
      const wrap = document.createElement("div");
      wrap.className = "nb-member-av-wrap";
      wrap.appendChild(makeAvatarNode(u, "nb-member-init"));
      if (u.id === room.host_id) {
        const cr = document.createElement("span");
        cr.className = "nb-crown";
        cr.title = "Host";
        cr.textContent = "👑";
        wrap.appendChild(cr);
      }
      const nm = document.createElement("span");
      nm.className = "nb-member-name";
      nm.textContent = u.display_name || "User";
      card.append(wrap, nm);
      if (u.id === room.host_id) {
        const tag = document.createElement("span");
        tag.className = "nb-member-host-tag";
        tag.textContent = "Host";
        card.appendChild(tag);
      }
      participantsEl.appendChild(card);
    });

    if (list.length <= 1) {
      const inv = document.createElement("button");
      inv.type = "button";
      inv.className = "nb-member nb-member-invite";
      inv.setAttribute("aria-label", "Undang teman");
      const circle = document.createElement("div");
      circle.className = "nb-more-circle";
      circle.textContent = "+";
      const lbl = document.createElement("span");
      lbl.className = "nb-member-name";
      lbl.textContent = "Undang";
      inv.append(circle, lbl);
      inv.onclick = () => document.getElementById("nbInviteBtn").click();
      participantsEl.appendChild(inv);
    }

    if (extra > 0) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "nb-member";
      const circle = document.createElement("div");
      circle.className = "nb-more-circle";
      circle.textContent = "+" + extra;
      const lbl = document.createElement("span");
      lbl.className = "nb-member-name";
      lbl.textContent = "lainnya";
      more.append(circle, lbl);
      more.onclick = () => openParticipantsSheet(list);
      participantsEl.appendChild(more);
    }
  }

  function openParticipantsSheet(list) {
    openSheet((body) => {
      const h = document.createElement("h3");
      h.textContent = "Peserta (" + list.length + ")";
      body.appendChild(h);
      list.forEach((u) => {
        const row = document.createElement("div");
        row.className = "nb-sheet-item";
        const av = makeAvatarNode(u, "nb-msg-av-init");
        av.style.width = "36px";
        av.style.height = "36px";
        const span = document.createElement("span");
        span.style.flex = "1";
        span.textContent = (u.display_name || "User") + (u.id === room.host_id ? " (Host)" : "");
        row.append(av, span);
        body.appendChild(row);
      });
    });
  }

  // Room menu (...)
  menuBtn.addEventListener("click", () => {
    if (!room) {
      openSheet((body) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "nb-sheet-item danger";
        b.textContent = "Keluar akun";
        b.onclick = async () => { await sb.auth.signOut(); window.location.reload(); };
        body.appendChild(b);
      });
      return;
    }

    openSheet((body) => {
      const h = document.createElement("h3");
      h.textContent = "Opsi ruang";
      body.appendChild(h);

      const addItem = (label, icon, cls, onClick) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "nb-sheet-item" + (cls ? " " + cls : "");
        b.innerHTML = '<i data-lucide="' + icon + '"></i>';
        const s = document.createElement("span");
        s.textContent = label;
        b.appendChild(s);
        b.onclick = onClick;
        body.appendChild(b);
      };

      addItem("Sinkron ulang", "refresh-cw", "", async () => {
        closeSheet();
        const res = await nobarApi("/rooms/" + encodeURIComponent(room.id)).catch(() => null);
        if (res && res.room && res.room.state) {
          room = res.room;
          applyRoomStateToPlayer(room.state);
          showToast("Disinkronkan ulang");
        }
      });

      addItem("Salin link undangan", "link", "", () => {
        closeSheet();
        inviteBtn.click();
      });

      if (isHost) {
        addItem(room.is_locked ? "Buka kunci permintaan video" : "Kunci permintaan video", "lock", "", async () => {
          const next = !room.is_locked;
          await nobarApi("/rooms/" + encodeURIComponent(room.id), {
            method: "PATCH",
            body: { is_locked: next },
          });
          room.is_locked = next;
          closeSheet();
          showToast(next ? "Ruang dikunci" : "Kunci dibuka");
        });

        addItem("Akhiri ruang", "power", "danger", async () => {
          await nobarApi("/rooms/" + encodeURIComponent(room.id), {
            method: "PATCH",
            body: { is_active: false },
          });
          window.location.href = "/nobar";
        });
      }

      addItem("Keluar ruang", "log-out", "danger", () => {
        window.location.href = "/nobar";
      });
    });
  });

  // Back button
  backBtn.addEventListener("click", () => {
    if (!room) {
      window.location.href = "/";
      return;
    }
    if (isHost && room.state && room.state.status === "playing") {
      openSheet((body) => {
        const h = document.createElement("h3");
        h.textContent = "Keluar dari ruang?";
        const p = document.createElement("p");
        p.className = "nb-sub";
        p.textContent = "Kamu adalah host dan video sedang diputar. Jika keluar, penonton akan terhenti.";
        const go = document.createElement("button");
        go.type = "button";
        go.className = "nb-btn-primary nb-btn-danger";
        go.textContent = "Tetap keluar";
        go.onclick = () => { window.location.href = "/nobar"; };
        const stay = document.createElement("button");
        stay.type = "button";
        stay.className = "nb-btn-secondary";
        stay.textContent = "Lanjut nonton";
        stay.onclick = closeSheet;
        body.append(h, p, go, stay);
      });
      return;
    }
    window.location.href = "/nobar";
  });

  // Chat rendering (XSS-safe DOM builder)
  function appendTextWithLinks(container, text) {
    const urlRe = /(https?:\/\/[^\s<]+)/g;
    let last = 0;
    let m;
    while ((m = urlRe.exec(text)) !== null) {
      if (m.index > last) container.appendChild(document.createTextNode(text.slice(last, m.index)));
      const a = document.createElement("a");
      a.href = m[1];
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = m[1];
      container.appendChild(a);
      last = m.index + m[1].length;
    }
    if (last < text.length) container.appendChild(document.createTextNode(text.slice(last)));
  }

  function addSystemMessage(key, text) {
    if (lastSysKey === key && lastSysEl) {
      lastSysCount += 1;
      lastSysEl.textContent = text + " (x" + lastSysCount + ")";
      return;
    }
    const div = document.createElement("div");
    div.className = "nb-sys-msg";
    div.textContent = text;
    messagesEl.appendChild(div);
    lastSysKey = key;
    lastSysEl = div;
    lastSysCount = 1;
  }

  function renderAllMessages() {
    emptyChatEl.hidden = messages.length > 0;
    Array.from(messagesEl.querySelectorAll(".nb-msg-row, .nb-sys-msg")).forEach((n) => n.remove());
    lastSysKey = "";
    lastSysEl = null;

    messages.forEach((msg, idx) => {
      const prev = messages[idx - 1];
      const next = messages[idx + 1];
      const samePrev = prev && prev.user_id === msg.user_id;
      const sameNext = next && next.user_id === msg.user_id;
      const prof = profileCache.get(msg.user_id) || { id: msg.user_id, display_name: "User", avatar_url: "" };

      const row = document.createElement("div");
      row.className = "nb-msg-row" + (samePrev ? " grouped" : "");
      row.dataset.msgId = msg.id;

      const avSlot = document.createElement("div");
      avSlot.className = "nb-msg-av-slot";
      if (!sameNext) {
        avSlot.appendChild(makeAvatarNode(prof, "nb-msg-av-init"));
      }

      const col = document.createElement("div");
      col.className = "nb-msg-col";

      if (!samePrev) {
        const snd = document.createElement("div");
        snd.className = "nb-msg-sender";
        snd.textContent = prof.display_name || "User";
        col.appendChild(snd);
      }

      const bubble = document.createElement("div");
      bubble.className = "nb-bubble";

      if (msg.reply_to && messagesById.has(msg.reply_to)) {
        const orig = messagesById.get(msg.reply_to);
        const oProf = profileCache.get(orig.user_id) || { display_name: "User" };
        const q = document.createElement("div");
        q.className = "nb-quote-block";
        const qb = document.createElement("b");
        qb.textContent = oProf.display_name || "User";
        const qs = document.createElement("span");
        qs.textContent = orig.content;
        q.append(qb, qs);
        q.onclick = () => {
          const targetRow = messagesEl.querySelector('[data-msg-id="' + orig.id + '"] .nb-bubble');
          if (targetRow) {
            targetRow.scrollIntoView({ behavior: "smooth", block: "center" });
            targetRow.classList.add("flash");
            setTimeout(() => targetRow.classList.remove("flash"), 1400);
          }
        };
        bubble.appendChild(q);
      }

      const bodyP = document.createElement("div");
      appendTextWithLinks(bodyP, msg.content);
      bubble.appendChild(bodyP);

      // Swipe right to reply & long-press menu
      let sx = 0;
      let pressTimer = null;
      row.addEventListener("touchstart", (e) => {
        sx = e.touches[0].clientX;
        pressTimer = setTimeout(() => openMsgMenu(msg, prof), 520);
      }, { passive: true });
      row.addEventListener("touchmove", (e) => {
        const dx = e.touches[0].clientX - sx;
        if (Math.abs(dx) > 10) clearTimeout(pressTimer);
        if (dx > 0 && dx < 68) row.style.transform = "translateX(" + dx + "px)";
      }, { passive: true });
      row.addEventListener("touchend", (e) => {
        clearTimeout(pressTimer);
        const dx = (e.changedTouches[0] ? e.changedTouches[0].clientX : sx) - sx;
        row.style.transform = "";
        if (dx > 46) startReply(msg, prof);
      });
      bubble.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        openMsgMenu(msg, prof);
      });

      col.appendChild(bubble);
      row.append(avSlot, col);
      messagesEl.appendChild(row);
    });
  }

  function startReply(msg, prof) {
    replyTarget = msg;
    replyNameEl.textContent = "Balas " + ((prof && prof.display_name) || "User");
    replySnippetEl.textContent = msg.content;
    replyStrip.hidden = false;
    chatInput.focus();
  }

  cancelReplyBtn.addEventListener("click", () => {
    replyTarget = null;
    replyStrip.hidden = true;
  });

  function openMsgMenu(msg, prof) {
    openSheet((body) => {
      const add = (label, cls, fn) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "nb-sheet-item" + (cls ? " " + cls : "");
        b.textContent = label;
        b.onclick = () => { closeSheet(); fn(); };
        body.appendChild(b);
      };
      add("Balas", "", () => startReply(msg, prof));
      add("Salin teks", "", async () => {
        try { await navigator.clipboard.writeText(msg.content); showToast("Disalin"); } catch {}
      });
      if (msg.user_id === currentUser.id || isHost) {
        add("Hapus pesan", "danger", async () => {
          await nobarApi("/rooms/" + encodeURIComponent(room.id) + "/messages/" + encodeURIComponent(msg.id), {
            method: "DELETE",
          });
        });
      }
    });
  }

  // Chat input & send
  chatInput.addEventListener("input", () => {
    const len = chatInput.value.length;
    sendBtn.disabled = chatInput.value.trim().length === 0;
    charCnt.hidden = len <= 400;
    charCnt.textContent = len + "/500";
    chatInput.style.height = "auto";
    chatInput.style.height = Math.min(96, chatInput.scrollHeight) + "px";
  });

  async function sendChat() {
    const text = chatInput.value.trim();
    if (!text) return;
    const now = Date.now();
    if (now - lastChatSentAt < 700) return showToast("Pelan-pelan, terlalu cepat");
    lastChatSentAt = now;

    const replyId = replyTarget ? replyTarget.id : null;
    chatInput.value = "";
    chatInput.style.height = "auto";
    sendBtn.disabled = true;
    charCnt.hidden = true;
    replyTarget = null;
    replyStrip.hidden = true;

    try {
      await nobarApi("/rooms/" + encodeURIComponent(room.id) + "/messages", {
        method: "POST",
        body: {
          content: text.slice(0, 500),
          reply_to: replyId,
          user_name: (currentProfile && (currentProfile.display_name || currentProfile.username)) || "Pengguna",
          user_avatar: (currentProfile && currentProfile.avatar_url) || null,
        },
      });
    } catch {
      showToast("Gagal mengirim pesan");
    }
  }

  sendBtn.addEventListener("click", sendChat);
  chatInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendChat();
    }
  });

  newMsgChip.addEventListener("click", () => {
    messagesEl.scrollTop = messagesEl.scrollHeight;
    unreadCount = 0;
    newMsgChip.hidden = true;
  });

  messagesEl.addEventListener("scroll", () => {
    const dist = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight;
    if (dist < 80) {
      unreadCount = 0;
      newMsgChip.hidden = true;
    }
  });

  chatHead.addEventListener("click", () => {
    const collapsed = chatSection.classList.toggle("collapsed");
    document.getElementById("nbChatChevron").setAttribute("data-lucide", collapsed ? "chevron-up" : "chevron-down");
    refreshIcons();
  });

  fsChatToggle.addEventListener("click", () => {
    fsChatOpen = !fsChatOpen;
    chatSection.classList.toggle("nb-fs-panel", fsChatOpen);
    chatSection.style.display = fsChatOpen ? "flex" : "";
  });

  // Mini bar visibility when player leaves viewport
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      const vis = entries[0] ? entries[0].isIntersecting : true;
      miniBar.hidden = vis || appEl.classList.contains("is-fullscreen");
    }, { threshold: 0.15 });
    io.observe(playerWrap);
  }

  // Enter Room
  async function initRoom(id) {
    roomId = id;
    lobbyView.hidden = true;
    roomView.hidden = false;
    const ytPromise = loadYoutubeApi();

    let roomData = null;
    try {
      const t0 = Date.now();
      const res = await nobarApi("/rooms/" + encodeURIComponent(roomId));
      const t1 = Date.now();
      if (res && res.serverNow) {
        clockOffsetMs = Number(res.serverNow) - Math.round((t0 + t1) / 2);
      }
      roomData = res && res.room;
    } catch {}
    if (!roomData || !roomData.is_active) {
      showToast("Ruang tidak ditemukan atau sudah berakhir");
      window.location.href = "/nobar";
      return;
    }

    room = roomData;
    isHost = room.host_id === currentUser.id;
    headerTitle.textContent = room.title;
    progressHit.classList.toggle("is-host", isHost);
    miniPlayBtn.disabled = !isHost;
    miniNextBtn.hidden = !isHost;

    if (isHost) {
      headerTitle.classList.add("editable");
      headerTitle.onclick = () => {
        const inp = document.createElement("input");
        inp.type = "text";
        inp.className = "nb-header-title-input";
        inp.value = room.title;
        inp.maxLength = 100;
        titleWrap.innerHTML = "";
        titleWrap.appendChild(inp);
        inp.focus();
        const save = async () => {
          const val = inp.value.trim() || room.title;
          titleWrap.innerHTML = "";
          titleWrap.appendChild(headerTitle);
          if (val !== room.title) {
            room.title = val;
            headerTitle.textContent = val;
            await nobarApi("/rooms/" + encodeURIComponent(room.id), {
              method: "PATCH",
              body: { title: val },
            }).catch(() => {});
          }
        };
        inp.onblur = save;
        inp.onkeydown = (ev) => { if (ev.key === "Enter") save(); };
      };
    }

    const msgPromise = nobarApi("/rooms/" + encodeURIComponent(room.id) + "/messages")
      .then(async (msgRes) => {
        messages = (msgRes && msgRes.messages) || [];
        const uids = Array.from(new Set(messages.map((m) => m.user_id)));
        await Promise.all(uids.map((u) => ensureProfile(u)));
        messagesById = new Map(messages.map((m) => [m.id, m]));
        renderAllMessages();
        messagesEl.scrollTop = messagesEl.scrollHeight;
      })
      .catch(() => {});

    void renderVideoInfo();
    void loadQueue();
    void msgPromise;

    // Load YouTube IFrame Player as soon as script is ready
    await ytPromise;
    const initVid = (room.state && room.state.video_id) || "";
    loadedVideoId = initVid;
    const initStart = initVid ? Math.floor(expectedPositionOf(room.state)) : 0;
    ytPlayer = new YT.Player("nbYtHost", {
      videoId: initVid || undefined,
      playerVars: {
        autoplay: 0,
        controls: 0,
        disablekb: 1,
        modestbranding: 1,
        rel: 0,
        playsinline: 1,
        iv_load_policy: 3,
        fs: 0,
        start: Math.max(0, Math.floor(initStart)),
        origin: window.location.origin,
      },
      events: {
        onReady: () => {
          ytReady = true;
          const d = typeof ytPlayer.getDuration === "function" ? Number(ytPlayer.getDuration()) : 0;
          if (Number.isFinite(d) && d > 0) playerDurationCache = d;
          if (!isHost && !viewerHasInteracted) {
            try {
              ytPlayer.mute();
              localMuted = true;
              autoMutedByPolicy = true;
              const ic = document.getElementById("nbMuteIcon");
              if (ic) { ic.setAttribute("data-lucide", "volume-x"); refreshIcons(); }
            } catch {}
          }
          startProgressLoop();
          startDriftLoop();
          if (isHost) userGestureUnlocked = true;
          if (pendingHostToggle && isHost) {
            pendingHostToggle = false;
            void hostTogglePlay();
          } else {
            applyRoomStateToPlayer(room.state);
          }
        },
        onStateChange: (ev) => {
          if (ev.data === YT.PlayerState.BUFFERING) {
            setPlayerOverlay("buffering");
          } else if (ev.data === YT.PlayerState.PLAYING || ev.data === YT.PlayerState.PAUSED) {
            setPlayerOverlay(null);
            const rawD = typeof ytPlayer.getDuration === "function" ? Number(ytPlayer.getDuration()) : 0;
            if (Number.isFinite(rawD) && rawD > 0) {
              playerDurationCache = rawD;
              timeDur.textContent = formatSec(rawD);
            }
            if (ev.data === YT.PlayerState.PLAYING) {
              if (syncDot.classList.contains("drift")) setSyncStatus("ok");
              if (isHost && room && room.state && room.state.status === "playing") {
                const cur = typeof ytPlayer.getCurrentTime === "function" ? Number(ytPlayer.getCurrentTime()) || 0 : 0;
                if (Math.abs(expectedPositionOf(room.state) - cur) > 0.4 || (playerDurationCache > 0 && !room.state.duration)) {
                  void publishHostState({
                    ...room.state,
                    position: cur,
                    duration: playerDurationCache || room.state.duration || 0,
                    updated_at: serverNow(),
                  }, true);
                }
              } else if (!isHost && room && room.state && room.state.status === "playing" && Date.now() - lastSeekAt > 1800) {
                const exp = expectedPositionOf(room.state);
                const cur = typeof ytPlayer.getCurrentTime === "function" ? Number(ytPlayer.getCurrentTime()) || 0 : 0;
                if (Math.abs(exp - cur) > 0.8) {
                  lastSeekAt = Date.now();
                  ytPlayer.seekTo(exp, true);
                }
              }
            }
            if (ev.data === YT.PlayerState.PAUSED && !isHost && room && room.state && room.state.status === "playing") {
              try {
                ytPlayer.mute();
                localMuted = true;
                autoMutedByPolicy = true;
                const ic = document.getElementById("nbMuteIcon");
                if (ic) { ic.setAttribute("data-lucide", "volume-x"); refreshIcons(); }
                ytPlayer.playVideo();
              } catch {}
            }
          } else if (ev.data === YT.PlayerState.ENDED && isHost) {
            void hostPlayNextInQueue();
          }
        },
        onError: () => {
          setPlayerOverlay(
            "error",
            "Video tidak dapat diputar atau embed diblokir oleh pemiliknya.",
            isHost ? "Lewati" : null,
            isHost ? () => hostPlayNextInQueue() : null,
          );
        },
      },
    });

    // Connect VPS WebSocket (Presence + Realtime State + Queue + Chat)
    async function connectNobarWs() {
      clearTimeout(wsReconnectTimer);
      if (ws) {
        try { ws.close(); } catch {}
        ws = null;
      }
      const token = await getAccessToken();
      const baseUrl = new URL(NOBAR_API_BASE, window.location.origin);
      baseUrl.protocol = baseUrl.protocol === "https:" ? "wss:" : "ws:";
      baseUrl.pathname = baseUrl.pathname.replace(/\/+$/, "") + "/ws";
      baseUrl.searchParams.set("room", room.id);
      baseUrl.searchParams.set("token", token);
      baseUrl.searchParams.set("apikey", SUPABASE_ANON_KEY);
      baseUrl.searchParams.set("name", (currentProfile && (currentProfile.display_name || currentProfile.username)) || "User");
      if (currentProfile && currentProfile.avatar_url) {
        baseUrl.searchParams.set("avatar", currentProfile.avatar_url);
      }

      const sock = new WebSocket(baseUrl.toString());
      ws = sock;

      sock.onopen = () => {
        setSyncStatus("ok");
      };

      sock.onmessage = async (ev) => {
        let data;
        try { data = JSON.parse(ev.data); } catch { return; }
        if (!data || !data.type) return;

        if (data.type === "init" || data.type === "state") {
          if (data.serverNow) {
            clockOffsetMs = Number(data.serverNow) - Date.now();
          }
          if (data.room) {
            if (!data.room.is_active) {
              showToast("Ruang telah diakhiri oleh host");
              setTimeout(() => { window.location.href = "/nobar"; }, 1200);
              return;
            }
            room = data.room;
            headerTitle.textContent = room.title;
            if (!isHost) {
              renderVideoInfo();
              applyRoomStateToPlayer(room.state);
            }
          }
          if (data.participants) {
            const next = new Map();
            data.participants.forEach((p) => {
              next.set(p.user_id, { id: p.user_id, display_name: p.name, avatar_url: p.avatar || "" });
            });
            presenceUsers = next;
            renderParticipants();
          }
          if (data.hostDisconnected && !isHost && ytReady && ytPlayer) {
            ytPlayer.pauseVideo();
            showToast("Host terputus, video dijeda");
          }
        } else if (data.type === "presence" && Array.isArray(data.participants)) {
          const prevHostOnline = presenceUsers.has(room.host_id);
          const next = new Map();
          data.participants.forEach((p) => {
            next.set(p.user_id, { id: p.user_id, display_name: p.name, avatar_url: p.avatar || "" });
          });
          const nowHostOnline = next.has(room.host_id);
          presenceUsers = next;
          renderParticipants();
          if (!isHost && prevHostOnline && !nowHostOnline && ytReady && ytPlayer) {
            ytPlayer.pauseVideo();
          }
        } else if (data.type === "queue_update") {
          void loadQueue();
        } else if (data.type === "message_new" && data.message) {
          const msg = data.message;
          if (messagesById.has(msg.id)) return;
          const prof = await ensureProfile(msg.user_id);
          speakingUntil.set(msg.user_id, Date.now() + 3000);
          renderParticipants();
          setTimeout(() => renderParticipants(), 3100);

          const nearBottom = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 80;
          messages.push(msg);
          messagesById.set(msg.id, msg);
          renderAllMessages();

          if (nearBottom || msg.user_id === currentUser.id) {
            messagesEl.scrollTop = messagesEl.scrollHeight;
          } else {
            unreadCount += 1;
            newMsgChip.textContent = "Pesan baru (" + unreadCount + ") ↓";
            newMsgChip.hidden = false;
          }

          if (appEl.classList.contains("is-fullscreen") && !fsChatOpen) {
            fsToast.textContent = (prof.display_name || "User") + ": " + msg.content;
            fsToast.hidden = false;
            setTimeout(() => { fsToast.hidden = true; }, 4000);
          }
        } else if (data.type === "message_delete" && data.id != null) {
          messages = messages.filter((m) => m.id !== data.id);
          messagesById.delete(data.id);
          renderAllMessages();
        }
      };

      sock.onclose = () => {
        if (ws !== sock) return;
        setSyncStatus("down");
        wsReconnectTimer = setTimeout(() => {
          void connectNobarWs();
        }, 2500);
      };

      sock.onerror = () => {
        setSyncStatus("down");
      };
    }

    await connectNobarWs();
  }

  // Bootstrap
  async function boot() {
    refreshIcons();
    const { data: { session } } = await sb.auth.getSession();
    if (!session || !session.user) {
      authScreen.hidden = false;
      appEl.hidden = true;
      return;
    }
    authScreen.hidden = true;
    appEl.hidden = false;
    accessToken = session.access_token || "";
    currentUser = session.user;
    currentProfile = await ensureProfile(currentUser.id);

    const rid = getRoomParam();
    if (rid) await initRoom(rid);
    else await initLobby();
    refreshIcons();
  }

  sb.auth.onAuthStateChange((event, session) => {
    if (session && session.access_token) {
      accessToken = session.access_token;
    }
    if (event === "SIGNED_IN" && session && !currentUser) {
      void boot();
    }
  });

  void boot();
})();
