(function () {
  "use strict";

  const SUPABASE_URL = window.__ENV__ && window.__ENV__.SUPABASE_URL;
  const SUPABASE_ANON_KEY = window.__ENV__ && window.__ENV__.SUPABASE_ANON_KEY;
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || typeof supabase === "undefined") {
    document.body.innerHTML = "<p style='color:#ef4f5a;padding:2rem;font-family:sans-serif'>Konfigurasi Supabase belum dimuat.</p>";
    return;
  }

  const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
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
  const progressThumb = document.getElementById("nbProgressThumb");
  const timeCur = document.getElementById("nbTimeCur");
  const timeDur = document.getElementById("nbTimeDur");

  const participantsEl = document.getElementById("nbParticipants");
  const queueBtn = document.getElementById("nbQueueBtn");
  const queueBadge = document.getElementById("nbQueueBadge");
  const requestBtn = document.getElementById("nbRequestBtn");
  const inviteBtn = document.getElementById("nbInviteBtn");

  const chatSection = document.getElementById("nbChatSection");
  const chatHead = document.getElementById("nbChatHead");
  const emojiBar = document.getElementById("nbEmojiBar");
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
  let currentProfile = null;
  const profileCache = new Map();
  let roomId = null;
  let room = null;
  let isHost = false;
  let clockOffsetMs = 0; // serverNow - clientNow
  let channel = null;
  let ytPlayer = null;
  let ytReady = false;
  let userGestureUnlocked = false;
  let localMuted = false;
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
    return /^[0-9a-f-]{36}$/i.test(r) ? r : null;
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
      const { data } = await sb.rpc("nobar_server_time");
      const t1 = Date.now();
      if (data) {
        const srv = Date.parse(data);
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

    const { data: myRooms } = await sb
      .from("nobar_rooms")
      .select("id,title,created_at,is_active")
      .eq("host_id", currentUser.id)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(10);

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
          await sb.from("nobar_rooms").update({ is_active: false }).eq("id", r.id).eq("host_id", currentUser.id);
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
          status: "paused",
          position: parsed.startSec || 0,
          updated_at: serverNow(),
          rate: 1,
        };
      }

      const { data: created, error } = await sb
        .from("nobar_rooms")
        .insert({
          host_id: currentUser.id,
          title: title.slice(0, 100),
          state: initialState,
        })
        .select("id")
        .single();

      if (error || !created) throw error || new Error("Gagal membuat ruang");
      if (parsed) {
        await sb.from("nobar_queue").insert({
          room_id: created.id,
          video_id: parsed.videoId,
          title: vidTitle,
          requested_by: currentUser.id,
          status: "approved",
          position: 0,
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
    if (!/^[0-9a-f-]{36}$/i.test(targetId)) {
      return showToast("ID ruang tidak valid");
    }
    window.location.href = "/nobar?room=" + encodeURIComponent(targetId);
  });

  // YouTube IFrame API Loader
  function loadYoutubeApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    return new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prev) prev();
        resolve();
      };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(s);
    });
  }

  function setPlayerOverlay(type, message, actionLabel, onAction) {
    playerStateEl.innerHTML = "";
    if (!type) {
      playerStateEl.hidden = true;
      return;
    }
    playerStateEl.hidden = false;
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
    syncDot.className = "nb-sync-dot" + (mode === "drift" ? " drift" : mode === "down" ? " down" : "");
    syncText.textContent = mode === "drift" ? "Menyusul..." : mode === "down" ? "Terputus" : "Tersinkron";
  }

  function expectedPositionOf(st) {
    if (!st || !st.video_id) return 0;
    const base = Number(st.position) || 0;
    if (st.status !== "playing") return base;
    const rate = Number(st.rate) || 1;
    const elapsed = Math.max(0, (serverNow() - (Number(st.updated_at) || serverNow())) / 1000);
    return base + elapsed * rate;
  }

  // Host publishes new state via broadcast + DB upsert
  async function publishHostState(nextState, forceDb) {
    if (!isHost || !room) return;
    room.state = nextState;
    renderVideoInfo();
    if (channel) {
      channel.send({ type: "broadcast", event: "state", payload: nextState });
    }
    const now = Date.now();
    if (forceDb || now - lastStateWriteAt > 800) {
      lastStateWriteAt = now;
      await sb.from("nobar_rooms").update({ state: nextState }).eq("id", room.id).eq("host_id", currentUser.id);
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

    if (!userGestureUnlocked && !isHost) {
      setPlayerOverlay("gesture", "Siap nonton bareng di ruang ini", "Ketuk untuk mulai nonton", () => {
        userGestureUnlocked = true;
        setPlayerOverlay(null);
        applyRoomStateToPlayer(room.state);
      });
      return;
    }

    const curUrl = typeof ytPlayer.getVideoUrl === "function" ? ytPlayer.getVideoUrl() : "";
    const curIdMatch = curUrl.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
    const currentLoadedId = curIdMatch ? curIdMatch[1] : "";
    const targetPos = expectedPositionOf(st);

    if (currentLoadedId !== st.video_id) {
      setPlayerOverlay("buffering");
      if (st.status === "playing") {
        ytPlayer.loadVideoById({ videoId: st.video_id, startSeconds: Math.floor(targetPos) });
      } else {
        ytPlayer.cueVideoById({ videoId: st.video_id, startSeconds: Math.floor(targetPos) });
      }
      return;
    }

    if (st.status === "playing") {
      const curTime = typeof ytPlayer.getCurrentTime === "function" ? ytPlayer.getCurrentTime() : 0;
      if (Math.abs(curTime - targetPos) > 1.5) {
        setSyncStatus("drift");
        ytPlayer.seekTo(targetPos, true);
        setTimeout(() => setSyncStatus("ok"), 900);
      }
      if (ytPlayer.getPlayerState() !== YT.PlayerState.PLAYING) {
        ytPlayer.playVideo();
      }
      setPlayerOverlay(null);
    } else if (st.status === "ended") {
      ytPlayer.pauseVideo();
      setPlayerOverlay("ended", "Selesai. Minta video berikutnya?", "Minta video", () => openRequestSheet());
    } else {
      ytPlayer.pauseVideo();
      const curTime = typeof ytPlayer.getCurrentTime === "function" ? ytPlayer.getCurrentTime() : 0;
      if (Math.abs(curTime - targetPos) > 1.5) {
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
    refreshIcons();
  }

  function showHostControls() {
    playerControls.classList.remove("hidden-ctrl");
    clearTimeout(controlsTimer);
    controlsTimer = setTimeout(() => {
      playerControls.classList.add("hidden-ctrl");
    }, 3000);
  }

  playerShield.addEventListener("click", () => {
    if (!userGestureUnlocked) {
      userGestureUnlocked = true;
      setPlayerOverlay(null);
      if (room && room.state) applyRoomStateToPlayer(room.state);
      return;
    }
    if (isHost) {
      if (playerControls.classList.contains("hidden-ctrl")) showHostControls();
      else playerControls.classList.add("hidden-ctrl");
    } else {
      showToast("Hanya host yang mengontrol video");
    }
  });

  async function hostTogglePlay() {
    if (!isHost || !ytReady || !ytPlayer) return;
    userGestureUnlocked = true;
    const st = (room && room.state) || {};
    if (!st.video_id) return openRequestSheet();
    const cur = ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0;
    const nextStatus = st.status === "playing" ? "paused" : "playing";
    const nextState = { ...st, status: nextStatus, position: cur, updated_at: serverNow(), rate: 1 };
    await publishHostState(nextState, true);
    applyRoomStateToPlayer(nextState);
    showHostControls();
  }

  async function hostSeekBy(deltaSec) {
    if (!isHost || !ytReady || !ytPlayer) return;
    const st = (room && room.state) || {};
    if (!st.video_id) return;
    const dur = ytPlayer.getDuration ? ytPlayer.getDuration() : 0;
    const cur = ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0;
    const nextPos = Math.max(0, Math.min(dur || 99999, cur + deltaSec));
    const nextState = { ...st, position: nextPos, updated_at: serverNow() };
    await publishHostState(nextState, true);
    ytPlayer.seekTo(nextPos, true);
    showHostControls();
  }

  centerPlayBtn.addEventListener("click", hostTogglePlay);
  miniPlayBtn.addEventListener("click", hostTogglePlay);
  seekBackBtn.addEventListener("click", () => hostSeekBy(-10));
  seekFwdBtn.addEventListener("click", () => hostSeekBy(10));

  muteBtn.addEventListener("click", () => {
    if (!ytReady || !ytPlayer) return;
    localMuted = !localMuted;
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

  // Progress bar (host scrub)
  function startProgressLoop() {
    clearInterval(progressTimer);
    progressTimer = setInterval(() => {
      if (!ytReady || !ytPlayer || isScrubbing) return;
      const dur = typeof ytPlayer.getDuration === "function" ? ytPlayer.getDuration() : 0;
      const cur = typeof ytPlayer.getCurrentTime === "function" ? ytPlayer.getCurrentTime() : 0;
      const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
      progressFill.style.width = pct + "%";
      progressThumb.style.left = pct + "%";
      timeCur.textContent = formatSec(cur);
      timeDur.textContent = formatSec(dur);
    }, 250);
  }

  progressHit.addEventListener("pointerdown", (e) => {
    if (!isHost || !ytReady || !ytPlayer) return;
    isScrubbing = true;
    const seekFromEvent = (ev) => {
      const rect = progressHit.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (ev.clientX - rect.left) / Math.max(1, rect.width)));
      progressFill.style.width = ratio * 100 + "%";
      progressThumb.style.left = ratio * 100 + "%";
      return ratio;
    };
    seekFromEvent(e);
    const onMove = (ev) => seekFromEvent(ev);
    const onUp = async (ev) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const ratio = seekFromEvent(ev);
      isScrubbing = false;
      const dur = ytPlayer.getDuration ? ytPlayer.getDuration() : 0;
      if (dur > 0) {
        const nextPos = ratio * dur;
        const st = (room && room.state) || {};
        const nextState = { ...st, position: nextPos, updated_at: serverNow() };
        await publishHostState(nextState, true);
        ytPlayer.seekTo(nextPos, true);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });

  // Drift check loop (every 2.5s for viewers)
  function startDriftLoop() {
    clearInterval(driftTimer);
    driftTimer = setInterval(() => {
      if (isHost || !room || !room.state || !ytReady || !ytPlayer || !userGestureUnlocked) return;
      const st = room.state;
      if (st.status !== "playing" || !st.video_id) return;
      const expected = expectedPositionOf(st);
      const cur = ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0;
      if (Math.abs(expected - cur) > 1.5) {
        setSyncStatus("drift");
        ytPlayer.seekTo(expected, true);
        setTimeout(() => setSyncStatus("ok"), 900);
      }
    }, 2500);
  }

  // Queue helpers
  async function loadQueue() {
    const { data } = await sb
      .from("nobar_queue")
      .select("*")
      .eq("room_id", room.id)
      .in("status", ["pending", "approved"])
      .order("position", { ascending: true })
      .order("created_at", { ascending: true });
    queueItems = data || [];
    const badgeCount = isHost
      ? queueItems.length
      : queueItems.filter((q) => q.status === "approved").length;
    queueBadge.hidden = badgeCount === 0;
    queueBadge.textContent = String(badgeCount);
  }

  async function hostPlayQueueItem(item) {
    if (!isHost || !item) return;
    userGestureUnlocked = true;
    await sb.from("nobar_queue").update({ status: "played" }).eq("id", item.id);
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
              await sb.from("nobar_queue").update({ status: "approved" }).eq("id", item.id);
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
            await sb.from("nobar_queue").delete().eq("id", item.id);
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
        const { error } = await sb.from("nobar_queue").insert({
          room_id: room.id,
          video_id: parsedCache.videoId,
          title: (previewMeta && previewMeta.title) || "Video YouTube",
          requested_by: currentUser.id,
          status,
          position: queueItems.length,
        });
        if (error) {
          showToast("Gagal mengirim permintaan: " + error.message);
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
        const { data } = await sb.from("nobar_rooms").select("state").eq("id", room.id).single();
        if (data && data.state) {
          room.state = data.state;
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
          await sb.from("nobar_rooms").update({ is_locked: next }).eq("id", room.id).eq("host_id", currentUser.id);
          room.is_locked = next;
          closeSheet();
          showToast(next ? "Ruang dikunci" : "Kunci dibuka");
        });

        addItem("Akhiri ruang", "power", "danger", async () => {
          await sb.from("nobar_rooms").update({ is_active: false }).eq("id", room.id).eq("host_id", currentUser.id);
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
          await sb.from("nobar_messages").delete().eq("id", msg.id);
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

    const { error } = await sb.from("nobar_messages").insert({
      room_id: room.id,
      user_id: currentUser.id,
      content: text.slice(0, 500),
      reply_to: replyId,
    });
    if (error) showToast("Gagal mengirim pesan");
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

  // Floating emoji reactions
  emojiBar.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-emoji]");
    if (!btn || !channel) return;
    const emoji = btn.getAttribute("data-emoji");
    spawnFloatingEmoji(emoji);
    channel.send({ type: "broadcast", event: "reaction", payload: { emoji } });
  });

  function spawnFloatingEmoji(emoji) {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = document.createElement("span");
    el.className = "nb-float-emoji";
    el.textContent = emoji;
    el.style.left = (15 + Math.random() * 70) + "%";
    floatLayer.appendChild(el);
    setTimeout(() => el.remove(), 1850);
  }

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
    await measureClockOffset();

    const { data: roomData, error } = await sb.from("nobar_rooms").select("*").eq("id", roomId).maybeSingle();
    if (error || !roomData || !roomData.is_active) {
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
            await sb.from("nobar_rooms").update({ title: val }).eq("id", room.id).eq("host_id", currentUser.id);
          }
        };
        inp.onblur = save;
        inp.onkeydown = (ev) => { if (ev.key === "Enter") save(); };
      };
    }

    await renderVideoInfo();
    await loadQueue();

    // Load initial messages
    const { data: msgRows } = await sb
      .from("nobar_messages")
      .select("*")
      .eq("room_id", room.id)
      .order("created_at", { ascending: true })
      .limit(120);

    messages = msgRows || [];
    const uids = Array.from(new Set(messages.map((m) => m.user_id)));
    await Promise.all(uids.map((u) => ensureProfile(u)));
    messagesById = new Map(messages.map((m) => [m.id, m]));
    renderAllMessages();
    messagesEl.scrollTop = messagesEl.scrollHeight;

    // Load YouTube IFrame Player
    await loadYoutubeApi();
    ytPlayer = new YT.Player("nbYtHost", {
      videoId: (room.state && room.state.video_id) || undefined,
      playerVars: {
        controls: 0,
        disablekb: 1,
        modestbranding: 1,
        rel: 0,
        playsinline: 1,
        fs: 0,
      },
      events: {
        onReady: () => {
          ytReady = true;
          startProgressLoop();
          startDriftLoop();
          if (isHost) userGestureUnlocked = true;
          applyRoomStateToPlayer(room.state);
        },
        onStateChange: (ev) => {
          if (ev.data === YT.PlayerState.BUFFERING) {
            setPlayerOverlay("buffering");
          } else if (ev.data === YT.PlayerState.PLAYING || ev.data === YT.PlayerState.PAUSED) {
            setPlayerOverlay(null);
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

    // Subscribe Realtime (Presence + Broadcast + Postgres Changes)
    channel = sb.channel("nobar_" + room.id, {
      config: { presence: { key: currentUser.id } },
    });

    channel.on("presence", { event: "sync" }, () => {
      const state = channel.presenceState();
      const next = new Map();
      Object.keys(state).forEach((uid) => {
        const entry = state[uid] && state[uid][0];
        if (entry) next.set(uid, entry);
      });
      const prevHostOnline = presenceUsers.has(room.host_id);
      const nowHostOnline = next.has(room.host_id);
      presenceUsers = next;
      renderParticipants();
      if (!isHost && prevHostOnline && !nowHostOnline && ytReady && ytPlayer) {
        ytPlayer.pauseVideo();
      }
    });

    channel.on("broadcast", { event: "state" }, ({ payload }) => {
      if (isHost || !payload) return;
      room.state = payload;
      renderVideoInfo();
      applyRoomStateToPlayer(payload);
    });

    channel.on("broadcast", { event: "reaction" }, ({ payload }) => {
      if (payload && payload.emoji) spawnFloatingEmoji(payload.emoji);
    });

    channel.on("postgres_changes", { event: "UPDATE", schema: "public", table: "nobar_rooms", filter: "id=eq." + room.id }, (payload) => {
      const updated = payload.new;
      if (!updated) return;
      if (!updated.is_active) {
        showToast("Ruang telah diakhiri oleh host");
        setTimeout(() => { window.location.href = "/nobar"; }, 1200);
        return;
      }
      room = updated;
      headerTitle.textContent = room.title;
      if (!isHost) {
        renderVideoInfo();
        applyRoomStateToPlayer(room.state);
      }
    });

    channel.on("postgres_changes", { event: "*", schema: "public", table: "nobar_queue", filter: "room_id=eq." + room.id }, () => {
      void loadQueue();
    });

    channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "nobar_messages", filter: "room_id=eq." + room.id }, async (payload) => {
      const msg = payload.new;
      if (!msg || messagesById.has(msg.id)) return;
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
    });

    channel.on("postgres_changes", { event: "DELETE", schema: "public", table: "nobar_messages", filter: "room_id=eq." + room.id }, (payload) => {
      const old = payload.old;
      if (!old) return;
      messages = messages.filter((m) => m.id !== old.id);
      messagesById.delete(old.id);
      renderAllMessages();
    });

    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        setSyncStatus("ok");
        await channel.track({
          id: currentUser.id,
          display_name: currentProfile.display_name || "User",
          avatar_url: currentProfile.avatar_url || "",
        });
      } else if (status === "CHANNEL_ERROR" || status === "CLOSED") {
        setSyncStatus("down");
      }
    });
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
    currentUser = session.user;
    currentProfile = await ensureProfile(currentUser.id);

    const rid = getRoomParam();
    if (rid) await initRoom(rid);
    else await initLobby();
    refreshIcons();
  }

  sb.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_IN" && session && !currentUser) {
      void boot();
    }
  });

  void boot();
})();
