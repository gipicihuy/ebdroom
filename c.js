const pendingProfileVerifications = new Set();

const SUPABASE_URL=window.__ENV__?.SUPABASE_URL,SUPABASE_ANON_KEY=window.__ENV__?.SUPABASE_ANON_KEY;if(!SUPABASE_URL||!SUPABASE_ANON_KEY)throw document.body.innerHTML="<p style='color:#f55;padding:2rem;font-family:sans-serif'>Konfigurasi Supabase belum ke-load. Cek env-config.js dan environment variables di Vercel.</p>",new Error("SUPABASE_URL atau SUPABASE_ANON_KEY kosong");const{createClient}=supabase,supabaseClient=createClient(SUPABASE_URL,SUPABASE_ANON_KEY),PROXIED_MEDIA_HOSTS={"cdn.zass.in":"/media/zass","athars.space":"/media","cdn.alyaurl.cloud":"/media/alya"};window.toMediaUrl=function(e){if(!e||typeof e!="string"||e.startsWith("/media/"))return e;try{const t=new URL(e,window.location.origin),n=Object.hasOwn(PROXIED_MEDIA_HOSTS,t.hostname)&&PROXIED_MEDIA_HOSTS[t.hostname];if(n)return n+t.pathname+t.search}catch{}return e};async function getUploadAuthHeaders(){const{data:e}=await supabaseClient.auth.getSession();return e?.session?.access_token?{Authorization:`Bearer ${e.session.access_token}`}:{}}const loginScreen=document.getElementById("loginScreen"),userInfo=document.getElementById("userInfo"),userAvatar=document.getElementById("userAvatar"),userName=document.getElementById("userName"),messageInput=document.getElementById("messageInput"),sendButton=document.querySelector(".input-area .send-btn"),avatarModal=document.getElementById("avatarModal"),avatarPreview=document.getElementById("avatarPreview"),avatarInput=document.getElementById("avatarInput"),nameModal=document.getElementById("nameModal"),nameInput=document.getElementById("nameInput"),nameCharCount=document.getElementById("nameCharCount"),adminUsers={"jembud@gmail.com":!0,"rafiqmarwan80@gmail.com":!0,"undefined@undefined.mail":!0,"rileka8171@lanipe.com":!0,"rahasia@gmail.com":!0,"zenn1tstrid@gmail.com":!0,"apalahdawg@gmail.com":!0},specialUsers={};let vipUsers={"e3fe4a8e-e4d4-422f-bae3-8d5ac822270c":"ADMIN"},typingTimeout,messageElements={},selectedFile=null,replyTo=null,sending=!1,isUserAtBottom=!0,currentUser=null,currentProfile=null,selectedAvatar=null;const objectUrls=new Set;let lastMessageDate=null,lastRenderedUserId=null,lastRenderedTimestamp=null,initialScrollLock=!1,initialScrollTimer=null,initialScrollObserver=null;const GROUP_TIME_THRESHOLD=3e5;function stopInitialScrollLock(){initialScrollLock=!1,initialScrollTimer&&(clearTimeout(initialScrollTimer),initialScrollTimer=null),initialScrollObserver&&(initialScrollObserver.disconnect(),initialScrollObserver=null)}function startInitialScrollLock(){stopInitialScrollLock();const box=document.getElementById("messages");if(!box||document.getElementById("unreadDivider"))return;initialScrollLock=!0;const pin=()=>{initialScrollLock&&!document.getElementById("unreadDivider")&&(box.scrollTop=box.scrollHeight,isUserAtBottom=!0,document.getElementById("scrollBtn")?.classList.remove("visible"))};pin(),requestAnimationFrame(pin);if(typeof ResizeObserver<"u"){initialScrollObserver=new ResizeObserver(pin),initialScrollObserver.observe(box);const kids=box.children;for(let k=Math.max(0,kids.length-15);k<kids.length;k++)initialScrollObserver.observe(kids[k])}initialScrollTimer=setTimeout(stopInitialScrollLock,3500)}let messagesChannel=null,typingChannel=null,profilesChannel=null,typingIndicatorEl=null,currentDetailUid="";const verifiedUsers=new Set,profileDirectory=new Map;function getSenderDisplayName(e,t){const n=e?profileDirectory.get(e):null;return(n&&n.displayName)||t||""}function getSenderAvatar(e,t){const n=e?profileDirectory.get(e):null;return(n&&n.avatar)||toMediaUrl(t)||"default-avatar.jpg"}function isUserVerified(e){return Boolean(e&&(verifiedUsers.has(e)||currentUser&&e===currentUser.id&&currentProfile&&currentProfile.is_verified))}function verifiedBadgeHtml(e){return window.ebVerifiedBadge?window.ebVerifiedBadge.html(isUserVerified(e)):""}function syncVerifiedBadges(e){const t=e?document.querySelectorAll(`.message[data-uid="${CSS.escape(e)}"]`):document.querySelectorAll(".message[data-uid]");t.forEach(n=>{const a=n.dataset.uid,pm=a?profileDirectory.get(a):null,s=n.querySelector(".user-name-wrap");if(pm){if(pm.displayName){n.dataset.uname=pm.displayName;const ut=n.querySelector(".user-name-text");ut&&ut.textContent!==pm.displayName&&(ut.textContent=pm.displayName)}if(pm.avatar){const av=n.querySelector(".message-avatar");av&&av.getAttribute("src")!==pm.avatar&&(av.src=pm.avatar)}}if(!s)return;const i=isUserVerified(a),o=s.querySelector(".verified-badge");i&&!o?s.insertAdjacentHTML("beforeend",verifiedBadgeHtml(a)):!i&&o&&o.remove()});const a=document.getElementById("usersDetail");if(a&&!a.hidden&&(!e||currentDetailUid===e)){const n=a.querySelector(".cover-name");if(n){const s=isUserVerified(currentDetailUid),i=n.querySelector(".verified-badge");s&&!i?n.querySelector(".cover-name-text")?.insertAdjacentHTML("afterend",verifiedBadgeHtml(currentDetailUid)):!s&&i&&i.remove()}syncProfileVerificationButton(a.querySelector("#coverVerifyBtn"),currentDetailUid)}const s=document.querySelector("#profileSheet[data-open] .bottom-sheet-body");if(s&&(!e||s.dataset.uid===e)){const n=s.querySelector(".profile-preview-name");if(n){const i=isUserVerified(s.dataset.uid),o=n.querySelector(".verified-badge");i&&!o?n.insertAdjacentHTML("beforeend",verifiedBadgeHtml(s.dataset.uid)):!i&&o&&o.remove()}syncProfileVerificationButton(s.querySelector("#sheetVerifyBtn"),s.dataset.uid)}window.ebReactions&&window.ebReactions.refreshSheet&&window.ebReactions.refreshSheet();const ul=document.getElementById("usersList");if(ul){(e?ul.querySelectorAll(`.users-row[data-uid="${CSS.escape(e)}"]`):ul.querySelectorAll(".users-row[data-uid]")).forEach(n=>{const a=n.dataset.uid,r=n.querySelector(".users-row-name");if(!r)return;const i=isUserVerified(a),o=r.querySelector(".verified-badge");i&&!o?r.querySelector("b")?.insertAdjacentHTML("afterend",verifiedBadgeHtml(a)):!i&&o&&o.remove()})}}function escapeHtml(e){const t={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"};return e.replace(/[&<>"']/g,function(n){return t[n]})}function stringToColor(e){if(!e)return"#000";const t=escapeHtml(e);let n=0;for(let a=0;a<t.length;a++)n=t.charCodeAt(a)+((n<<5)-n);const h=Math.abs(n)%360,l=62+(h>=200&&h<=290?12*Math.sin(Math.PI*(h-200)/90):0);return`hsl(${h},70%,${l.toFixed(1)}%)`}function isAdmin(e){return e&&adminUsers[e]===!0}function getVipInfo(e){if(!e||!Object.hasOwn(vipUsers,e))return null;const t=vipUsers[e];return typeof t=="object"&&t!==null?t:{title:String(t||"ADMIN"),style:""}}function vipTitle(e){const t=getVipInfo(e);return t?t.title:""}function vipCardStyle(e){const t=getVipInfo(e);return t?t.style:""}function extractKeyframes(e){if(!e||typeof e!="string")return{inlineCss:"",keyframes:""};const t=/@keyframes\s+[^{]+{(?:[^{}]*|\{[^{}]*\})*}/gi,n=e.match(t)||[],a=e.replace(t,"").trim();return{inlineCss:a,keyframes:n.join("\n")}}function vipBadge(e,uid){const info=uid?getVipInfo(uid):null;let customStyle="",icon="fa-shield-halved";if(info&&info.style){try{const j=JSON.parse(info.style);
if (j.badgeVariant === "history") {
    return `<span class="vip-badge vip-badge--history"><span class="history-badge-emblem" aria-hidden="true"></span><span class="badge-text">${escapeHtml(e)}</span><span class="history-badge-emblem" aria-hidden="true"></span></span>`;
}
if(j.badgeStyle){const ext=extractKeyframes(j.badgeStyle);customStyle=`style="${escapeHtml(ext.inlineCss)}"`;if(ext.keyframes){let kf=document.getElementById("vipBadgeKf_"+uid);kf||(kf=document.createElement("style"),kf.id="vipBadgeKf_"+uid,document.head.appendChild(kf)),kf.textContent=ext.keyframes}}if(j.icon)icon=escapeHtml(j.icon.replace(/^fa[srb]?\s+/,""));}catch{const ext=extractKeyframes(info.style);customStyle=`style="${escapeHtml(ext.inlineCss)}"`;}}return`<span class="vip-badge" ${customStyle}><i class="fas ${icon}" aria-hidden="true"></i><span class="badge-text">${escapeHtml(e)}</span></span>`}function getSpecialTitle(e){return specialUsers[e]||""}const MENTION_ALL=["all","semua"],MENTION_WORD=/[\p{L}\p{N}_]/u,mentionPeople=new Map,mentionDirectory=new Map;let mentionSorted=null;function addMentionPerson(e,t,u,d){const n=(e||"").trim();if(!n||n.length>40)return;const a=n.toLowerCase(),s=mentionPeople.get(a);s?(!s.avatar&&t&&(s.avatar=t),!s.id&&u&&(s.id=u),d&&!s.displayName&&(s.displayName=d)):(mentionPeople.set(a,{name:n,avatar:t||"",id:u||"",displayName:d||""}),mentionSorted=null);if(u){const cur=mentionDirectory.get(u);cur?(!cur.avatar&&t&&(cur.avatar=t),d&&(cur.displayName=d)):mentionDirectory.set(u,{id:u,name:n,displayName:d||n,avatar:t||""})}}async function loadVipUsers(){let{data:e,error:t}=await supabaseClient.from("vip_users").select("user_id,title,card_style");if(t||!Array.isArray(e)){const res=await supabaseClient.from("vip_users").select("user_id,title");e=res.data}if(!Array.isArray(e))return;const n={};e.forEach(a=>a.user_id&&(n[a.user_id]={title:String(a.title||"ADMIN"),style:String(a.card_style||"")})),vipUsers=n}async function loadMentionPeople(){const{data:e}=await supabaseClient.from("profiles").select("id,display_name,username,avatar_url,is_verified");(e||[]).forEach(t=>{t.is_verified?verifiedUsers.add(t.id):verifiedUsers.delete(t.id);const handle=(t.username||t.display_name||"").trim(),disp=(t.display_name||t.username||"").trim(),av=toMediaUrl(t.avatar_url);profileDirectory.set(t.id,{displayName:(t.display_name||"").trim(),username:(t.username||"").trim(),avatar:av||""});handle&&(mentionDirectory.set(t.id,{id:t.id,name:handle,displayName:disp||handle,avatar:av||""}),addMentionPerson(handle,av,t.id,disp));if(t.display_name&&t.username&&t.display_name.trim().toLowerCase()!==t.username.trim().toLowerCase())addMentionPerson(t.display_name,av,t.id,disp)}),syncVerifiedBadges()}function findMentions(e){const t=[];if(!e||e.indexOf("@")===-1)return t;mentionSorted||(mentionSorted=[...mentionPeople.values()].map(a=>a.name).sort((a,s)=>s.length-a.length));const urlRanges=[],urlRe=/(https?:\/\/[^\s<>"']+)|(^|[\s(>])((?:www\.)?[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9-]{2,})*\.[a-z]{2,12}(?::\d{2,5})?(?:[\/?#][^\s<>"']*)?)/gi;let um;while((um=urlRe.exec(e))!==null){const st=um[1]?um.index:um.index+(um[2]?um[2].length:0),raw=um[1]||um[3]||"";urlRanges.push({start:st,end:st+raw.length})}const n=e.toLowerCase();for(let a=0;a<e.length;a++){if(e[a]!=="@"||(a>0&&!/[\s(\[{<"']/.test(e[a-1]))||urlRanges.some(r=>a>=r.start&&a<r.end))continue;const s=l=>!MENTION_WORD.test(e[a+1+l]||""),i=MENTION_ALL.find(l=>n.startsWith(l,a+1)&&s(l.length));if(i){t.push({start:a,end:a+1+i.length,all:!0}),a+=i.length;continue}const o=mentionSorted.find(l=>n.startsWith(l.toLowerCase(),a+1)&&s(l.length));if(o)t.push({start:a,end:a+1+o.length,name:o}),a+=o.length;else{const m=/^[\p{L}\p{N}_]+(?:\.[\p{L}\p{N}_]+)*/u.exec(e.slice(a+1));m&&(t.push({start:a,end:a+1+m[0].length,name:m[0],stale:!0}),a+=m[0].length)}}return t}function mentionsMe(e){const t=getDisplayName().trim().toLowerCase();return findMentions(e).some(n=>n.all||t&&n.name.toLowerCase()===t)}function renderRichText(e){const f=t=>window.ebFormatter?window.ebFormatter.formatSegment(t):escapeHtml(t);const t=findMentions(e);if(!t.length)return f(e);const n=getDisplayName().trim().toLowerCase();let a="",s=0;return t.forEach(i=>{const o=i.all||n&&i.name.toLowerCase()===n;a+=f(e.slice(s,i.start))+`<span class="mention${i.all?" mention-all":""}${o?" me":""}"${i.all||i.stale?"":` data-mention="${escapeHtml(i.name)}" data-uid="${escapeHtml((mentionPeople.get(i.name.toLowerCase())||{}).id||"")}" role="button" tabindex="0" title="Lihat profil"`}>${escapeHtml(e.slice(i.start,i.end))}</span>`,s=i.end}),a+f(e.slice(s))}function mediaLabel(e,t){if(window.ebChatAudio.isAudio(e,t))return "🎵 "+(t||"Audio");const n=e||"";return n==="sticker/webp"?"Sticker":n.startsWith("image")?"\u{1F4F7} Foto":n.startsWith("video")?"\u{1F3A5} Video":n?"\u{1F4CE} "+(t||"File"):""}let toastTimer=null;function showChatToast(e){const t=document.getElementById("appToast");t&&(t.textContent=e,t.classList.add("show"),clearTimeout(toastTimer),toastTimer=setTimeout(()=>t.classList.remove("show"),2200))}let jumpingToId=null;async function scrollToPinnedMessage(message, instant = false) {
  const box = document.getElementById("messages");
  if (!box || !box.contains(message)) return false;
  const bounds = message.getBoundingClientRect();
  const viewport = box.getBoundingClientRect();
  const center = bounds.top - viewport.top - box.clientTop + (bounds.height - box.clientHeight) / 2;
  const target = Math.max(0, Math.min(box.scrollTop + center, box.scrollHeight - box.clientHeight));
  const behavior = instant || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
  box.scrollTo({ top: target, behavior });

  return new Promise(resolve => {
    const started = performance.now();
    function check(now) {
      if (!message.isConnected) return resolve(false);
      if (Math.abs(box.scrollTop - target) <= 1) return resolve(true);
      if (now - started >= 2000) return resolve(false);
      requestAnimationFrame(check);
    }
    requestAnimationFrame(check);
  });
}

const MESSAGE_FIELDS = "id,user_id,user_name,photo_url,text,file_url,file_name,file_type,reply_to,deleted,edited_at,pinned_at,pinned_by,pin_slot,created_at";
const HISTORY_PAGE_SIZE = 40;
const JUMP_CONTEXT_SIZE = 10;
const historyGaps = new Map();
const removedMessageIds = new Set();
let loadingHistoryPage = null;
let chatHistoryVersion = 0;

function historyKey(row) {
  return row.created_at + "/" + row.id;
}

function historyRange({ lower, upper, ascending = true, limit }) {
  let query = supabaseClient.from("messages").select(MESSAGE_FIELDS);
  if (lower) query = query.or(`created_at.gt.${lower.created_at},and(created_at.eq.${lower.created_at},id.gt.${lower.id})`);
  if (upper) query = query.or(`created_at.lt.${upper.created_at},and(created_at.eq.${upper.created_at},id.lt.${upper.id})`);
  return query.order("created_at", { ascending }).order("id", { ascending }).limit(limit);
}

function firstHistoryRow(box) {
  const first = box.querySelector("[data-iso][id^=message-]");
  return first && { id: first.id.slice("message-".length), created_at: first.dataset.iso };
}

function insertHistoryRows(box, rows, before) {
  const fragment = document.createDocumentFragment();
  let previousDate = null;
  const added = rows.filter(row => !messageElements[row.id] && !removedMessageIds.has(row.id));
  for (const row of added) {
    const date = new Date(row.created_at);
    const day = date.toDateString();
    if (day !== previousDate) {
      const header = document.createElement("div");
      header.className = "date-header";
      header.innerHTML = `<span>${formatDateHeader(date.getTime())}</span>`;
      fragment.append(header);
      previousDate = day;
    }
    fragment.append(buildMessageNode(row, true).el);
  }
  box.insertBefore(fragment, before);
  return added;
}

function hydrateHistoryRows(rows) {
  if (!rows.length) return;
  window.ebReactions?.loadForMessages(rows.map(row => row.id));
  window.ebReadStatus?.onOlderLoaded();
  for (const row of rows) {
    if (row.text && !row.deleted) window.ebLinkPreview?.attach(row.id, row.text);
  }
}

function addHistoryGap(box, lower, upper, before) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "message-history-gap";
  button.textContent = "Muat pesan di antaranya";
  historyGaps.set(button, { lower, upper });
  box.insertBefore(button, before);
  button.addEventListener("click", async () => {
    if (jumpingToId || loadingHistoryPage) return;
    const version = chatHistoryVersion;
    const gap = historyGaps.get(button);
    button.disabled = true;
    button.textContent = "Memuat pesan…";
    try {
      loadingHistoryPage = Promise.resolve(historyRange({
        ...gap, ascending: false, limit: HISTORY_PAGE_SIZE + 1
      }));
      const { data, error } = await loadingHistoryPage;
      if (error) throw error;
      if (version !== chatHistoryVersion || !button.isConnected) return;
      const rows = data.slice(0, HISTORY_PAGE_SIZE).reverse();
      const next = button.nextSibling;
      const added = insertHistoryRows(box, rows, next);
      if (data.length > HISTORY_PAGE_SIZE) {
        historyGaps.set(button, { lower: gap.lower, upper: rows[0] });
      } else {
        historyGaps.delete(button);
        button.remove();
      }
      hydrateHistoryRows(added);
    } catch {
      if (button.isConnected) showChatToast("Gagal memuat riwayat pesan. Coba lagi.");
    } finally {
      loadingHistoryPage = null;
      button.disabled = false;
      button.textContent = "Muat pesan di antaranya";
    }
  });
}

window.jumpToMessage = async function(id, { requireAvailable = false, waitForArrival = false } = {}) {
  async function focusNode(message, fromHistory = false) {
    if (requireAvailable && message.classList.contains("deleted-message")) {
      showChatToast("Pesan ini sudah dihapus");
      return false;
    }
    stopInitialScrollLock();
    if (waitForArrival) {
      if (!await scrollToPinnedMessage(message, fromHistory)) return false;
    } else {
      message.scrollIntoView({ behavior: fromHistory ? "instant" : "smooth", block: "center" });
    }
    const content = message.querySelector(".message-content") || message;
    content.classList.remove("flash");
    content.querySelectorAll(":scope > .flash-tail").forEach((el) => el.remove());
    void content.offsetWidth;
    content.classList.add("flash");
    const flashTail = document.createElement("i");
    flashTail.className = "flash-tail";
    flashTail.setAttribute("aria-hidden", "true");
    content.appendChild(flashTail);
    setTimeout(() => {
      content.classList.remove("flash");
      flashTail.remove();
    }, 1500);
    return true;
  }

  const existing = messageElements[id] || document.getElementById("message-" + id);
  if (existing) return focusNode(existing);
  if (jumpingToId || typeof supabaseClient === "undefined") return false;
  const version = chatHistoryVersion;
  jumpingToId = id;
  try {
    const { data: target, error } = await supabaseClient.from("messages")
      .select(MESSAGE_FIELDS).eq("id", id).maybeSingle();
    if (loadingHistoryPage) await loadingHistoryPage.catch(() => {});
    if (version !== chatHistoryVersion) return false;
    if (error) throw error;
    if (!target?.created_at) {
      showChatToast("Pesan aslinya udah gak ada");
      return false;
    }
    if (requireAvailable && target.deleted) {
      showChatToast("Pesan ini sudah dihapus");
      return false;
    }

    // The target can arrive via history pagination while the lookup is in flight.
    if (messageElements[id]) return await focusNode(messageElements[id]);

    const box = document.getElementById("messages");
    const key = historyKey(target);
    const [marker, gap] = [...historyGaps].find(([, { lower, upper }]) =>
      historyKey(lower) < key && key < historyKey(upper)) || [];
    const first = firstHistoryRow(box);
    const beforeTimeline = !first || key < historyKey(first);
    const before = marker || (beforeTimeline ? box.firstChild : [...box.children].find(node =>
      node.dataset.iso && key < historyKey({
        id: node.id.slice("message-".length), created_at: node.dataset.iso
      })
    )) || null;
    const upper = gap?.upper || (beforeTimeline ? first : null);

    if (!marker && !beforeTimeline) {
      insertHistoryRows(box, [target], before);
      const arrived = await focusNode(messageElements[id], true);
      if (version === chatHistoryVersion) hydrateHistoryRows([target]);
      return arrived;
    }

    const [older, newer] = await Promise.all([
      historyRange({ lower: gap?.lower, upper: target, ascending: false, limit: JUMP_CONTEXT_SIZE + 1 }),
      historyRange({ lower: target, upper, limit: JUMP_CONTEXT_SIZE + 1 })
    ]);
    if (older.error || newer.error) throw older.error || newer.error;
    if (version !== chatHistoryVersion) return false;
    if (messageElements[id]) return await focusNode(messageElements[id]);
    const rows = [...older.data.slice(0, JUMP_CONTEXT_SIZE).reverse(), target, ...newer.data.slice(0, JUMP_CONTEXT_SIZE)];
    const added = insertHistoryRows(box, rows, before);
    const firstAdded = messageElements[rows[0].id];
    if (gap && older.data.length > JUMP_CONTEXT_SIZE) {
      addHistoryGap(box, gap.lower, rows[0], firstAdded.previousSibling);
    }
    if (upper && newer.data.length > JUMP_CONTEXT_SIZE) {
      addHistoryGap(box, rows.at(-1), upper, before);
    }
    if (marker) {
      historyGaps.delete(marker);
      marker.remove();
    } else {
      hasMoreMessages = older.data.length > JUMP_CONTEXT_SIZE;
    }
    const arrived = await focusNode(messageElements[id], Boolean(marker || upper && newer.data.length > JUMP_CONTEXT_SIZE));
    if (version === chatHistoryVersion) hydrateHistoryRows(added);
    return arrived;
  } catch {
    if (version === chatHistoryVersion) showChatToast("Pesan aslinya tidak bisa dimuat. Coba lagi.");
    return false;
  } finally {
    if (version === chatHistoryVersion) jumpingToId = null;
  }
};
function getDisplayName(){return currentProfile&&currentProfile.display_name||""}function getAvatarUrl(){return currentProfile&&currentProfile.avatar_url||""}function clearUserSpecificCache(){}function cleanupObjectUrls(){objectUrls.forEach(e=>{URL.revokeObjectURL(e)}),objectUrls.clear()}function clearAudioPreview() {
  const preview = document.getElementById("audioFilePreview");
  preview.querySelector("audio")?.pause();
  preview.querySelector(".audio-file-player").replaceChildren();
  preview.hidden = true;
}

function showFilePreview(file) {
  clearAudioPreview();
  cleanupObjectUrls();
  const audioPreview = document.getElementById("audioFilePreview");
  const filePreview = document.getElementById("filePreview");
  if (window.ebChatAudio.isAudio(file.type, file.name)) {
    filePreview.style.display = "none";
    document.getElementById("filePreviewArea").replaceChildren();
    const url = URL.createObjectURL(file);
    objectUrls.add(url);
    audioPreview.querySelector(".audio-file-player").append(
      window.ebChatAudio.createPlayer(url, file.name, { preview: true })
    );
    audioPreview.hidden = false;
  } else {
    document.getElementById("fileName").textContent = file.name;
    filePreview.style.display = "flex";
    previewFile(file);
  }
}

function previewFile(e){const t=document.getElementById("filePreviewArea");if(t.innerHTML="",e.type.startsWith("image/")){const n=document.createElement("img"),a=URL.createObjectURL(e);objectUrls.add(a),n.src=a,n.style.maxWidth="100%",n.style.maxHeight="150px",t.appendChild(n)}else if(e.type.startsWith("video/")){const n=document.createElement("video"),a=URL.createObjectURL(e);objectUrls.add(a),n.src=a,n.controls=!0,n.muted=!0,n.style.maxWidth="100%",n.style.maxHeight="150px",t.appendChild(n)}else if(e.type==="application/pdf"){const n=document.createElement("a"),a=URL.createObjectURL(e);objectUrls.add(a),n.href=a,n.textContent="Pratinjau PDF",n.target="_blank",t.appendChild(n)}}function formatDateHeader(e){const t=new Date,n=new Date(e),a=new Date(t.getFullYear(),t.getMonth(),t.getDate()),s=new Date(a);return s.setDate(a.getDate()-1),n>=a?"Hari ini":n>=s?"Kemarin":n.toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"})}async function setTypingStatus(e){currentUser&&await supabaseClient.from("typing_status").upsert({user_id:currentUser.id,user_name:currentProfile?.display_name||"",typing:e,updated_at:new Date().toISOString()})}window.loginWithGoogle=function(){supabaseClient.auth.signInWithOAuth({provider:"google",options:{redirectTo:window.ebMessageLink.oauthRedirectUrl()}}).then(({error:e})=>{e&&(console.error("Error during sign in:",e),alert("Terjadi error saat login. Silakan coba lagi."))})},window.signInWithEmail=function(){const e=document.getElementById("loginEmail").value,t=document.getElementById("loginPassword").value;if(!e||!t)return void alert("Email dan password harus diisi!");const c=window.ebTurnstile?window.ebTurnstile.getToken("login"):"";if(!c)return void alert("Selesaikan verifikasi keamanan terlebih dahulu!");supabaseClient.auth.signInWithPassword({email:e,password:t,options:{captchaToken:c}}).then(({data:n,error:a})=>{window.ebTurnstile&&window.ebTurnstile.reset("login");if(a)return console.error("Error during email sign in:",a),void alert("An error occurred while logging in: "+a.message);console.log("User signed in:",n.user)})};const USERNAME_RE=/^[a-z0-9](?:[a-z0-9._]{1,18}[a-z0-9])?$/;function normalizeUsername(e){let t=String(e||"").trim().toLowerCase().replace(/\s+/g,"_").replace(/[^a-z0-9._]/g,"").replace(/^[._]+|[._]+$/g,"").slice(0,20);if(t.length<3)t=("user_"+t).slice(0,20);return t}async function isUsernameTaken(e,uid){let q=supabaseClient.from("profiles").select("id").ilike("username",e).limit(1);if(uid)q=q.neq("id",uid);const{data:d,error:r}=await q;return!r&&Array.isArray(d)&&d.length>0}window.signUpWithEmail=async function(){const e=document.getElementById("registerName").value.trim(),uEl=document.getElementById("registerUsername"),u=uEl?uEl.value.trim():normalizeUsername(e),t=document.getElementById("registerEmail").value.trim(),n=document.getElementById("registerPassword").value;if(!e||!u||!t||!n)return void alert("Semua field harus diisi!");if(e.length>20)return void alert("Nama tampilan maksimal 20 karakter!");if(!USERNAME_RE.test(u))return void alert("Username harus 3-20 karakter huruf kecil (a-z), angka, titik (.), atau underscore (_), tanpa spasi & huruf kapital!");if(n.length<6)return void alert("Password minimal 6 karakter!");if(await isUsernameTaken(u))return void alert("Username @"+u+" sudah dipakai orang lain! Pilih username lain.");const c=window.ebTurnstile?window.ebTurnstile.getToken("register"):"";if(!c)return void alert("Selesaikan verifikasi keamanan terlebih dahulu!");try{const{data:a,error:s}=await supabaseClient.auth.signUp({email:t,password:n,options:{data:{full_name:e,username:u},captchaToken:c}});if(s)return console.error("Error during registration:",s),void alert("Terjadi error saat pendaftaran: "+s.message);console.log("User registered:",a.user)}finally{window.ebTurnstile&&window.ebTurnstile.reset("register")}},window.signOut = function () {
    if (!currentUser) return;
    window.ebConfirmLogout(async () => {
        clearTimeout(typingTimeout);
        await setTypingStatus(false);
        const { error } = await supabaseClient.auth.signOut();
        if (error) throw error;
    });
},window.showNameModal=function(){nameInput.value=getDisplayName()||"";const ui=document.getElementById("usernameInput");if(ui)ui.value=currentProfile?.username||"";nameModal.style.display="flex",nameInput.focus(),updateNameCharCount()},window.hideNameModal=function(){nameModal.style.display="none"},window.saveDisplayName=async function(){const e=nameInput.value.trim(),ui=document.getElementById("usernameInput"),u=ui?ui.value.trim():"";if(!e||!currentUser)return;if(e.length>20)return void alert("Nama tampilan maksimal 20 karakter!");if(u){if(!USERNAME_RE.test(u))return void alert("Username harus 3-20 karakter huruf kecil (a-z), angka, titik (.), atau underscore (_), tanpa spasi & huruf kapital!");if(await isUsernameTaken(u,currentUser.id))return void alert("Username @"+u+" sudah dipakai orang lain!")}try{const upd={display_name:e};if(u)upd.username=u;const{error:t}=await supabaseClient.from("profiles").update(upd).eq("id",currentUser.id);if(t)throw t;currentProfile.display_name=e;if(u)currentProfile.username=u;const me=usersCache.find(x=>x.id===currentUser.id);if(me){me.name=e;if(u)me.username=u}userName.textContent=e,await supabaseClient.from("messages").update({user_name:e}).eq("user_id",currentUser.id),nameModal.style.display="none"}catch(t){console.error("Error updating display name:",t),alert("Gagal menyimpan profil: "+(t.code==="23505"?"Username sudah dipakai orang lain!":t.message))}},window.showAvatarModal=function(){avatarPreview.src=toMediaUrl(getAvatarUrl())||"default-avatar.jpg",avatarModal.style.display="flex",avatarInput.onchange = async function () {
  try {
    const result = await window.pickProfileImage(avatarInput);
    if (!result || avatarModal.style.display === "none") return;
    selectedAvatar = result.file;
    avatarPreview.src = result.preview;
  } catch (error) {
    alert(error.message);
  }
}},window.hideAvatarModal=function(){avatarModal.style.display="none",selectedAvatar=null,avatarInput.value=""},window.saveAvatar=async function(){if(selectedAvatar&&currentUser)try{const e=new FormData;e.append("file",selectedAvatar);const t=await fetch("/api/upload",{method:"POST",headers:await getUploadAuthHeaders(),body:e});if(!t.ok)throw new Error("Upload gagal, status "+t.status);const n=(await t.text()).trim();if(!n.startsWith("http"))throw new Error("Response uploader tidak valid: "+n);const a=toMediaUrl(n),{error:s}=await supabaseClient.from("profiles").update({avatar_url:a}).eq("id",currentUser.id);if(s)throw s;currentProfile.avatar_url=a,userAvatar.src=a,await supabaseClient.from("messages").update({photo_url:a}).eq("user_id",currentUser.id),hideAvatarModal()}catch(e){console.error("Error uploading avatar:",e),alert("Gagal mengupload avatar: "+e.message)}else alert("Pilih gambar terlebih dahulu!")},window.handleFileSelect=function(e){const t=e.target.files[0];t&&(t.size>52428800?alert("File terlalu besar! Maksimal 50MB"):(selectedFile=t,showFilePreview(t)))},window.cancelUpload=function(){clearAudioPreview(),document.getElementById("filePreviewArea").replaceChildren(),cleanupObjectUrls(),selectedFile=null,document.getElementById("fileInput").value="",document.getElementById("filePreview").style.display="none"},window.uploadToSupabase=async function(e){try{const t=new FormData;t.append("file",e);const n=await fetch("/api/upload",{method:"POST",headers:await getUploadAuthHeaders(),body:t});if(!n.ok)throw new Error("Upload gagal, status "+n.status);const a=(await n.text()).trim();if(!a.startsWith("http"))throw new Error("Response uploader tidak valid: "+a);return toMediaUrl(a)}catch(t){return console.error("Error uploading file:",t),alert("Gagal mengupload file: "+t.message),null}},window.deleteMessage = id => deleteChatMessages([id]),window.replyToMessage=async function(e,t){t&&t.stopPropagation();const{data:n,error:a}=await supabaseClient.from("messages").select("id,user_id,user_name,photo_url,text,file_url,file_name,file_type,reply_to,deleted,edited_at,pinned_at,pinned_by,pin_slot,created_at").eq("id",e).single();!a&&n&&(replyTo={messageId:e,user:n.user_name,userId:n.user_id||"",text:n.text||mediaLabel(n.file_type,n.file_name),thumb:n.file_type&&(n.file_type==="sticker/webp"||n.file_type.startsWith("image"))&&n.file_url?toMediaUrl(n.file_url):""},document.getElementById("replyPreview").style.display="flex",document.getElementById("replyUser").textContent=currentUser&&n.user_id===currentUser.id?"Anda":n.user_name,document.getElementById("replyText").textContent=replyTo.text,messageInput.focus())},window.sendMessage=async function(){if(sending)return;if(sending=!0,!currentUser)return alert("Silakan login terlebih dahulu!"),void(sending=!1);const e=messageInput.value.trim();if(!e&&!selectedFile)return alert("Pesan atau file harus diisi!"),void(sending=!1);let t="",n="",a="";const attachment=selectedFile;if(attachment){if(t=await uploadToSupabase(attachment),!t)return sending=!1,void alert("Gagal mengupload file!");n=attachment.name,a=window.ebChatAudio.isAudio(attachment.type,n)&&!/^audio\//i.test(attachment.type)?"audio/mpeg":attachment.type}const s={user_id:currentUser.id,user_name:currentProfile?.display_name||"",photo_url:toMediaUrl(currentProfile?.avatar_url)||"",text:e};t&&(s.file_url=t,s.file_name=n,s.file_type=a),replyTo&&(s.reply_to=replyTo);try{const{data:insertedMsg,error:i}=await supabaseClient.from("messages").insert(s).select("id").single();if(i)throw i;messageInput.value="",window.ebDraft&&window.ebDraft.clear(),window.ebMentionHighlight&&window.ebMentionHighlight.sync(),hideMentionSuggest(),messageInput.style.height="auto",attachment&&selectedFile===attachment&&window.cancelUpload(),replyTo=null,document.getElementById("replyPreview").style.display="none",await setTypingStatus(!1),setTimeout(()=>{scrollToBottom()},100);const playMatch=!attachment&&e.match(/^[./]play(?:\s+([\s\S]+))?$/i);if(playMatch){const q=(playMatch[1]||"").trim();q?triggerAmbaBotPlay(q,insertedMsg?.id,e):showChatToast("Gunakan: .play atau /play <judul lagu>")}}catch(i){console.error("Error sending message:",i),alert(i?.code === "PT429" ? i.message : "Gagal mengirim pesan!")}finally{sending=!1}};async function triggerAmbaBotPlay(query,messageId,rawText){setBotTyping(!0);typingChannel&&typingChannel.send({type:"broadcast",event:"bot_typing",payload:{active:!0}}).catch(()=>{});try{const headers={"Content-Type":"application/json",...await getUploadAuthHeaders()},res=await fetch("/api/bot/play",{method:"POST",headers,body:JSON.stringify({query,replyTo:messageId?{messageId,user:getDisplayName()||"User",userId:currentUser?.id||"",text:rawText||`.play ${query}`}:null})}),data=await res.json().catch(()=>null);res.ok&&data?.ok||showChatToast(data?.error||"Amba Bot gagal memproses .play")}catch{showChatToast("Gagal menghubungi Amba Bot")}finally{setBotTyping(!1);typingChannel&&typingChannel.send({type:"broadcast",event:"bot_typing",payload:{active:!1}}).catch(()=>{})}}window.sendStickerMessage=async function(u){if(!currentUser||!u)return;const r=toMediaUrl(u);const s={user_id:currentUser.id,user_name:getDisplayName()||"",photo_url:toMediaUrl(currentProfile?.avatar_url)||"",text:"",file_url:r,file_name:"sticker.webp",file_type:"sticker/webp"};replyTo&&(s.reply_to=replyTo);try{const{error:i}=await supabaseClient.from("messages").insert(s);if(i)throw i;replyTo=null,document.getElementById("replyPreview").style.display="none",setTimeout(()=>{scrollToBottom()},100)}catch(i){console.error("Error sending sticker:",i),alert(i?.code === "PT429" ? i.message : "Gagal mengirim sticker!")}},window.cancelReply=function(){replyTo=null,document.getElementById("replyPreview").style.display="none"},window.scrollToBottom=function(){const e=document.getElementById("messages");e.scrollTop=e.scrollHeight,window.ebReadStatus&&latestMsgRef&&window.ebReadStatus.markRead(latestMsgRef)},window.showImageModal=function(e){const t=document.getElementById("imageModal"),n=document.getElementById("modalImage"),a=document.getElementById("modalDownload");n.src=e,a.onclick=function(){window.open(e,"_blank")},t.style.display="flex"},window.showVideoModal=function(e){const t=document.getElementById("videoModal"),n=document.getElementById("modalVideo"),a=document.getElementById("modalVideoDownload");n.src=e,a.onclick=function(){window.open(e,"_blank")},t.style.display="flex"},window.hideVideoModal=function(){const e=document.getElementById("videoModal");document.getElementById("modalVideo").pause(),e.style.display="none"},window.downloadVideo=function(){const e=document.getElementById("modalVideo").src;window.open(e,"_blank")},window.hideImageModal=function(){document.getElementById("imageModal").style.display="none"},window.downloadImage=function(){const e=document.getElementById("modalImage").src;window.open(e,"_blank")};let typingIndicatorRemoveTimer=null,botTypingActive=!1,humanTypingList=[],botTypingTimer=null;function syncCombinedTypingIndicator(){const e=humanTypingList.slice();botTypingActive&&e.push({user_id:"amba-bot",user_name:"Amba Bot"}),renderTypingIndicator(e)}function setBotTyping(e){botTypingActive=Boolean(e),clearTimeout(botTypingTimer),botTypingActive&&(botTypingTimer=setTimeout(()=>{botTypingActive=!1,syncCombinedTypingIndicator()},45e3)),syncCombinedTypingIndicator()}function buildTypingNameParts(e){if(e.length===1)return[{text:e[0].user_name||"Seseorang",colored:!0}];if(e.length===2)return[{text:e[0].user_name||"Seseorang",colored:!0},{text:", ",colored:!1},{text:e[1].user_name||"Seseorang",colored:!0}];const t=e.length-1;return[{text:e[0].user_name||"Seseorang",colored:!0},{text:` dan ${t} lainnya`,colored:!1}]}function createTypingIndicatorRow() {
  const row = document.createElement("div");
  row.className = "typing-indicator-row";
  row.id = "typingIndicatorRow";
  row.setAttribute("aria-live", "polite");
  row.setAttribute("aria-atomic", "true");
  row.innerHTML = `${window.ebLoadingDots?.html(4) || ""}<span class="typing-indicator-name"></span><span class="sr-only"> sedang mengetik</span>`;
  return row;
}
function renderTypingIndicator(e){const t=document.getElementById("messages");if(!t)return;if(!e||e.length===0){if(!typingIndicatorEl)return;const i=typingIndicatorEl;return i.classList.remove("visible"),clearTimeout(typingIndicatorRemoveTimer),typingIndicatorRemoveTimer=setTimeout(()=>{i.parentNode&&i.parentNode.removeChild(i)},210),void(typingIndicatorEl=null)}clearTimeout(typingIndicatorRemoveTimer);const n=!typingIndicatorEl;n&&(typingIndicatorEl=createTypingIndicatorRow());const a=typingIndicatorEl,s=a.querySelector(".typing-indicator-name");s.innerHTML="",buildTypingNameParts(e).forEach(i=>{const o=document.createElement("span");o.textContent=i.text,i.colored&&(o.style.color=stringToColor(i.text)),s.appendChild(o)}),t.appendChild(a),n&&a.offsetHeight,a.classList.add("visible"),isUserAtBottom&&setTimeout(()=>{scrollToBottom()},100)}let hasMoreMessages=!1,latestMsgRef=null;function renderMessageBody(body, message) {
  const timestamp = body.querySelector(".timestamp-inline");
  const expanded = body.querySelector(".message-expand-toggle")?.getAttribute("aria-expanded") === "true";
  body.innerHTML = renderRichText(message.text || "");

  const text = body.textContent;
  const characterLimit = 320;
  const lineLimit = 6;
  const lines = text.split("\n", lineLimit + 1);
  if (text.length > characterLimit || lines.length > lineLimit) {
    const firstLines = lines.slice(0, lineLimit).join("\n");
    let excerpt = Array.from(firstLines.slice(0, characterLimit * 2)).slice(0, characterLimit).join("");
    if (excerpt.length < text.length) {
      if (/\S/.test(text[excerpt.length]) && /\S$/.test(excerpt)) {
        const wordStart = excerpt.search(/\S+$/);
        if (wordStart >= excerpt.length - 40 && wordStart > 0) excerpt = excerpt.slice(0, wordStart);
      }
      excerpt = excerpt.trimEnd();

      // Clone the formatted prefix so links, mentions, and inline styles keep their original markup.
      const preview = document.createElement("span");
      preview.className = "message-expand-text";
      if (excerpt.length) {
        const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
        let remaining = excerpt.length;
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (remaining <= node.length) {
            const range = document.createRange();
            range.selectNodeContents(body);
            range.setEnd(node, remaining);
            preview.append(range.cloneContents());
            break;
          }
          remaining -= node.length;
        }
      }
      preview.append("…");

      const full = document.createElement("span");
      full.className = "message-expand-text";
      full.id = `message-full-${message.id}`;
      full.append(...body.childNodes);

      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "message-expand-toggle";
      toggle.setAttribute("aria-controls", full.id);
      function showFull(show) {
        preview.hidden = show;
        full.hidden = !show;
        toggle.setAttribute("aria-expanded", String(show));
        toggle.textContent = show ? "Tampilkan lebih sedikit" : "Lihat selengkapnya";
      }
      showFull(expanded);
      toggle.addEventListener("click", event => {
        if (window.ebSelectMode?.isActive()) return;
        event.stopPropagation();
        const opening = full.hidden;
        showFull(opening);
        if (!opening) toggle.scrollIntoView({ block: "nearest" });
      });
      body.append(preview, full, toggle);
    }
  }

  if (timestamp) body.append(timestamp);
}

function buildMessageNode(e,skipDateTrack){const t=e.id,n=new Date(e.created_at).getTime(),s=document.createElement("div"),isSticker=e.file_type==="sticker/webp"&&!e.deleted&&e.file_url;const hasAudio=Boolean(e.file_url&&!e.deleted&&!isSticker&&window.ebChatAudio.isAudio(e.file_type,e.file_name));const isBot=!e.user_id&&e.user_name==="Amba Bot";const dispName=getSenderDisplayName(e.user_id,e.user_name),dispAvatar=getSenderAvatar(e.user_id,e.photo_url);addMentionPerson(dispName,dispAvatar,e.user_id),trackUserStat(e),s.className="message",s.id=`message-${t}`,s.dataset.uid=e.user_id||(isBot?"amba-bot":""),s.dataset.uname=dispName,s.dataset.ts=String(n),s.dataset.iso=e.created_at||"",e.user_id===currentUser.id&&s.classList.add("mine"),e.deleted&&s.classList.add("deleted-message"),isBot&&!e.deleted&&s.classList.add("bot-message"),!e.deleted&&vipTitle(e.user_id)&&s.classList.add("vip"),isSticker&&s.classList.add("sticker-message"),e.file_url&&!isSticker&&s.classList.add("file-message"),e.file_url&&!isSticker&&!e.deleted&&/^(image|video)/.test(e.file_type||"")&&s.classList.add("media-message");if(hasAudio)s.classList.add("audio-message");const senderGroupKey=e.user_id||(isBot?"bot:amba":null);if(!skipDateTrack){const i=new Date(n).toDateString();if(i!==lastMessageDate){const r=document.createElement("div");r.className="date-header",r.innerHTML=`<span>${formatDateHeader(n)}</span>`,document.getElementById("messages").appendChild(r),lastMessageDate=i,lastRenderedUserId=null,lastRenderedTimestamp=null}if(e.file_type==="system/join"&&window.ebNotify){const r=window.ebNotify.joinLabel(e);r.id=s.id;r.dataset.iso=s.dataset.iso;return messageElements[t]=r,lastRenderedUserId=null,lastRenderedTimestamp=null,{el:r,sys:!0}}!e.reply_to&&senderGroupKey!==null&&lastRenderedUserId===senderGroupKey&&lastRenderedTimestamp!==null&&n-lastRenderedTimestamp<3e5&&s.classList.add("grouped"),lastRenderedUserId=senderGroupKey,lastRenderedTimestamp=n}else if(e.file_type==="system/join"&&window.ebNotify){const r=window.ebNotify.joinLabel(e);r.id=s.id;r.dataset.iso=s.dataset.iso;return messageElements[t]=r,{el:r,sys:!0}}const o=new Date(n).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}),l=isBot?"#7cc4ff":stringToColor(e.user_name),d=vipTitle(e.user_id),g=!d&&isAdmin(e.user_id===currentUser?.id?currentUser.email:""),m=getSpecialTitle(e.user_id),f=!1;let c="";if(e.file_url&&!e.deleted){const r=toMediaUrl(e.file_url);c=hasAudio?'<div class="chat-audio-slot"></div>':isSticker?`<img class="chat-sticker" src="${escapeHtml(r)}" alt="Sticker" loading="lazy" onload="isUserAtBottom&&scrollToBottom()">`:e.file_type&&e.file_type.startsWith("image")?`<img class="chat-media" src="${escapeHtml(r)}" alt="${escapeHtml(e.file_name||"Gambar")}" onload="isUserAtBottom&&scrollToBottom()" onerror="this.style.display='none'">`:e.file_type&&e.file_type.startsWith("video")?`<video class="chat-media" src="${escapeHtml(r)}" controls playsinline preload="metadata" onloadedmetadata="isUserAtBottom&&scrollToBottom()"></video>`:`<a href="${escapeHtml(r)}" target="_blank" rel="noopener"><i class="fas fa-download"></i> Download File: ${escapeHtml(e.file_name||"File")}</a>`}let u="";if(e.reply_to&&!e.deleted){const rtThumb=e.reply_to.thumb?`<img class="reply-thumb" src="${escapeHtml(toMediaUrl(e.reply_to.thumb))}" alt="" loading="lazy" onerror="this.style.display='none'">`:"";u=`<div class="message-reply-container"${e.reply_to.messageId?` data-reply-id="${escapeHtml(String(e.reply_to.messageId))}" role="button" tabindex="0" title="Lihat pesan asli"`:""}><div class="reply-body"><div class="reply-sender">${escapeHtml((()=>{const ru=e.reply_to.user||"";if(!currentUser)return ru;if(e.reply_to.userId&&e.reply_to.userId===currentUser.id)return"Anda";const orig=e.reply_to.messageId?document.getElementById(`message-${e.reply_to.messageId}`):null;if(orig&&(orig.classList.contains("mine")||orig.dataset.uid===currentUser.id))return"Anda";if(!e.reply_to.userId&&ru&&currentProfile&&(ru===currentProfile.display_name||ru===currentProfile.username))return"Anda";return ru})())}</div><div class="reply-snippet">${escapeHtml(e.reply_to.text||"Pesan")}</div></div>${rtThumb}</div>`}const ed=e.edited_at&&!e.deleted?'<span class="edited-label">diedit</span>':"";let p="";if(e.deleted){const delTxt=e.user_id===currentUser.id?"Anda menghapus pesan ini":"Pesan ini telah dihapus";p=`<p class="message-text deleted-body"><i class="fas fa-ban deleted-icon"></i> <span class="deleted-text">${delTxt}</span><span class="timestamp-inline"><span class="timestamp">${o}</span></span></p>`}else if(isSticker){p=`${u}<div class="sticker-wrap">${c}<span class="sticker-time">${o}</span></div>`}else{const tsHtml=`<span class="timestamp-inline">${ed}<span class="timestamp">${o}</span></span>`;p=c?`${u}<div>${c}</div>${e.text?`<p class="message-caption">${tsHtml}</p>`:`<div class="timestamp-container">${ed}<span class="timestamp">${o}</span></div>`}`:`${u}<p class="message-text">${tsHtml}</p>`}s.dataset.time=o,s.innerHTML=`<span class="eb-avatar-frame eb-message-frame" data-avatar-user="${escapeHtml(e.user_id||"")}"><img class="message-avatar" src="${escapeHtml(dispAvatar)}" alt="${escapeHtml(dispName)}" onerror="this.src='default-avatar.jpg'"></span><div class="message-content"><div class="user" style="color:${l}"><span class="user-name-wrap"><span class="user-name-text">${escapeHtml(dispName)}</span>${verifiedBadgeHtml(e.user_id)}</span>${isBot?'<span class="badge-wrap"><span class="bot-badge"><i class="fas fa-robot"></i> BOT</span></span>':""}${d?`<span class="badge-wrap">${vipBadge(d,e.user_id)}</span>`:""}${g?'<span class="badge-wrap"><span class="admin-badge">ADMIN</span></span>':""}${f?'<span class="badge-wrap"><span class="korupsi-badge">DPR</span></span>':""}${m?`<span class="badge-wrap"><span class="medan-badge">${escapeHtml(m)}</span></span>`:""}</div>${p}</div>`;if(hasAudio)s.querySelector(".chat-audio-slot").append(window.ebChatAudio.createPlayer(toMediaUrl(e.file_url),e.file_name));if (!e.deleted && !isSticker) {
  const body = s.querySelector(".message-text, .message-caption");
  if (body) renderMessageBody(body, e);
}
window.ebMessageTranslation?.attach(s, e);return messageElements[t]=s,window.ebMessageMenu&&window.ebMessageMenu.registerMessage(e),{el:s,sys:!1}}function renderMessage(e,skipScroll){hideChatLoader();!e.user_id&&e.user_name==="Amba Bot"&&setBotTyping(!1);const t=e.id;if(messageElements[t]||removedMessageIds.has(t))return;latestMsgRef=e;const built=buildMessageNode(e,!1);document.getElementById("messages").appendChild(built.el),typingIndicatorEl&&document.getElementById("messages").appendChild(typingIndicatorEl),!built.sys&&window.ebLinkPreview&&e.text&&!e.deleted&&window.ebLinkPreview.attach(t,e.text),!built.sys&&window.ebReactions&&window.ebReactions.renderBar(t),!skipScroll&&isUserAtBottom&&setTimeout(()=>{scrollToBottom()},100)}function canDeleteChatMessage(message) {
  // Owner boleh menghapus permanen apa pun, termasuk bubble "pesan ini telah dihapus".
  // User biasa hanya bisa menghapus pesannya sendiri yang belum dihapus.
  return Boolean(currentUser && message &&
    (canPermanentlyDeleteMessages() || (!message.deleted && message.user_id === currentUser.id)));
}

function canPermanentlyDeleteMessages() {
  return Boolean(currentUser && currentUser.id === window.ebPinBanner?.PIN_OWNER_ID);
}

async function deleteChatMessages(ids) {
  if (!currentUser || !ids.length) return false;
  const permanent = canPermanentlyDeleteMessages();
  const target = ids.length === 1 ? "pesan ini" : `${ids.length} pesan terpilih`;
  const prompt = permanent ? `Hapus ${target} secara permanen untuk semua orang?` : `Hapus ${target}?`;
  if (!window.confirm(prompt)) return false;
  try {
    const messages = supabaseClient.from("messages");
    const query = permanent
      ? messages.delete().in("id", ids)
      : messages.update({deleted: true, text: "", file_url: "", file_name: "", file_type: ""})
          .in("id", ids).eq("user_id", currentUser.id);
    const {data, error} = await query.select("id");
    if (error) throw error;
    if (permanent) data.forEach(({id}) => removeDeletedMessage(id));
    if (data.length === 0) throw new Error("Tidak ada pesan yang bisa dihapus");
    return true;
  } catch (error) {
    console.error("Error deleting messages:", error);
    showChatToast("Gagal menghapus pesan.");
    return false;
  }
}

function removeDeletedMessage(id) {
  if (!id || removedMessageIds.has(id)) return;
  removedMessageIds.add(id);
  const box = document.getElementById("messages");
  const node = messageElements[id] || document.getElementById("message-" + id);
  const cached = window.ebMessageMenu?.getMessage(id);
  const previous = node?.previousElementSibling;
  const next = node?.nextElementSibling;
  node?.remove();
  if (node?.classList.contains("message") && !node.classList.contains("grouped")) {
    next?.classList.remove("grouped");
  }
  if (previous?.classList.contains("date-header") && !next?.id.startsWith("message-") &&
      (!next || next.classList.contains("date-header") || next === typingIndicatorEl)) {
    previous.remove();
    if (!next || next === typingIndicatorEl) lastMessageDate = null;
  }
  if (latestMsgRef?.id === id) {
    const last = Array.from(box?.querySelectorAll("[data-iso][id^=message-]") || []).at(-1);
    latestMsgRef = last ? {id: last.id.slice("message-".length), created_at: last.dataset.iso} : null;
    lastRenderedUserId = null;
    lastRenderedTimestamp = null;
  }
  delete messageElements[id];
  if (replyTo?.messageId === id) window.cancelReply();
  window.ebMessageMenu?.forgetMessage(id);
  window.ebSelectMode?.forgetMessage(id);
  window.ebPinBanner?.onMessageUpdated({id, deleted: true});
  if (cached && !cached.deleted && node) window.ebReadStatus?.onMessageUpdated({...cached, deleted: true});
}

function updateMessage(e){if(removedMessageIds.has(e.id))return;const t=e.id,n=document.getElementById(`message-${t}`);window.ebPinBanner&&window.ebPinBanner.onMessageUpdated(e);window.ebReadStatus&&window.ebReadStatus.onMessageUpdated&&window.ebReadStatus.onMessageUpdated(e);if(!n)return;window.ebMessageMenu&&window.ebMessageMenu.registerMessage(e);if(e.deleted){n.classList.add("deleted-message"),n.classList.remove("media-message","sticker-message","vip","file-message");const a=n.querySelector(".message-content"),s=a.querySelector(".user"),tm=n.dataset.time||new Date(e.created_at).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}),delTxt=e.user_id===currentUser.id?"Anda menghapus pesan ini":"Pesan ini telah dihapus";a.innerHTML="",s&&a.appendChild(s);const p=document.createElement("p");p.className="message-text deleted-body",p.innerHTML=`<i class="fas fa-ban deleted-icon"></i> <span class="deleted-text">${delTxt}</span><span class="timestamp-inline"><span class="timestamp">${escapeHtml(tm)}</span></span>`,a.appendChild(p);return}let txtEl = n.querySelector(".message-text, .message-caption");
if (!txtEl && e.file_url && e.text && e.file_type !== "sticker/webp") {
  const timestamp = n.querySelector(".timestamp-container");
  if (timestamp) {
    txtEl = document.createElement("p");
    txtEl.className = "message-caption";
    const inlineTime = document.createElement("span");
    inlineTime.className = "timestamp-inline";
    inlineTime.append(...timestamp.childNodes);
    txtEl.appendChild(inlineTime);
    timestamp.replaceWith(txtEl);
  }
}
if(txtEl){renderMessageBody(txtEl, e);const tsInline=txtEl.querySelector(".timestamp-inline");if(tsInline){if(e.edited_at&&!tsInline.querySelector(".edited-label")){const ed=document.createElement("span");ed.className="edited-label",ed.textContent="diedit",tsInline.insertBefore(ed,tsInline.firstChild)}}}else if(e.edited_at){const ts=n.querySelector(".timestamp-container");if(ts&&!ts.querySelector(".edited-label")){const ed=document.createElement("span");ed.className="edited-label",ed.textContent="diedit",ts.insertBefore(ed,ts.firstChild)}}window.ebMessageTranslation?.attach(n, e);window.ebLinkPreview&&e.text&&window.ebLinkPreview.attach(t,e.text),window.ebReactions&&window.ebReactions.renderBar(t)}function showChatLoader(){const e=document.getElementById("messages");if(!e||e.querySelector(".chat-loader")||e.querySelector(".message"))return;const t=document.createElement("div");t.className="chat-loader",t.innerHTML=window.ebLoadingDots?window.ebLoadingDots.html(8,"Memuat pesan"):"Memuat...",e.appendChild(t)}function hideChatLoader(){document.querySelectorAll("#messages .chat-loader").forEach(t=>t.remove())}
async function loadOlderMessages() {
  if (jumpingToId || loadingHistoryPage || !hasMoreMessages) return;
  const box = document.getElementById("messages");
  const upper = firstHistoryRow(box);
  if (!upper) return;
  const version = chatHistoryVersion;
  const loader = document.createElement("div");
  loader.className = "older-messages-loader";
  loader.innerHTML = window.ebLoadingDots?.html(5, "Memuat pesan lama") || "";
  const previousHeight = box.scrollHeight;
  const previousTop = box.scrollTop;
  box.prepend(loader);
  box.scrollTop = previousTop + box.scrollHeight - previousHeight;
  try {
    loadingHistoryPage = Promise.resolve(historyRange({
      upper, ascending: false, limit: HISTORY_PAGE_SIZE
    }));
    const { data, error } = await loadingHistoryPage;
    if (version !== chatHistoryVersion || error) return;
    const heightWithLoader = box.scrollHeight;
    const topWithLoader = box.scrollTop;
    loader.remove();
    const rows = data.reverse();
    hasMoreMessages = rows.length === HISTORY_PAGE_SIZE;
    const added = insertHistoryRows(box, rows, box.firstChild);
    box.scrollTop = topWithLoader + box.scrollHeight - heightWithLoader;
    hydrateHistoryRows(added);
  } catch (error) {
    console.error("Error loading older messages:", error);
  } finally {
    loader.remove();
    loadingHistoryPage = null;
  }
}

async function loadProfile(e){for(let a=0;a<2;a++){const{data:t,error:n}=await supabaseClient.from("profiles").select("id,display_name,username,avatar_url,bio,banner_url,banner_dim,song_url,song_title,last_seen,is_verified,updated_at").eq("id",e).maybeSingle();if(!n)return t||{_missing:!0,display_name:"",avatar_url:""};console.error("Error loading profile:",n);if(a===0)await new Promise(r=>setTimeout(r,500))}return{_error:!0,display_name:"",avatar_url:""}}async function initChatSession(e){
window.ebAvatarFrames?.setAccount(supabaseClient,e.id);
for(const id of ["userAvatar","dropdownAvatar","sidebarProfileAvatar"])window.ebAvatarFrames?.bind(document.getElementById(id)?.parentElement,e.id);
showChatLoader();
const latestMessages = Promise.resolve(historyRange({ ascending: false, limit: HISTORY_PAGE_SIZE }))
  .catch(error => ({ error }));
try{lastMessageDate=null,lastRenderedUserId=null,lastRenderedTimestamp=null,loginScreen.style.display="none",userInfo.style.display="flex",currentProfile=await loadProfile(e.id),!currentProfile._error&&currentProfile.id&&!currentProfile.display_name&&e.user_metadata?.full_name&&(currentProfile.display_name=e.user_metadata.full_name,currentProfile.avatar_url=currentProfile.avatar_url||e.user_metadata.avatar_url||"",await supabaseClient.from("profiles").update({display_name:currentProfile.display_name,avatar_url:currentProfile.avatar_url}).eq("id",e.id)),!currentProfile._error&&currentProfile.id&&!currentProfile.username&&((currentProfile.username=normalizeUsername(e.user_metadata?.username||currentProfile.display_name||e.email?.split("@")[0]||"user")),await isUsernameTaken(currentProfile.username,e.id)&&(currentProfile.username=currentProfile.username.slice(0,15)+"_"+e.id.slice(0,4)),await supabaseClient.from("profiles").update({username:currentProfile.username}).eq("id",e.id)),userAvatar.src=toMediaUrl(currentProfile.avatar_url)||"default-avatar.jpg",userName.textContent=currentProfile.display_name||e.email,messageInput.disabled=!1,messageInput.placeholder="Ketik pesan...",sendButton.disabled=!1,typingChannel&&supabaseClient.removeChannel(typingChannel),typingChannel=supabaseClient.channel("typing_status_changes").on("postgres_changes",{event:"*",schema:"public",table:"typing_status"},async()=>{const{data:n}=await supabaseClient.from("typing_status").select("*").eq("typing",!0);humanTypingList=(n||[]).filter(a=>a.user_id!==currentUser.id).map(a=>({user_id:a.user_id,user_name:a.user_name})),syncCombinedTypingIndicator()}).on("broadcast",{event:"bot_typing"},({payload:n})=>{setBotTyping(Boolean(n&&n.active))}).subscribe(),addMentionPerson(currentProfile.display_name,toMediaUrl(currentProfile.avatar_url),currentUser.id),await Promise.all([loadMentionPeople().catch(()=>{}),loadVipUsers().catch(()=>{}),window.ebReadStatus&&window.ebReadStatus.load().catch(()=>{})]),typeof usersCache<"u"&&usersCache.forEach(n=>addMentionPerson(n.name,n.avatar,n.id));const{data:t}=await latestMessages;
if(currentUser?.id!==e.id)return;
window.ebPinBanner?.load().catch(()=>{});
window.ebStickerStore?.load().catch(()=>{});hideChatLoader();const initial=(t||[]).reverse();hasMoreMessages=initial.length===HISTORY_PAGE_SIZE,initial.forEach(n=>renderMessage(n,!0)),window.ebReadStatus&&window.ebReadStatus.applyInitialUnread(initial),document.getElementById("unreadDivider")?(document.getElementById("unreadDivider").scrollIntoView({block:"center"}),stopInitialScrollLock()):(scrollToBottom(),startInitialScrollLock()),window.ebReactions&&(Promise.resolve(window.ebReactions.loadForMessages(initial.map(n=>n.id))).then(()=>{initialScrollLock&&scrollToBottom()}).catch(()=>{}),window.ebReactions.subscribe()),setTimeout(()=>{if(currentUser?.id!==e.id||window.ebMessageLink.openFromLocation())return;const ud=document.getElementById("unreadDivider");ud?ud.scrollIntoView({block:"center"}):initialScrollLock&&scrollToBottom();checkUrlProfileSlug()},600),messagesChannel&&supabaseClient.removeChannel(messagesChannel),supabaseClient.channel("vip_users_changes").on("postgres_changes",{event:"*",schema:"public",table:"vip_users"},()=>loadVipUsers().catch(()=>{})).subscribe(),profilesChannel&&supabaseClient.removeChannel(profilesChannel),profilesChannel=supabaseClient.channel("profiles_verified_changes").on("postgres_changes",{event:"*",schema:"public",table:"profiles"},n=>{const a=n.new;if(!a||!a.id)return;const s=Boolean(a.is_verified),dn=(a.display_name||"").trim(),un=(a.username||"").trim(),av=toMediaUrl(a.avatar_url)||"";s?verifiedUsers.add(a.id):verifiedUsers.delete(a.id),profileDirectory.set(a.id,{displayName:dn,username:un,avatar:av}),currentUser&&a.id===currentUser.id&&currentProfile&&(currentProfile.is_verified=s,dn&&(currentProfile.display_name=dn),un&&(currentProfile.username=un),a.avatar_url&&(currentProfile.avatar_url=a.avatar_url));const i=usersCache.find(o=>o.id===a.id);i&&(i.verified=s,dn&&(i.name=dn),un&&(i.username=un),av&&(i.avatar=av),a.last_seen&&(i.lastSeen=a.last_seen));const md=mentionDirectory.get(a.id);md&&(dn&&(md.displayName=dn),un&&(md.name=un),av&&(md.avatar=av)),syncVerifiedBadges(a.id),window.ebPresence&&window.ebPresence.refresh&&window.ebPresence.refresh()}).subscribe(),messagesChannel=supabaseClient.channel("messages_changes").on("postgres_changes",{event:"INSERT",schema:"public",table:"messages"},n=>{renderMessage(n.new),window.ebReadStatus&&window.ebReadStatus.onIncoming(n.new,isUserAtBottom),window.ebNotify&&window.ebNotify.onIncoming(n.new,{userId:currentUser&&currentUser.id,atBottom:isUserAtBottom,mentioned:mentionsMe(n.new.text)})}).on("postgres_changes",{event:"UPDATE",schema:"public",table:"messages"},n=>updateMessage(n.new)).on("postgres_changes",{event:"DELETE",schema:"public",table:"messages"},n=>removeDeletedMessage(n.old?.id)).subscribe(n=>{n==="SUBSCRIBED"&&window.ebNotify&&(window.ebNotify.announceJoin(currentUser,currentProfile),window.ebNotify.maybePrompt())})}finally{hideChatLoader()}}function endChatSession(){window.ebAvatarFrames?.setAccount(supabaseClient,null);chatHistoryVersion++;historyGaps.clear();removedMessageIds.clear();jumpingToId=null;window.cancelUpload();stopInitialScrollLock(),hideChatLoader(),hasMoreMessages=!1,latestMsgRef=null,window.ebReactions&&window.ebReactions.reset(),window.ebReadStatus&&window.ebReadStatus.reset(),window.ebPinBanner&&window.ebPinBanner.reset(),window.ebSelectMode&&window.ebSelectMode.exit(),loginScreen.style.display="flex",userInfo.style.display="none",messageInput.disabled=!0,messageInput.placeholder="Silakan login untuk mengirim pesan",sendButton.disabled=!0,document.getElementById("messages").innerHTML="",messageElements={},lastMessageDate=null,lastRenderedUserId=null,lastRenderedTimestamp=null,typingIndicatorEl=null,clearTimeout(typingIndicatorRemoveTimer),cleanupObjectUrls(),messagesChannel&&(supabaseClient.removeChannel(messagesChannel),messagesChannel=null),typingChannel&&(supabaseClient.removeChannel(typingChannel),typingChannel=null),profilesChannel&&(supabaseClient.removeChannel(profilesChannel),profilesChannel=null)}window.addEventListener("beforeunload",cleanupObjectUrls),document.addEventListener("DOMContentLoaded",function(){document.getElementById("showRegister").addEventListener("click",function(t){t.preventDefault(),document.getElementById("emailLoginForm").style.display="none",document.getElementById("emailRegisterForm").style.display="flex"}),document.getElementById("showLogin").addEventListener("click",function(t){t.preventDefault(),document.getElementById("emailRegisterForm").style.display="none",document.getElementById("emailLoginForm").style.display="flex"}),document.querySelector(".file-upload-btn").addEventListener("click",()=>{document.getElementById("fileInput").click()}),messageInput.addEventListener("input",()=>{currentUser&&(messageInput.style.height="auto",messageInput.style.height=messageInput.scrollHeight+"px",setTypingStatus(!0),clearTimeout(typingTimeout),typingTimeout=setTimeout(()=>{setTypingStatus(!1)},1500))}),messageInput.addEventListener("keydown",t=>{mentionKeydown(t)||t.isComposing||t.key!=="Enter"||t.shiftKey||window.matchMedia("(pointer: coarse)").matches||/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)||(t.preventDefault(),sendMessage())}),messageInput.addEventListener("input",mentionCheck),messageInput.addEventListener("click",mentionCheck),messageInput.addEventListener("blur",()=>setTimeout(hideMentionSuggest,120)),document.getElementById("messages").addEventListener("wheel",t=>{t.deltaY<0&&stopInitialScrollLock()},{passive:!0}),document.getElementById("messages").addEventListener("touchstart",()=>stopInitialScrollLock(),{passive:!0}),document.getElementById("messages").addEventListener("load",()=>{initialScrollLock&&scrollToBottom()},!0),document.getElementById("messages").addEventListener("scroll",()=>{const t=document.getElementById("messages"),n=t.scrollHeight-t.scrollTop-t.clientHeight<150;isUserAtBottom=n,document.getElementById("scrollBtn").classList.toggle("visible",!n),n&&window.ebReadStatus&&latestMsgRef&&window.ebReadStatus.markRead(latestMsgRef),!initialScrollLock&&t.scrollTop<80&&loadOlderMessages()}),document.addEventListener("DOMContentLoaded",()=>{window.ebSwipeReply&&window.ebSwipeReply.init(),window.ebMessageMenu&&window.ebMessageMenu.init(),window.ebClipboard&&window.ebClipboard.init()}),document.addEventListener("keydown",function(t){const n=t.key==="Enter"&&t.target.closest&&t.target.closest(".message-reply-container[data-reply-id]");n&&(t.preventDefault(),jumpToMessage(n.dataset.replyId))}),document.addEventListener("click",function(t){const n=t.target.closest&&t.target.closest(".message-reply-container[data-reply-id]");if(n)return t.stopPropagation(),void jumpToMessage(n.dataset.replyId);t.target.tagName==="IMG"&&t.target.closest(".file-message .message-content")&&showImageModal(t.target.src),t.target.tagName==="VIDEO"&&t.target.closest(".file-message .message-content")&&showVideoModal(t.target.src)}),nameInput.addEventListener("input",function(){nameCharCount.textContent=`${nameInput.value.length}/20`});let e=null;supabaseClient.auth.onAuthStateChange((t,n)=>{clearTimeout(typingTimeout);const a=n?.user||null;a?(currentUser=a,e!==a.id&&(e=a.id,initChatSession(a)),window.location.hash&&window.history.replaceState(null,"",window.location.pathname+window.location.search)):(e=null,currentUser=null,currentProfile=null,document.documentElement.classList.remove("has-session"),endChatSession())}),document.documentElement.classList.contains("has-session")&&showChatLoader(),supabaseClient.auth.getSession().then(({data:{session:t}})=>{const n=t?.user||null;n||(document.documentElement.classList.remove("has-session"),hideChatLoader());n&&e!==n.id&&(currentUser=n,e=n.id,initChatSession(n))}).catch(()=>{document.documentElement.classList.remove("has-session"),hideChatLoader()})}),(function(){const e=document.getElementById("inputAreaBottom"),t=document.getElementById("messages");if(!window.visualViewport||!e||!t)return;let n=null,a=0;const s=()=>{n&&cancelAnimationFrame(n),n=requestAnimationFrame(()=>{if(window.visualViewport.scale>1.05)return;const o=window.visualViewport.height,l0=Math.max(0,window.innerHeight-o),l=l0>120&&document.activeElement===messageInput?l0:0;if(l===a)return;a=l,e.style.transition="none",e.style.bottom=l>0?l+"px":"0px",t.style.paddingBottom=l>0?l+78+"px":"";const d=t.scrollHeight-t.scrollTop-t.clientHeight<150;l>0&&d&&(t.scrollTop=t.scrollHeight)})},i=()=>{n&&cancelAnimationFrame(n),n=requestAnimationFrame(()=>{a=0,e.style.bottom="0px",t.style.paddingBottom=""})};window.visualViewport.addEventListener("resize",s),window.visualViewport.addEventListener("scroll",s),messageInput.addEventListener("blur",()=>setTimeout(i,100))})();let mentionState=null;function mentionBox(){let e=document.getElementById("mentionSuggest");if(!e){e=document.createElement("div"),e.id="mentionSuggest",e.className="mention-suggest",e.setAttribute("role","listbox"),e.hidden=!0;const t=messageInput.closest(".input-wrapper")||messageInput.parentNode;t.insertBefore(e,t.firstChild)}return e}function hideMentionSuggest(){mentionState=null;const e=document.getElementById("mentionSuggest");e&&(e.hidden=!0,e.innerHTML="")}const BOT_COMMANDS=[{name:"play",usage:"<judul lagu>",desc:"Amba Bot · Putar lagu YouTube (MP3)"}];function mentionCheck(){if(!currentUser)return;const e=messageInput.selectionStart||0,before=messageInput.value.slice(0,e),cmdMatch=before.match(/^([./])([^\s]*)$/);if(cmdMatch){const prefix=cmdMatch[1],q=cmdMatch[2].toLowerCase(),cmds=BOT_COMMANDS.filter(c=>c.name.startsWith(q)).map(c=>({cmd:!0,prefix,name:c.name,usage:c.usage,desc:c.desc}));return cmds.length?(mentionState={start:0,end:e,items:cmds,active:0},void drawMentionSuggest()):hideMentionSuggest()}const t=before.match(/(^|\s)@([^\s@]{0,20})$/);if(!t)return hideMentionSuggest();const n=t[2].toLowerCase(),a=getDisplayName().trim().toLowerCase(),s=[];MENTION_ALL.some(o=>o.startsWith(n))&&s.push({all:!0,name:"all"});const seenIds=new Set,pool=[];for(const o of mentionDirectory.values())o.id&&!seenIds.has(o.id)&&(seenIds.add(o.id),pool.push(o));for(const o of mentionPeople.values())if(!o.id||!seenIds.has(o.id))o.id&&seenIds.add(o.id),pool.push(o);const i=pool.filter(o=>{if(currentUser&&o.id&&o.id===currentUser.id)return!1;const l=(o.name||"").toLowerCase(),d=(o.displayName||"").toLowerCase();if(!o.id&&l===a)return!1;const matchStr=x=>x&&(x.startsWith(n)||x.split(/\s+/).some(w=>w.startsWith(n)));return matchStr(l)||matchStr(d)}).sort((o,l)=>{const on=(o.displayName||o.name||"").toLowerCase(),ln=(l.displayName||l.name||"").toLowerCase(),os=on.startsWith(n)||(o.name||"").toLowerCase().startsWith(n),ls=ln.startsWith(n)||(l.name||"").toLowerCase().startsWith(n);return+ls-+os||on.localeCompare(ln)});if(s.push(...i),!s.length)return hideMentionSuggest();mentionState={start:e-n.length-1,end:e,items:s,active:0},drawMentionSuggest()}function drawMentionSuggest(){const e=mentionBox();e.innerHTML="",mentionState.items.forEach((n,a)=>{const s=document.createElement("button");s.type="button",s.className="mention-option"+(a===mentionState.active?" active":""),s.setAttribute("role","option"),s.setAttribute("aria-selected",a===mentionState.active?"true":"false"),s.innerHTML=n.cmd?`<span class="mention-all-ico"><i class="fas fa-music"></i></span><span class="mention-option-text"><b>${escapeHtml(n.prefix+n.name)} ${escapeHtml(n.usage)}</b><small>${escapeHtml(n.desc)}</small></span>`:n.all?'<span class="mention-all-ico"><i class="fas fa-users"></i></span><span class="mention-option-text"><b>@all</b><small>Tag semua orang</small></span>':`<img src="${escapeHtml(n.avatar||"default-avatar.jpg")}" alt="" onerror="this.src='default-avatar.jpg'"><span class="mention-option-text"><b>${escapeHtml(n.displayName||n.name)}</b>${n.displayName&&n.name&&n.displayName.toLowerCase()!==n.name.toLowerCase()?`<small>@${escapeHtml(n.name)}</small>`:""}</span>`,s.addEventListener("mousedown",i=>i.preventDefault()),s.addEventListener("click",()=>pickMention(a)),e.appendChild(s)}),e.hidden=!1;const t=e.children[mentionState.active];t&&t.scrollIntoView({block:"nearest"})}function pickMention(e){if(!mentionState)return;const t=mentionState.items[e];if(!t)return;const n=(t.cmd?t.prefix:"@")+t.name+" ",a=messageInput.value;messageInput.value=a.slice(0,mentionState.start)+n+a.slice(mentionState.end);const s=mentionState.start+n.length;messageInput.setSelectionRange(s,s),hideMentionSuggest(),messageInput.focus(),messageInput.dispatchEvent(new Event("input"))}function mentionKeydown(e){if(!mentionState)return!1;const t=mentionState.items.length;return e.key==="ArrowDown"?(e.preventDefault(),mentionState.active=(mentionState.active+1)%t,drawMentionSuggest(),!0):e.key==="ArrowUp"?(e.preventDefault(),mentionState.active=(mentionState.active-1+t)%t,drawMentionSuggest(),!0):e.key==="Enter"||e.key==="Tab"?(e.preventDefault(),pickMention(mentionState.active),!0):e.key==="Escape"&&(e.preventDefault(),hideMentionSuggest(),!0)}const userStats={};function trackUserStat(e){if(!e.user_id||e.deleted||e.file_type==="system/join")return;const t=Date.parse(e.created_at)||0,n=userStats[e.user_id]||(userStats[e.user_id]={count:0,first:t,last:t});n.count++,t<n.first&&(n.first=t),t>n.last&&(n.last=t)}function fmtUserDate(e){return e?new Date(e).toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric"}):"-"}async function copyToClipboard(text, successLabel) {
  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.readOnly = true;
    field.style.cssText = "position:fixed;inset:auto auto 0 0;opacity:0;pointer-events:none";
    const focused = document.activeElement;
    document.body.appendChild(field);
    field.select();
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    } finally {
      field.remove();
      focused?.focus({ preventScroll: true });
    }
  }
  showChatToast(copied ? successLabel || "Tersalin" : "Gagal menyalin");
  return copied;
}const AMBA_BOT_PROFILE={id:"amba-bot",isBot:!0,name:"Amba Bot",username:"ambabot",avatar:toMediaUrl("https://cdn.zass.in/7FyG0dKE5D.jpg"),lastSeen:"",admin:!1,verified:!1,bio:"Bot musik bawaan Eberardos. Ketik .play atau /play <judul lagu> untuk memutar MP3 dari YouTube.",bioOn:!0,banner:"",bannerDim:60,songUrl:"",songTitle:""};function ensureBotInUsersCache(list){return[AMBA_BOT_PROFILE,...list.filter(u=>u.id!=="amba-bot")]}let usersCache=[AMBA_BOT_PROFILE],usersLastFocus=null,usersDirect=!1;function usersPanel(){let e=document.getElementById("usersPanel");if(e)return e;const t=document.createElement("div");return t.className="users-overlay",t.id="usersOverlay",t.addEventListener("click",closeUserList),document.body.appendChild(t),e=document.createElement("section"),e.className="users-panel",e.id="usersPanel",e.setAttribute("role","dialog"),e.setAttribute("aria-modal","true"),e.setAttribute("aria-labelledby","usersTitle"),e.innerHTML='<header class="users-head"><button type="button" class="icon-btn users-back" aria-label="Tutup"><i class="fas fa-arrow-left"></i></button><div class="users-head-text"><h2 id="usersTitle">User</h2><small id="usersSub"></small></div></header><div class="users-view" id="usersListView"><label class="users-search"><i class="fas fa-magnifying-glass" aria-hidden="true"></i><input type="search" id="usersSearch" placeholder="Cari nama atau ID" aria-label="Cari user" autocomplete="off"></label><div class="users-list" id="usersList" role="list"></div><p class="users-empty" id="usersEmpty" hidden></p></div><div class="users-view" id="usersDetail" hidden></div>',document.body.appendChild(e),e.querySelector(".users-back").addEventListener("click",()=>usersBackOrClose()),e.querySelector("#usersSearch").addEventListener("input",drawUserList),document.addEventListener("keydown",n=>{n.key==="Escape"&&e.classList.contains("open")&&(n.stopPropagation(),usersBackOrClose())}),e}window.openUserList=async function(){if(!currentUser)return;usersDirect=!1,usersLastFocus=document.activeElement;const e=usersPanel();showUsersList(),document.getElementById("usersSearch").value="",document.getElementById("usersOverlay").classList.add("open"),e.classList.add("open"),setTimeout(()=>document.getElementById("usersSearch").focus(),60);const t=document.getElementById("usersList"),n=document.getElementById("usersEmpty");usersCache.some(u=>!u.isBot)||(t.innerHTML="",n.hidden=!1,n.innerHTML=window.ebLoadingDots?window.ebLoadingDots.html(7,"Memuat daftar pengguna"):"Memuat daftar user...");const{data:a,error:s}=await supabaseClient.from("profiles").select("id,display_name,username,avatar_url,bio,banner_url,banner_dim,song_url,song_title,last_seen,is_verified,updated_at");if(s&&!usersCache.length)return n.hidden=!1,void(n.textContent="Gagal memuat daftar user");a&&(usersCache=ensureBotInUsersCache(a.map(i=>(i.is_verified?verifiedUsers.add(i.id):verifiedUsers.delete(i.id),{id:i.id,name:(i.display_name||"").trim()||"Tanpa nama",username:(i.username||"").trim()||normalizeUsername(i.display_name||i.id),avatar:toMediaUrl(i.avatar_url)||"",lastSeen:i.last_seen||"",admin:isAdmin(i.id===currentUser?.id?currentUser.email:""),verified:Boolean(i.is_verified),bio:typeof i.bio=="string"?i.bio.trim():"",bioOn:"bio"in i,banner:toMediaUrl(i.banner_url)||"",bannerDim:Number(i.banner_dim)||60,songUrl:toMediaUrl(i.song_url)||"",songTitle:(i.song_title||"").trim()})).sort((i,o)=>+(o.id===currentUser.id)-+(i.id===currentUser.id)||i.name.localeCompare(o.name,"id",{sensitivity:"base"})))),drawUserList()};function closeUserList(){if(currentProfileAudio){currentProfileAudio.pause();currentProfileAudio=null;currentProfileBtn=null;}const e=document.getElementById("usersPanel");e&&(e.classList.remove("open"),document.getElementById("usersOverlay").classList.remove("open"),usersLastFocus&&usersLastFocus.focus&&usersLastFocus.focus());if(window.location.pathname.startsWith("/@"))window.history.pushState(null,"","/");}function showUsersList(){const up=document.getElementById("usersPanel");up&&up.classList.remove("detail-mode");document.getElementById("usersDetail").hidden=!0;document.getElementById("usersListView").hidden=!1;document.getElementById("usersTitle").textContent="User";if(window.location.pathname.startsWith("/@"))window.history.pushState(null,"","/");document.getElementById("usersSub").textContent=usersCache.length?usersCache.length+" akun terdaftar":""}function userBadges(e){if(e.isBot)return'<span class="bot-badge"><i class="fas fa-robot"></i> BOT</span>';const t=vipTitle(e.id);return(t?vipBadge(t,e.id):e.admin?'<span class="admin-badge">ADMIN</span>':"")+(e.id===currentUser.id?'<span class="users-you">Kamu</span>':"")}function drawUserList(){const e=document.getElementById("usersList"),t=document.getElementById("usersEmpty"),n=document.getElementById("usersSearch").value.trim().toLowerCase(),a=n.replace(/[-\s]/g,""),s=n?usersCache.filter(i=>i.name.toLowerCase().includes(n)||(i.username&&i.username.toLowerCase().includes(n))||a&&i.id.replace(/-/g,"").startsWith(a)):usersCache;document.getElementById("usersSub").textContent=usersCache.length+" akun terdaftar",e.innerHTML=s.map(i=>`<button type="button" class="users-row" role="listitem" data-uid="${escapeHtml(i.id)}"><span class="users-avatar-wrap eb-avatar-frame" data-avatar-user="${escapeHtml(i.id)}"><img src="${escapeHtml(i.avatar||"default-avatar.jpg")}" alt="" loading="lazy" onerror="this.src='default-avatar.jpg'">${window.ebPresence?window.ebPresence.dotHtml(i):""}</span><span class="users-row-main"><span class="users-row-name"><b>${escapeHtml(i.name)}</b>${verifiedBadgeHtml(i.id)}${userBadges(i)}</span><small class="users-row-sub"><span class="users-slug">@${escapeHtml(i.username||normalizeUsername(i.name))}</span></small>${window.ebPresence?window.ebPresence.rowHtml(i):""}</span>${i.songUrl?`<span class="user-row-song-btn" onclick="event.stopPropagation();toggleProfileSong(this,'${escapeHtml(i.songUrl)}')" title="${escapeHtml(i.songTitle||'Putar Lagu')}"><i class="fas fa-compact-disc"></i></span>`:""}<i class="fas fa-chevron-right" aria-hidden="true"></i></button>`).join(""),e.querySelectorAll(".users-row").forEach(i=>i.addEventListener("click",()=>showUserDetail(i.dataset.uid))),t.hidden=s.length>0,s.length||(t.textContent=n?"Gak ada user yang cocok":"Belum ada user")}function showUserDetail(e){const t=usersCache.find(o=>o.id===e);if(!t)return;currentDetailUid=t.id;if(currentUser&&t.id===currentUser.id&&currentProfile){if(currentProfile.display_name)t.name=currentProfile.display_name;if(currentProfile.username)t.username=currentProfile.username;if(currentProfile.banner_url)t.banner=toMediaUrl(currentProfile.banner_url);if(currentProfile.banner_dim)t.bannerDim=Number(currentProfile.banner_dim)||60;if(currentProfile.song_url)t.songUrl=toMediaUrl(currentProfile.song_url);if(currentProfile.song_title)t.songTitle=(currentProfile.song_title||"").trim();}const n=userStats[e]||{count:0,first:0,last:0},a=document.getElementById("usersDetail"),s=t.id!==currentUser.id,vStyle=vipCardStyle(e);let heroStyle="",heroClass="",avatarStyle="",nameStyle="";if(vStyle){try{const j=JSON.parse(vStyle);let allKf="";if(j.cardStyle){const ext=extractKeyframes(j.cardStyle);heroStyle=`style="${escapeHtml(ext.inlineCss)}"`;ext.keyframes&&(allKf+=ext.keyframes+"\n");}if (j.avatarStyle) {
  const shadow = window.ebVipAvatarStyle?.(extractKeyframes(j.avatarStyle).inlineCss);
  if (shadow) avatarStyle = `style="${escapeHtml(shadow)}"`;
}if(j.nameStyle){const ext=extractKeyframes(j.nameStyle);nameStyle=`style="${escapeHtml(ext.inlineCss)}"`;ext.keyframes&&(allKf+=ext.keyframes+"\n");}if(j.badgeStyle){const ext=extractKeyframes(j.badgeStyle);ext.keyframes&&(allKf+=ext.keyframes+"\n");}let kfEl=document.getElementById("vipDetailKeyframes");kfEl||(kfEl=document.createElement("style"),kfEl.id="vipDetailKeyframes",document.head.appendChild(kfEl));kfEl.textContent=allKf;heroClass=" vip-custom-hero";}catch{const ext=extractKeyframes(vStyle);heroStyle=`style="${escapeHtml(ext.inlineCss)}"`;heroClass=" vip-custom-hero";}}const hasBanner=Boolean(t.banner),bannerDim=Number(t.bannerDim)||60;const up=document.getElementById("usersPanel");up&&up.classList.add("detail-mode");const coverStyle=hasBanner?`style="background-image:url('${escapeHtml(t.banner)}');filter:brightness(${bannerDim}%)"`:heroStyle;const songHtml=t.songUrl?`<button type="button" class="cover-song-pill" data-song-url="${escapeHtml(t.songUrl)}" onclick="toggleProfileSong(this,'${escapeHtml(t.songUrl)}')" aria-label="Putar lagu ${escapeHtml(t.songTitle||"Lagu Profil")}"><span class="cover-song-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span class="cover-song-title">${escapeHtml(t.songTitle||"Lagu Profil")}</span></button>`:(!s?`<a href="profile.html" class="cover-song-pill"><span class="cover-song-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span class="cover-song-title">Pasang Lagu</span></a>`:"");document.getElementById("usersListView").hidden=!0,a.hidden=!1,document.getElementById("usersTitle").textContent=s?"Info user":"Profil saya";document.getElementById("usersSub").textContent=t.name;const handleName=t.username||normalizeUsername(t.name);const userSlug=encodeURIComponent(handleName);if(userSlug&&window.location.pathname!=="/@"+userSlug){window.history.pushState({ebdProfile:t.id,slug:handleName},"","/@"+userSlug);}const profileUrl=`${window.location.host}/@${userSlug}`;a.innerHTML=`<div class="cover-profile"><div class="cover-banner${heroClass}" ${coverStyle}><button type="button" class="cover-round-btn cover-back-btn" id="coverBackBtn" aria-label="Kembali"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"></path></svg></button>${songHtml}</div><span class="eb-avatar-frame eb-cover-frame" data-avatar-user="${escapeHtml(t.id)}" ${avatarStyle}><img class="cover-avatar" src="${escapeHtml(t.avatar||"default-avatar.jpg")}" alt="" onerror="this.src='default-avatar.jpg'"></span><div class="cover-actions">${s?`<button type="button" class="cover-tag-btn"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"></path></svg> Tag di chat</button>`:`<a href="profile.html" class="cover-tag-btn"><i class="fas fa-pen"></i> Edit Profil</a>`}<button type="button" class="cover-round-btn cover-link-btn" aria-label="Salin link profil"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1 1"></path><path d="M14 10a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.6l1-1"></path></svg></button></div><div class="cover-identity"><h1 class="cover-name"><span class="cover-name-text" ${nameStyle}>${escapeHtml(t.name)}</span>${verifiedBadgeHtml(t.id)}${userBadges(t)}</h1><div class="cover-handle-row"><span class="cover-handle">@${escapeHtml(handleName)}</span>${window.ebPresence?`<span class="cover-dot">·</span>${window.ebPresence.detailHtml(t)}`:""}</div>${s&&canManageProfileVerification(t.id)?'<button type="button" class="cover-verify-btn cover-verify-action" id="coverVerifyBtn"></button>':""}${t.bio?`<p class="cover-bio">${escapeHtml(t.bio)}</p>`:s?"":t.bioOn?'<a class="cover-bio cover-bio-empty" href="profile.html"><i class="fas fa-pen"></i> Tambah bio</a>':""}</div><div class="cover-stats"><div><b>${n.count}</b><span>Pesan</span></div><div class="cover-stat-mid"><b>${fmtUserDate(n.first)}</b><span>Bergabung</span></div><div><b>${fmtUserDate(n.last)}</b><span>Terakhir chat</span></div></div><div class="cover-tabs" role="tablist"><button type="button" class="cover-tab active" data-tab="msgs" role="tab" aria-selected="true"><i class="far fa-comment-dots" aria-hidden="true"></i><span>Pesan</span></button><button type="button" class="cover-tab" data-tab="media" role="tab" aria-selected="false"><i class="far fa-images" aria-hidden="true"></i><span>Media</span></button><button type="button" class="cover-tab" data-tab="info" role="tab" aria-selected="false"><i class="fas fa-circle-info" aria-hidden="true"></i><span>Info</span></button></div><div class="cover-tab-body" id="coverTabBody"></div></div>`,a.querySelector("#coverBackBtn").addEventListener("click",()=>usersBackOrClose()),a.querySelector(".cover-link-btn").addEventListener("click",()=>copyProfileSlug(handleName));const tabBody=a.querySelector("#coverTabBody"),tabs=a.querySelectorAll(".cover-tab");let activeTab="msgs",userRows=null,fetchDone=!1;const infoHtml=`<div class="cover-info-panel"><div class="cover-info-card"><div class="cover-info-row"><span class="cover-info-ico"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1 1"></path><path d="M14 10a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.6l1-1"></path></svg></span><div class="cover-info-meta"><div class="cover-info-lbl">Link profil</div><div class="cover-info-val">${escapeHtml(profileUrl)}</div></div><button type="button" class="cover-copy-btn cover-copy-slug" aria-label="Salin link"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"></rect><path d="M5 15V6a2 2 0 0 1 2-2h9"></path></svg></button></div><div class="cover-info-row cover-info-sep"><span class="cover-info-ico"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"></rect><circle cx="9" cy="11" r="2"></circle><path d="M14 10h4M14 14h4M6 16c.6-1.5 1.7-2 3-2s2.4.5 3 2"></path></svg></span><div class="cover-info-meta"><div class="cover-info-lbl">User ID</div><div class="cover-info-val">${escapeHtml(t.id)}</div></div><button type="button" class="cover-copy-btn users-copy" aria-label="Salin ID"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"></rect><path d="M5 15V6a2 2 0 0 1 2-2h9"></path></svg></button></div></div></div>`;const fmtMsgTime=ts=>{const d=new Date(ts);return d.toLocaleDateString("id-ID",{day:"numeric",month:"short"})+", "+d.toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}).replace(":",".")};const renderTab=()=>{if(currentDetailUid!==t.id)return;if(activeTab==="info"){tabBody.innerHTML=infoHtml,tabBody.querySelector(".cover-copy-slug").addEventListener("click",()=>copyProfileSlug(handleName)),tabBody.querySelector(".users-copy").addEventListener("click",()=>copyToClipboard(t.id,"ID disalin"));return}if(!fetchDone){tabBody.innerHTML=window.ebLoadingDots?window.ebLoadingDots.html(7,"Memuat profil"):'<div class="cover-tab-empty">Memuat...</div>';return}const rows=userRows||[];if(activeTab==="msgs"){const msgs=rows.filter(m=>m.text||m.file_type);if(!msgs.length){tabBody.innerHTML='<div class="cover-tab-empty">Belum ada pesan</div>';return}tabBody.innerHTML=msgs.map(m=>`<button type="button" class="cover-msg-item" data-mid="${escapeHtml(String(m.id))}"><div class="cover-msg-text">${escapeHtml(m.text||mediaLabel(m.file_type,m.file_name)||"Pesan")}</div><div class="cover-msg-time">${escapeHtml(fmtMsgTime(m.created_at))}</div></button>`).join(""),tabBody.querySelectorAll(".cover-msg-item").forEach(btn=>btn.addEventListener("click",()=>{const mid=btn.dataset.mid;closeUserList(),jumpToMessage(mid)}));return}const meds=rows.filter(m=>m.file_url&&(/^(image|video)/.test(m.file_type||"")||m.file_type==="sticker/webp"));if(!meds.length){tabBody.innerHTML='<div class="cover-tab-empty">Belum ada media</div>';return}tabBody.innerHTML=`<div class="cover-media-grid">${meds.map((m,idx)=>{const u=toMediaUrl(m.file_url),isVid=(m.file_type||"").startsWith("video");return`<button type="button" class="cover-media-tile" data-idx="${idx}">${isVid?`<video src="${escapeHtml(u)}" muted playsinline preload="metadata"></video><span class="cover-media-badge"><i class="fas fa-play"></i></span>`:`<img src="${escapeHtml(u)}" alt="" loading="lazy">`}</button>`}).join("")}</div>`,tabBody.querySelectorAll(".cover-media-tile").forEach(tile=>tile.addEventListener("click",()=>{const m=meds[Number(tile.dataset.idx)];if(!m)return;const u=toMediaUrl(m.file_url);(m.file_type||"").startsWith("video")?showVideoModal(u,m.file_name||"video.mp4"):showImageModal(u)}))};tabs.forEach(tb=>tb.addEventListener("click",()=>{activeTab=tb.dataset.tab,tabs.forEach(x=>{const on=x===tb;x.classList.toggle("active",on),x.setAttribute("aria-selected",on?"true":"false")}),renderTab()})),renderTab();const botMsgQuery=t.isBot?supabaseClient.from("messages").select("id,text,file_url,file_name,file_type,created_at,deleted").is("user_id",null).eq("user_name","Amba Bot"):supabaseClient.from("messages").select("id,text,file_url,file_name,file_type,created_at,deleted").eq("user_id",t.id);botMsgQuery.eq("deleted",!1).order("created_at",{ascending:!1}).limit(30).then(({data:rows})=>{fetchDone=!0,userRows=(rows||[]).filter(m=>m.file_type!=="system/join"),renderTab()},()=>{fetchDone=!0,userRows=[],renderTab()});bindProfileVerification(a.querySelector("#coverVerifyBtn"),t.id);const i=a.querySelector("button.cover-tag-btn");i&&i.addEventListener("click",()=>{closeUserList();const o=messageInput.value,l=(o&&!/\s$/.test(o)?" ":"")+"@"+handleName+" ";messageInput.value=o+l,messageInput.focus(),messageInput.setSelectionRange(messageInput.value.length,messageInput.value.length),messageInput.dispatchEvent(new Event("input"))}),a.scrollTop=0}
;function usersBackOrClose(){if(document.getElementById("usersDetail").hidden||usersDirect)usersDirect=!1,closeUserList();else showUsersList()}async function refreshUsersCache(){const{data:e,error:t}=await supabaseClient.from("profiles").select("id,display_name,username,avatar_url,bio,banner_url,banner_dim,song_url,song_title,last_seen,is_verified,updated_at");if(t||!e)return;usersCache=ensureBotInUsersCache(e.map(n=>(n.is_verified?verifiedUsers.add(n.id):verifiedUsers.delete(n.id),profileDirectory.set(n.id,{displayName:(n.display_name||"").trim(),username:(n.username||"").trim(),avatar:toMediaUrl(n.avatar_url)||""}),{id:n.id,name:(n.display_name||"").trim()||"Tanpa nama",username:(n.username||"").trim()||normalizeUsername(n.display_name||n.id),avatar:toMediaUrl(n.avatar_url)||"",admin:isAdmin(n.id===currentUser?.id?currentUser.email:""),verified:Boolean(n.is_verified),bio:typeof n.bio=="string"?n.bio.trim():"",bioOn:"bio"in n,banner:toMediaUrl(n.banner_url)||"",bannerDim:Number(n.banner_dim)||60,songUrl:toMediaUrl(n.song_url)||"",songTitle:(n.song_title||"").trim()})).sort((n,a)=>+(a.id===currentUser.id)-+(n.id===currentUser.id)||n.name.localeCompare(a.name,"id",{sensitivity:"base"}))),syncVerifiedBadges()}window.openUserProfile=async function(e,t){await loadVipUsers().catch(()=>{});let n=e||(mentionPeople.get((t||"").trim().toLowerCase())||{}).id||"";const a=l=>usersCache.find(d=>d.id===l||!l&&t&&(d.username===t.trim().toLowerCase()||d.name.toLowerCase()===t.trim().toLowerCase()));let s=a(n);s||(await refreshUsersCache(),s=a(n));if(!s){try{const q=t?supabaseClient.from("profiles").select("id,display_name,username,avatar_url,bio,banner_url,banner_dim,song_url,song_title,last_seen,is_verified,updated_at").or(`username.ilike.${t.trim()},display_name.ilike.${t.trim()}`).limit(1):supabaseClient.from("profiles").select("id,display_name,username,avatar_url,bio,banner_url,banner_dim,song_url,song_title,last_seen,is_verified,updated_at").eq("id",e).limit(1);const{data:u}=await q;if(u&&u[0]){const p=u[0];s={id:p.id,name:(p.display_name||"").trim()||"Tanpa nama",avatar:toMediaUrl(p.avatar_url)||"",admin:isAdmin(p.id===currentUser?.id?currentUser.email:""),verified:Boolean(p.is_verified),bio:typeof p.bio=="string"?p.bio.trim():"",bioOn:"bio"in p,banner:toMediaUrl(p.banner_url)||"",bannerDim:Number(p.banner_dim)||60,songUrl:toMediaUrl(p.song_url)||"",songTitle:(p.song_title||"").trim()};p.is_verified?verifiedUsers.add(p.id):verifiedUsers.delete(p.id);usersCache.push(s);}}catch{}}if(!s)return void showChatToast("Profil user @" + (t||"") + " gak ketemu");usersDirect=!0,usersLastFocus=document.activeElement;const i=usersPanel();document.getElementById("usersSearch").value="",drawUserList(),showUserDetail(s.id),document.getElementById("usersOverlay").classList.add("open"),i.classList.add("open")};document.addEventListener("click",function(e){const t=e.target.closest&&e.target.closest(".mention[data-mention]");t&&(e.preventDefault(),e.stopPropagation(),openUserProfile(t.dataset.uid,t.dataset.mention))}),document.addEventListener("keydown",function(e){if(e.key!=="Enter"&&e.key!==" ")return;const t=e.target.closest&&e.target.closest(".mention[data-mention]");t&&(e.preventDefault(),openUserProfile(t.dataset.uid,t.dataset.mention))});
window.addEventListener("popstate",function(e){if(e.state&&e.state.ebdProfile){showUserDetail(e.state.ebdProfile)}else{const t=document.getElementById("usersPanel");t&&t.classList.contains("open")&&closeUserList()}});
function checkUrlProfileSlug(){if(window.location.pathname.startsWith("/@")){const e=decodeURIComponent(window.location.pathname.slice(2)).trim();e&&openUserProfile("",e)}};checkUrlProfileSlug();
let currentProfileAudio=null,currentProfileBtn=null;
window.toggleProfileSong=function(el,url){
  if(!url)return;
  const icon=el.querySelector(".song-play-icon i")||el.querySelector(".song-play-btn i")||null;
  if(currentProfileAudio&&currentProfileBtn===el){
    if(currentProfileAudio.paused){
      currentProfileAudio.play();
      el.classList.add("playing");
      icon&&(icon.className="fas fa-pause");
    }else{
      currentProfileAudio.pause();
      el.classList.remove("playing");
      icon&&(icon.className="fas fa-play");
    }
    return;
  }
  if(currentProfileAudio){
    currentProfileAudio.pause();
    if(currentProfileBtn){
      currentProfileBtn.classList.remove("playing");
      const prevIcon=currentProfileBtn.querySelector(".song-play-icon i")||currentProfileBtn.querySelector(".song-play-btn i")||null;
      prevIcon&&(prevIcon.className="fas fa-play");
    }
  }
  const audio=new Audio(url);
  currentProfileAudio=audio;
  currentProfileBtn=el;
  audio.addEventListener("play",()=>{el.classList.add("playing");icon&&(icon.className="fas fa-pause")});
  audio.addEventListener("pause",()=>{el.classList.remove("playing");icon&&(icon.className="fas fa-play")});
  audio.addEventListener("ended",()=>{el.classList.remove("playing");icon&&(icon.className="fas fa-play");currentProfileAudio=null;currentProfileBtn=null});
  audio.addEventListener("error",()=>{el.classList.remove("playing");icon&&(icon.className="fas fa-play");showChatToast("Gagal memutar audio profil")});
  audio.play().catch(()=>{el.classList.remove("playing");icon&&(icon.className="fas fa-play")});
};
window.copyProfileSlug=function(name){
  if(!name)return;
  const url=window.location.origin+"/@"+encodeURIComponent(name.trim());
  navigator.clipboard.writeText(url).then(()=>{
    showChatToast("Link profil @"+name+" disalin!");
  }).catch(()=>{
    prompt("Salin link profil:",url);
  });
};
window.addEventListener("focus",function(){if(currentUser){refreshUsersCache().catch(()=>{})}});

function canManageProfileVerification(id) {
  return Boolean(id && currentUser && id !== currentUser.id && window.ebVerifiedBadge?.canManage(currentUser.id));
}

function syncProfileVerificationButton(button, id) {
  if (!button) return;
  const verified = isUserVerified(id);
  button.textContent = verified ? "Cabut centang" : "Beri centang";
  button.classList.toggle("is-verified", verified);
  button.disabled = pendingProfileVerifications.has(id) || !canManageProfileVerification(id);
}

function bindProfileVerification(button, id) {
  if (!button) return;
  syncProfileVerificationButton(button, id);
  button.addEventListener("click", async () => {
    if (!canManageProfileVerification(id) || pendingProfileVerifications.has(id)) return;

    const next = !isUserVerified(id);
    pendingProfileVerifications.add(id);
    button.disabled = true;
    try {
      const { data, error } = await supabaseClient.from("profiles")
        .update({ is_verified: next }).eq("id", id).select("is_verified").single();
      if (error) throw error;
      if (typeof data?.is_verified !== "boolean") throw new Error("Status centang belum terkonfirmasi");

      if (data.is_verified) verifiedUsers.add(id);
      else verifiedUsers.delete(id);
      const cached = usersCache.find(user => user.id === id);
      if (cached) cached.verified = data.is_verified;
      showChatToast(data.is_verified ? "Centang biru diberikan" : "Centang biru dicabut");
    } catch (error) {
      showChatToast("Gagal mengubah centang: " + (error.message || "Coba lagi"));
    } finally {
      pendingProfileVerifications.delete(id);
      syncProfileVerificationButton(button, id);
      syncVerifiedBadges(id);
    }
  });
}
