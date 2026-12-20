import { translateMessage } from "./message-translation.mjs";
import { renderMessageCard } from "./message-card.mjs";

const S="https://cdn.zass.in/upload",U=52428800,SK=524288,b={zass:"https://cdn.zass.in",alya:"https://cdn.alyaurl.cloud"},A="https://athars.space";
const BLOCKED_UPLOAD_EXT=/\.(?:html?|svgz?|m?js|cjs|jsx?|tsx?|exe|dll|bat|cmd|sh|ps1|php\d*|jsp|asp|aspx)$/i;
const ALLOWED_UPLOAD_EXT=/\.(?:png|jpe?g|webp|gif|avif|mp4|mov|webm|m4v|mp3|m4a|aac|ogg|opus|wav|flac|pdf|txt|zip)$/i;
const BLOCKED_UPLOAD_MIME=/^(?:text\/html|image\/svg\+xml|application\/(?:javascript|x-javascript|ecmascript|x-msdownload|x-sh))/i;
const ALLOWED_UPLOAD_MIME=/^(?:image\/(?!svg\+xml)|video\/|audio\/|application\/(?:pdf|zip|x-zip-compressed|octet-stream)|text\/plain)/i;
const STICKER_ALLOWED_MIME=/^image\/(?:webp|png|jpeg|gif)$/i;

async function requireSupabaseUser(request,env){
  const auth=request.headers.get("authorization")||"";
  if(!auth.startsWith("Bearer ")||auth.length<16){
    return{ok:false,response:new Response("Unauthorized",{status:401,headers:{"cache-control":"no-store"}})};
  }
  try{
    const cfg=await P(request,env);
    if(!cfg?.url||!cfg?.key){
      return{ok:false,response:new Response("Auth config unavailable",{status:503,headers:{"cache-control":"no-store"}})};
    }
    const res=await fetch(new URL("/auth/v1/user",cfg.url),{
      headers:{apikey:cfg.key,authorization:auth},
      signal:AbortSignal.timeout(5000),
    });
    if(res.status===401||res.status===403){
      return{ok:false,response:new Response("Unauthorized",{status:401,headers:{"cache-control":"no-store"}})};
    }
    if(!res.ok){
      return{ok:false,response:new Response("Auth check failed",{status:503,headers:{"cache-control":"no-store"}})};
    }
    const user=await res.json();
    if(!user?.id){
      return{ok:false,response:new Response("Unauthorized",{status:401,headers:{"cache-control":"no-store"}})};
    }
    return{ok:true,user};
  }catch{
    return{ok:false,response:new Response("Auth check failed",{status:503,headers:{"cache-control":"no-store"}})};
  }
}

function validateUploadPayload(buf,contentType,isSticker){
  const bm=contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if(!bm)return"Invalid multipart boundary";
  const boundary="--"+(bm[1]||bm[2]);
  const headText=new TextDecoder("latin1").decode(buf.slice(0,Math.min(buf.byteLength,8192)));
  const bIdx=headText.indexOf(boundary);
  if(bIdx<0)return"Invalid multipart body";
  const hdrEnd=headText.indexOf("\r\n\r\n",bIdx);
  if(hdrEnd<0)return"Invalid multipart headers";
  const partHeaders=headText.slice(bIdx,hdrEnd);
  const fnMatch=partHeaders.match(/filename="([^"]*)"/i);
  const filename=(fnMatch?fnMatch[1]:"").trim();
  const ctMatch=partHeaders.match(/content-type:\s*([^\r\n;]+)/i);
  const partMime=(ctMatch?ctMatch[1]:"").trim().toLowerCase();
  if(BLOCKED_UPLOAD_EXT.test(filename)||BLOCKED_UPLOAD_MIME.test(partMime)){
    return"Tipe file tidak diizinkan";
  }
  if(isSticker){
    if(partMime&&!STICKER_ALLOWED_MIME.test(partMime))return"Stiker harus berupa gambar WebP/PNG/JPEG/GIF";
    if(filename&&!/\.(?:webp|png|jpe?g|gif)$/i.test(filename))return"Ekstensi stiker tidak valid";
    return null;
  }
  if(partMime&&!ALLOWED_UPLOAD_MIME.test(partMime))return"Tipe file tidak didukung";
  if((!partMime||partMime==="application/octet-stream")&&filename&&!ALLOWED_UPLOAD_EXT.test(filename)){
    return"Ekstensi file tidak didukung";
  }
  return null;
}

async function _(a,t,n){
  if(a.method!=="POST")return new Response("Method not allowed",{status:405});
  const auth=await requireSupabaseUser(a,n);
  if(!auth.ok)return auth.response;
  if(!n?.UPLOAD_LIMIT)return new Response("Upload rate limit unavailable",{status:503,headers:{"cache-control":"no-store"}});
  const quota=await n.UPLOAD_LIMIT.limit({key:auth.user.id});
  if(!quota.success){
    return new Response("Terlalu sering upload, coba lagi sebentar.",{status:429,headers:{"cache-control":"no-store"}});
  }
  const ct=a.headers.get("content-type")||"";
  if(!ct.includes("multipart/form-data"))return new Response("Invalid content type",{status:400});
  const isSt=t&&t.searchParams.get("kind")==="sticker";
  const lim=isSt?SK:U;
  if(Number(a.headers.get("content-length")||0)>lim)return new Response("File too large",{status:413});
  try{
    const buf=await a.arrayBuffer();
    if(!buf.byteLength)return new Response("Empty file",{status:400});
    if(buf.byteLength>lim)return new Response("File too large",{status:413});
    const invalidReason=validateUploadPayload(buf,ct,isSt);
    if(invalidReason)return new Response(invalidReason,{status:415});
    const r=await fetch(S,{method:"POST",headers:{"content-type":ct,accept:"application/json"},body:buf}),o=await r.text();
    let e;
    try{e=JSON.parse(o)}catch{}
    return r.ok&&e?.success&&typeof e.url=="string"&&e.url.startsWith("https://")
      ?new Response(e.url,{status:200,headers:{"content-type":"text/plain; charset=utf-8"}})
      :new Response(e?.message||"Upload gagal di CDN",{status:r.ok?502:r.status,headers:{"content-type":"text/plain; charset=utf-8"}});
  }catch{
    return new Response("Upload proxy error",{status:502});
  }
}

async function k(a,n){
  const t=n.replace(/^\/media/,""),r=t.split("/")[1],o=b[r]?b[r]+t.slice(r.length+1):A+t;
  try{
    const range = a.headers.get("range");
    const options = { method: a.method === "HEAD" ? "HEAD" : "GET" };
    if (range) options.headers = { range };
    else options.cf = { cacheEverything: true, cacheTtl: 31536e3 };
    const e = await fetch(o, options);
    const p = new Headers;
    for(const l of["content-type","content-length","content-range","accept-ranges"]){
      const u=e.headers.get(l);
      u&&p.set(l,u);
    }
    return p.set("cache-control",e.ok?"public, max-age=31536000, immutable":"no-store"),new Response(e.body,{status:e.status,headers:p});
  }catch{
    return new Response("Media proxy error",{status:502});
  }
}

const E=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const v={
  "content-type":"text/html; charset=utf-8",
  "cache-control":"no-store",
  "x-robots-tag":"noindex, nofollow",
  "referrer-policy":"no-referrer",
  "content-security-policy":"default-src 'none'; style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; script-src 'unsafe-inline'; font-src https://cdnjs.cloudflare.com; img-src https: data:; form-action 'self'; frame-ancestors 'none'"
};

function d(a){
  return String(a??"").replace(/[&<>"']/g,n=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[n]);
}

async function P(a,n){
  if(n.SUPABASE_URL&&n.SUPABASE_ANON_KEY)return{url:n.SUPABASE_URL,key:n.SUPABASE_ANON_KEY};
  const t=await n.ASSETS.fetch(new Request(new URL("/env-config.js",a.url)));
  const r=(await t.text()).match(/__ENV__\s*=\s*(\{[\s\S]*?\})\s*;/);
  const o=r?JSON.parse(r[1]):{};
  return{url:o.SUPABASE_URL,key:o.SUPABASE_ANON_KEY};
}

function extractKeyframes(css) {
  if (!css || typeof css !== "string") return { inlineCss: "", keyframes: "" };
  const kfRegex = /@keyframes\s+[^{]+{(?:[^{}]*|\{[^{}]*\})*}/gi;
  const matches = css.match(kfRegex) || [];
  const inlineCss = css.replace(kfRegex, "").trim();
  return { inlineCss, keyframes: matches.join("\n") };
}

function parseStyleConfig(raw) {
  if (!raw) return { badgeStyle: "", cardStyle: "", avatarStyle: "", nameStyle: "", icon: "fa-shield-halved", keyframes: "" };
  try {
    const j = JSON.parse(raw);
    const cExt = extractKeyframes(j.cardStyle);
    const aExt = extractKeyframes(j.avatarStyle);
    const nExt = extractKeyframes(j.nameStyle);
    const bExt = extractKeyframes(j.badgeStyle);

    return {
      badgeStyle: bExt.inlineCss,
      cardStyle: cExt.inlineCss,
      avatarStyle: aExt.inlineCss,
      nameStyle: nExt.inlineCss,
      icon: j.icon || "fa-shield-halved",
      badgeVariant: j.badgeVariant,
      keyframes: [cExt.keyframes, aExt.keyframes, nExt.keyframes, bExt.keyframes].filter(Boolean).join("\n")
    };
  } catch {
    const ext = extractKeyframes(raw);
    return { badgeStyle: ext.inlineCss, cardStyle: "", avatarStyle: "", nameStyle: "", icon: "fa-shield-halved", keyframes: ext.keyframes };
  }
}

function h(list) {
  const strictAiPrompt = `Instruksi Mutlak: Anda adalah Game UI & CSS Designer profesional.
Tugas: Buatkan styling bentukan kartu profil (card shape), bingkai avatar kustom, dan lencana VIP khusus untuk chat room.

ATURAN OUTPUT (WAJIB PATUH):
1. DILARANG memberi basa-basi ("Tentu", "Berikut adalah JSON", dsb).
2. DILARANG memberi penjelasan atau markdown codeblock di luar JSON.
3. Output HANYA boleh string JSON murni valid yang diawali '{' dan diakhiri '}'.

Struktur JSON:
{
  "title": "NAMA_TITLE",
  "icon": "fa-bolt",
  "cardStyle": "clip-path: polygon(...); background: ...; border: ...; box-shadow: ...;",
  "avatarStyle": "clip-path: polygon(...) atau border-radius: ...; border: ...; filter: ...;",
  "nameStyle": "color: ...; text-shadow: ...; font-weight: 800;",
  "badgeStyle": "background: ...; color: ...; border-radius: ...; box-shadow: ...;"
}

Panduan Bentukan Fisik:
- cardStyle: Jangan cuma warna! Buat bentukan unik dengan 'clip-path' (misal: chamfered polygon sudut potong mecha 'polygon(0 0, calc(100% - 20px) 0, 100% 20px, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%)', rounded arch, asymmetrical borders, gradient outline, atau glassmorphism).
- avatarStyle: Berikan bentukan avatar unik (misal: hexagon 'clip-path: polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)', diamond squircle, glowing outline filter, atau ring halo).
- nameStyle: Warna teks nama mencolok, bisa gradient text (-webkit-background-clip: text), text-shadow neon aura.
- badgeStyle: Pill title badge dengan gradient kontras dan glow.
- icon: Pilih 1 nama icon FontAwesome 6 (fa-crown, fa-bolt, fa-fire, fa-gem, fa-star, fa-skull, fa-shield-halved, fa-wand-magic-sparkles, fa-dragon, fa-ghost, fa-biohazard, fa-crosshairs, fa-meteor).

Tema yang diinginkan: [GANTI_DENGAN_TEMA_ANDA, contoh: Cyberpunk Neon Mecha / Royal Golden Emperor / Void Dark Matter / Blood Moon Vampire / Glitch Cyber Hacker / Cosmic Astral Prism]`;

  const historyEmblem = '<span class="history-badge-emblem" aria-hidden="true"></span>';
  let pageKeyframes = "";
  const items = (list || []).map((e) => {
    const s = parseStyleConfig(e.style);
    if (s.keyframes) pageKeyframes += s.keyframes + "\n";
    const badgeAttr = s.badgeStyle ? `style="${d(s.badgeStyle)}"` : "";
    const cardAttr = s.cardStyle ? `style="${d(s.cardStyle)}"` : "";
    const avatarAttr = s.avatarStyle ? `style="${d(s.avatarStyle)}"` : "";
    const nameAttr = s.nameStyle ? `style="${d(s.nameStyle)}"` : "";
    const iconClass = d(s.icon || "fa-shield-halved");

    return `<li class="vip-item" ${cardAttr}>
      <div class="vip-avatar-mini" ${avatarAttr}><i class="fas fa-user"></i></div>
      <div class="vip-info">
        <div class="vip-name-row">
          <strong class="vip-name" ${nameAttr}>${d(e.name || "(Tanpa profil)")}</strong>
          ${s.badgeVariant === "history"
            ? `<span class="vip-badge vip-badge--history">${historyEmblem}<span class="badge-text">${d(e.title || "ADMIN")}</span>${historyEmblem}</span>`
            : `<span class="vip-badge" ${badgeAttr}><i class="fas ${iconClass}"></i> ${d(e.title || "ADMIN")}</span>`}
        </div>
        <div class="vip-sub">
          <code class="vip-id">${d(e.id)}</code>
          <button type="button" class="btn-copy-id" title="Salin ID" onclick="copyText('${d(e.id)}')"><i class="fas fa-copy"></i></button>
        </div>
      </div>
      <div class="vip-actions">
        <button type="button" class="btn-edit" onclick="editVip('${d(e.id)}')"><i class="fas fa-pen"></i> Edit</button>
        <form method="post" action="/api/vip" onsubmit="return confirm('Hapus VIP user ini?')">
          <input type="hidden" name="remove" value="${d(e.id)}">
          <button class="btn-del" type="submit" title="Hapus"><i class="fas fa-trash"></i></button>
        </form>
      </div>
    </li>`;
  }).join("");

  const safeJsonStore = JSON.stringify(list || []).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex">
  <title>VIP & Custom Card Architect — Eberardos</title>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
  <style>
    :root {
      --bg: #151312;
      --surface: #1e1b19;
      --surface-2: #27221f;
      --border: #38302c;
      --accent: #db7354;
      --accent-hover: #ea8163;
      --accent-dim: rgba(219, 115, 84, 0.16);
      --text: #f0ebe5;
      --text-muted: #ada59d;
      --gold: #f3c887;
      --radius: 16px;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px;
      background: var(--bg);
      color: var(--text);
      font: 14px/1.5 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    main { max-width: 900px; margin: 0 auto; }
    
    header.hero {
      margin-bottom: 24px;
      padding-bottom: 18px;
      border-bottom: 1px solid var(--border);
    }
    h1 {
      font-size: 1.55rem;
      margin: 0 0 6px;
      display: flex;
      align-items: center;
      gap: 12px;
      color: #fff;
      font-weight: 800;
    }
    h1 i { color: var(--accent); }
    header p { margin: 0; color: var(--text-muted); font-size: 0.95rem; }
    
    /* AI Prompt Architect Section */
    .ai-guide-box {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 20px 22px;
      margin-bottom: 24px;
      box-shadow: 0 8px 30px rgba(0,0,0,0.3);
      position: relative;
    }
    .ai-guide-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 14px;
      flex-wrap: wrap;
      gap: 10px;
    }
    .ai-guide-title {
      font-size: 1.1rem;
      font-weight: 800;
      color: var(--gold);
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .btn-copy-ai {
      background: var(--accent);
      color: #240e06;
      border: 0;
      border-radius: 10px;
      padding: 9px 16px;
      font-size: 0.85rem;
      font-weight: 800;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      transition: all 0.15s ease;
      box-shadow: 0 4px 14px rgba(219, 115, 84, 0.3);
    }
    .btn-copy-ai:hover {
      background: var(--accent-hover);
      transform: translateY(-1px);
    }
    .ai-steps {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .step-card {
      background: #151211;
      border: 1px solid #2f2723;
      border-radius: 12px;
      padding: 12px 14px;
      display: flex;
      gap: 10px;
      font-size: 0.83rem;
      color: #ddd4cb;
    }
    .step-badge {
      background: var(--accent-dim);
      color: var(--accent);
      border: 1px solid var(--accent);
      width: 22px;
      height: 22px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 0.75rem;
      font-weight: 800;
      flex-shrink: 0;
    }
    .prompt-preview-wrap {
      background: #110e0d;
      border: 1px solid #2d2420;
      border-radius: 10px;
      padding: 12px 14px;
      max-height: 140px;
      overflow-y: auto;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.78rem;
      color: #c9bfb6;
      white-space: pre-wrap;
    }

    /* Quick Presets Grid */
    .presets-section {
      margin-bottom: 24px;
    }
    .presets-title {
      font-size: 0.85rem;
      font-weight: 800;
      color: var(--text-muted);
      margin-bottom: 10px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .presets-list {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .preset-card-btn {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 8px 14px;
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--text);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.15s ease;
    }
    .preset-card-btn:hover {
      border-color: var(--accent);
      background: var(--surface-2);
      transform: translateY(-2px);
    }

    /* Workspace 2 Kolom */
    .workspace {
      display: grid;
      grid-template-columns: 1.15fr 0.85fr;
      gap: 20px;
      margin-bottom: 30px;
    }
    @media (max-width: 800px) {
      .workspace { grid-template-columns: 1fr; }
    }

    .panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 20px;
    }
    .panel h2 {
      font-size: 1.15rem;
      margin: 0 0 16px;
      display: flex;
      align-items: center;
      gap: 8px;
      color: #fff;
    }

    .form-group { margin-bottom: 14px; }
    .form-group label {
      display: block;
      font-size: 0.82rem;
      font-weight: 700;
      color: var(--text-muted);
      margin-bottom: 6px;
    }
    input, textarea {
      width: 100%;
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: #141110;
      color: inherit;
      font: inherit;
      transition: border-color 0.15s;
    }
    input:focus, textarea:focus {
      outline: 0;
      border-color: var(--accent);
    }
    textarea {
      resize: vertical;
      min-height: 140px;
      font-family: ui-monospace, SFMono-Regular, monospace;
      font-size: 0.8rem;
      line-height: 1.45;
    }
    .btn-submit {
      width: 100%;
      padding: 12px;
      border: 0;
      border-radius: 10px;
      background: var(--accent);
      color: #240e06;
      font-size: 0.95rem;
      font-weight: 800;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      transition: all 0.15s;
    }
    .btn-submit:hover { background: var(--accent-hover); }

    /* Live Card Shape Preview Box */
    .preview-box {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 250px;
      background: #141110;
      border: 1px dashed #38302c;
      border-radius: 14px;
      padding: 24px 16px;
      position: relative;
      overflow: hidden;
      transition: all 0.25s ease;
    }
    .preview-avatar {
      width: 80px;
      height: 80px;
      border-radius: 50%;
      background: #2b221d;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 2rem;
      font-weight: 800;
      color: var(--accent);
      margin-bottom: 12px;
      border: 2px solid var(--accent);
      transition: all 0.25s ease;
      position: relative;
    }
    .preview-name {
      font-size: 1.2rem;
      font-weight: 800;
      margin: 0 0 6px;
      color: #fff;
      transition: all 0.25s ease;
    }
    .vip-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 10px;
      border-radius: 999px;
      background: linear-gradient(135deg, #f3c887, #e98f72);
      color: #2b1a05;
      font-size: 0.72rem;
      font-weight: 800;
      letter-spacing: 0.05em;
      box-shadow: 0 1px 6px rgba(0,0,0,0.3);
      transition: all 0.25s ease;
    }

    #previewBadge:not(.vip-badge--history) .history-badge-emblem,
    #previewBadge.vip-badge--history #previewIcon {
      display: none;
    }

    /* VIP List - Compact, Professional, Responsive */
    ul.vip-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
      gap: 10px;
    }
    .vip-item {
      display: flex;
      gap: 10px;
      align-items: center;
      justify-content: space-between;
      padding: 10px 12px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      transition: all 0.2s ease;
      position: relative;
      overflow: hidden;
      min-width: 0;
    }
    .vip-item:hover {
      border-color: rgba(219, 115, 84, 0.45);
      background: var(--surface-2);
    }
    .vip-avatar-mini {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      background: #251e1b;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 0.85rem;
      color: var(--accent);
      flex-shrink: 0;
      border: 1px solid var(--border);
      transition: all 0.2s;
    }
    .vip-info {
      min-width: 0;
      flex: 1;
      display: grid;
      gap: 2px;
      line-height: 1.25;
    }
    .vip-name-row {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .vip-name {
      font-size: 0.88rem;
      font-weight: 700;
      color: #fff;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 140px;
    }
    .vip-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 999px;
      background: linear-gradient(135deg, #f3c887, #e98f72);
      color: #2b1a05;
      font-size: 0.65rem;
      font-weight: 800;
      letter-spacing: 0.04em;
      box-shadow: 0 1px 4px rgba(0,0,0,0.25);
      flex-shrink: 0;
    }
    .vip-sub {
      display: flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
    }
    code.vip-id {
      font-size: 0.7rem;
      color: var(--text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 160px;
    }
    .btn-copy-id {
      background: transparent;
      border: 0;
      color: var(--text-muted);
      cursor: pointer;
      padding: 2px 4px;
      font-size: 0.7rem;
      display: inline-flex;
      align-items: center;
    }
    .btn-copy-id:hover { color: var(--accent); }
    .vip-actions {
      display: flex;
      gap: 6px;
      align-items: center;
      flex-shrink: 0;
    }
    .btn-edit {
      background: #25201d;
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 0.74rem;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: all 0.15s;
    }
    .btn-edit:hover { border-color: var(--accent); color: var(--accent); }
    .btn-del {
      background: #2b1215;
      color: #ff9a9a;
      border: 1px solid #451b20;
      border-radius: 8px;
      padding: 6px 9px;
      font-size: 0.74rem;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      transition: all 0.15s;
    }
    .btn-del:hover { background: #451b20; }
  </style>
  <link rel="stylesheet" href="/history-badge.css?v=1">
  ${pageKeyframes ? `<style id="serverVipKeyframes">${pageKeyframes}</style>` : ""}
</head>
<body>
  <main>
    <header class="hero">
      <h1><i class="fas fa-gem"></i> VIP & Custom Card Architect</h1>
      <p>Kreasikan bentuk kartu profil, avatar kustom, title spesial, dan efek visual eksklusif member VIP.</p>
    </header>


    <!-- Step-by-Step AI Prompt Generator -->
    <section class="ai-guide-box">
      <div class="ai-guide-head">
        <div class="ai-guide-title"><i class="fas fa-wand-magic-sparkles"></i> Generator Prompt AI Struktur Baku</div>
        <button type="button" class="btn-copy-ai" id="btnCopyPrompt" onclick="copyPrompt()">
          <i class="fas fa-copy"></i> Salin Prompt AI (Siap Kirim)
        </button>
      </div>

      <div class="ai-steps">
        <div class="step-card">
          <span class="step-badge">1</span>
          <div><strong>Salin Prompt</strong><br>Klik tombol di atas untuk copy format prompt baku.</div>
        </div>
        <div class="step-card">
          <span class="step-badge">2</span>
          <div><strong>Kirim ke AI Chatbot</strong><br>Paste ke ChatGPT/Claude/Gemini & tentukan temamu.</div>
        </div>
        <div class="step-card">
          <span class="step-badge">3</span>
          <div><strong>Dapatkan Pure JSON</strong><br>AI akan langsung output JSON teratur tanpa chit-chat.</div>
        </div>
        <div class="step-card">
          <span class="step-badge">4</span>
          <div><strong>Paste & Simpan</strong><br>Paste ke form, amati live shape card, lalu simpan!</div>
        </div>
      </div>

      <div class="prompt-preview-wrap" id="promptText">${d(strictAiPrompt)}</div>
    </section>

    <!-- Quick Presets -->
    <section class="presets-section">
      <div class="presets-title"><i class="fas fa-bolt"></i> Preset Bentuk Kartu Fisik & Tema Eksotis</div>
      <div class="presets-list">
        <button type="button" class="preset-card-btn" onclick="applyPreset('mecha')">⚡ Cyber Mecha (Chamfer Card + Hexagon Avatar)</button>
        <button type="button" class="preset-card-btn" onclick="applyPreset('sovereign')">👑 Royal Sovereign (Arch Crest + Gold Halo)</button>
        <button type="button" class="preset-card-btn" onclick="applyPreset('crimson')">🩸 Blood Void (Slice Edge + Crimson Aura)</button>
        <button type="button" class="preset-card-btn" onclick="applyPreset('hologram')">🔮 Void Hologram (Glass Prism + Violet Pulse)</button>
        <button type="button" class="preset-card-btn" onclick="applyPreset('terminal')">💎 Matrix Terminal (HUD Cutout + Monospace)</button>
        <button type="button" class="preset-card-btn" onclick="applyPreset('stealth')">💀 Obsidian Armor (Asymmetric Carbon Shield)</button>
      </div>
    </section>

    <!-- Workspace: Form + Live Preview -->
    <div class="workspace">
      <section class="panel">
        <h2><i class="fas fa-sliders"></i> Atur Member VIP</h2>
        <form id="vipForm" method="post" action="/api/vip">
          <div class="form-group">
            <button type="button" class="preset-card-btn" onclick="applyPreset('king')">Pakai template KING</button>
          </div>
          
          <div class="form-group">
            <label for="inputAdd">User ID (UUID)</label>
            <input id="inputAdd" name="add" placeholder="Tempel UUID user penerima" required pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}" autocomplete="off">
          </div>
          
          <div class="form-group">
            <label for="inputTitle">Custom Title</label>
            <input id="inputTitle" name="title" placeholder="RAJA IBLIS / CYBER LORD / ROYAL GOLD" maxlength="32" oninput="updateLivePreview()">
          </div>
          
          <div class="form-group">
            <label for="inputStyle">Struktur Styling Card (JSON AI atau CSS)</label>
            <textarea id="inputStyle" name="style" placeholder='{"title":"CYBER LORD","icon":"fa-bolt","cardStyle":"clip-path: polygon(...); background: ...;","avatarStyle":"clip-path: polygon(...); border: ...;","nameStyle":"color: ...;","badgeStyle":"background: ...;"}' oninput="updateLivePreview()"></textarea>
          </div>

          <button type="submit" class="btn-submit"><i class="fas fa-save"></i> Simpan VIP</button>
        </form>
      </section>

      <section class="panel">
        <h2><i class="fas fa-eye"></i> Live Shape & Card Preview</h2>
        <div class="preview-box" id="previewCardWrap">
          <div class="preview-avatar" id="previewAvatar">E</div>
          <div class="preview-name" id="previewName">Nama Member</div>
          <div class="preview-badge-row">
            <span class="vip-badge" id="previewBadge"><i class="fas fa-shield-halved" id="previewIcon" aria-hidden="true"></i>${historyEmblem}<span class="badge-text" id="previewTitleText">ADMIN</span>${historyEmblem}</span>
          </div>
        </div>
      </section>
    </div>

    <!-- Active VIP Member Cards -->
    <section class="panel" style="margin-top:20px;">
      <h2><i class="fas fa-users"></i> Daftar Member VIP Terdaftar (${(list || []).length})</h2>
      <ul class="vip-list">
        ${items || '<p style="color:var(--text-muted);padding:12px;background:#141110;border-radius:10px;">Belum ada member VIP terdaftar.</p>'}
      </ul>
    </section>
  </main>

  <script id="vipDataStore" type="application/json">${safeJsonStore}</script>

  <script>
    const PRESETS = {
      king: {title: "KING", badgeVariant: "history"},
      mecha: {
        title: "CYBER MECHA",
        icon: "fa-bolt",
        cardStyle: "background: linear-gradient(135deg, #09131f 0%, #03080e 100%); border: 1px solid #00f2fe; clip-path: polygon(0 0, calc(100% - 22px) 0, 100% 22px, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%); box-shadow: 0 0 25px rgba(0, 242, 254, 0.35), inset 0 0 15px rgba(0, 242, 254, 0.1);",
        avatarStyle: "clip-path: polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%); border: 2px solid #00f2fe; filter: drop-shadow(0 0 10px #00f2fe); border-radius: 0;",
        nameStyle: "background: linear-gradient(90deg, #00f2fe, #4facfe); -webkit-background-clip: text; -webkit-text-fill-color: transparent; font-weight: 800; letter-spacing: 0.05em;",
        badgeStyle: "background: #00f2fe; color: #02111a; font-weight: 900; letter-spacing: 0.08em; clip-path: polygon(0 0, calc(100% - 6px) 0, 100% 6px, 100% 100%, 6px 100%, 0 calc(100% - 6px)); box-shadow: 0 0 14px rgba(0, 242, 254, 0.6);"
      },
      sovereign: {
        title: "ROYAL SOVEREIGN",
        icon: "fa-crown",
        cardStyle: "background: radial-gradient(circle at 50% 0%, #2e2311 0%, #151008 100%); border: 2px solid #dfb15b; border-radius: 28px 28px 12px 12px; box-shadow: 0 12px 35px rgba(223, 177, 91, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.2);",
        avatarStyle: "border-radius: 50%; border: 3px solid #dfb15b; box-shadow: 0 0 20px rgba(223, 177, 91, 0.6); padding: 3px; background: #1a140a;",
        nameStyle: "color: #ffd700; text-shadow: 0 2px 10px rgba(255, 215, 0, 0.5); font-weight: 800; letter-spacing: 0.04em;",
        badgeStyle: "background: linear-gradient(135deg, #ffd700, #b8860b); color: #211500; font-weight: 800; border: 1px solid #fff; box-shadow: 0 2px 12px rgba(255, 215, 0, 0.5);"
      },
      crimson: {
        title: "BLOOD VOID",
        icon: "fa-fire",
        cardStyle: "background: linear-gradient(145deg, #22080a, #100204); border-left: 4px solid #ff1a35; border-right: 1px solid #520e14; border-top: 1px solid #520e14; border-bottom: 1px solid #520e14; border-radius: 8px 24px 8px 24px; box-shadow: 0 8px 30px rgba(255, 26, 53, 0.3);",
        avatarStyle: "border-radius: 18px; border: 2px solid #ff1a35; box-shadow: 0 0 18px rgba(255, 26, 53, 0.5);",
        nameStyle: "color: #ff4d63; text-shadow: 0 0 12px rgba(255, 26, 53, 0.6); font-weight: 800;",
        badgeStyle: "background: linear-gradient(135deg, #ff1a35, #80000e); color: #fff; font-weight: 800; box-shadow: 0 0 12px rgba(255, 26, 53, 0.6);"
      },
      hologram: {
        title: "VOID HOLOGRAM",
        icon: "fa-wand-magic-sparkles",
        cardStyle: "background: rgba(28, 18, 43, 0.8); backdrop-filter: blur(16px); border: 1px solid rgba(186, 104, 255, 0.4); border-radius: 24px; box-shadow: 0 8px 32px rgba(138, 43, 226, 0.35), inset 0 0 20px rgba(186, 104, 255, 0.15);",
        avatarStyle: "border-radius: 50%; border: 2px dashed #ba68ff; box-shadow: 0 0 20px rgba(186, 104, 255, 0.5);",
        nameStyle: "background: linear-gradient(90deg, #e0aaff, #ba68ff); -webkit-background-clip: text; -webkit-text-fill-color: transparent; font-weight: 800;",
        badgeStyle: "background: linear-gradient(135deg, #ba68ff, #7928ca); color: #fff; font-weight: 800; box-shadow: 0 0 15px rgba(186, 104, 255, 0.5);"
      },
      terminal: {
        title: "MATRIX HUD",
        icon: "fa-crosshairs",
        cardStyle: "background: #021208; border: 1px solid #00ff66; clip-path: polygon(15px 0, 100% 0, 100% calc(100% - 15px), calc(100% - 15px) 100%, 0 100%, 0 15px); box-shadow: 0 0 20px rgba(0, 255, 102, 0.25), inset 0 0 12px rgba(0, 255, 102, 0.1);",
        avatarStyle: "clip-path: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px); border: 2px solid #00ff66; filter: drop-shadow(0 0 8px #00ff66); border-radius: 0;",
        nameStyle: "color: #00ff66; font-family: monospace; text-shadow: 0 0 8px #00ff66; font-weight: 700; letter-spacing: 0.1em;",
        badgeStyle: "background: #00ff66; color: #011408; font-family: monospace; font-weight: 900; letter-spacing: 0.1em; box-shadow: 0 0 10px #00ff66;"
      },
      stealth: {
        title: "OBSIDIAN ARMOR",
        icon: "fa-skull",
        cardStyle: "background: linear-gradient(160deg, #18181b 0%, #09090b 100%); border: 1px solid #3f3f46; border-radius: 4px 28px 4px 28px; box-shadow: 0 10px 30px rgba(0,0,0,0.8), inset 0 2px 4px rgba(255,255,255,0.05);",
        avatarStyle: "border-radius: 4px 18px 4px 18px; border: 2px solid #71717a; box-shadow: 0 0 15px rgba(255,255,255,0.15);",
        nameStyle: "color: #fafafa; font-weight: 800; letter-spacing: 0.06em;",
        badgeStyle: "background: #27272a; color: #f4f4f5; border: 1px solid #52525b; font-weight: 800; box-shadow: 0 0 8px rgba(0,0,0,0.5);"
      }
    };

    let vipDataMap = new Map();
    try {
      const rawStore = document.getElementById("vipDataStore")?.textContent || "[]";
      (JSON.parse(rawStore) || []).forEach(x => { if (x && x.id) vipDataMap.set(x.id, x); });
    } catch(e) {}

    function extractKeyframesJs(css) {
      if (!css || typeof css !== "string") return { inlineCss: "", keyframes: "" };
      const kfRegex = /@keyframes\\s+[^{]+{(?:[^{}]*|\\{[^{}]*\\})*}/gi;
      const matches = css.match(kfRegex) || [];
      const inlineCss = css.replace(kfRegex, "").trim();
      return { inlineCss, keyframes: matches.join("\\n") };
    }

    function updateLivePreview() {
      const titleInput = document.getElementById("inputTitle");
      const styleInput = document.getElementById("inputStyle");
      const titleText = (titleInput.value || "ADMIN").trim().toUpperCase();
      const styleVal = styleInput.value.trim();

      const card = document.getElementById("previewCardWrap");
      const badge = document.getElementById("previewBadge");
      const icon = document.getElementById("previewIcon");
      const name = document.getElementById("previewName");
      const titleEl = document.getElementById("previewTitleText");
      const avatar = document.getElementById("previewAvatar");
      
      let styleTag = document.getElementById("previewDynamicKeyframes");
      if (!styleTag) {
        styleTag = document.createElement("style");
        styleTag.id = "previewDynamicKeyframes";
        document.head.appendChild(styleTag);
      }

      titleEl.textContent = titleText;

      card.removeAttribute("style");
      badge.removeAttribute("style");
      badge.classList.remove("vip-badge--history");
      name.removeAttribute("style");
      avatar.removeAttribute("style");
      icon.className = "fas fa-shield-halved";
      styleTag.textContent = "";

      if (!styleVal) return;

      try {
        const j = JSON.parse(styleVal);
        badge.classList.toggle("vip-badge--history", j.badgeVariant === "history");
        let allKeyframes = "";

        if (j.cardStyle) {
          const ext = extractKeyframesJs(j.cardStyle);
          if (ext.inlineCss) card.setAttribute("style", ext.inlineCss);
          if (ext.keyframes) allKeyframes += ext.keyframes + "\\n";
        }
        if (j.avatarStyle) {
          const ext = extractKeyframesJs(j.avatarStyle);
          if (ext.inlineCss) avatar.setAttribute("style", ext.inlineCss);
          if (ext.keyframes) allKeyframes += ext.keyframes + "\\n";
        }
        if (j.nameStyle) {
          const ext = extractKeyframesJs(j.nameStyle);
          if (ext.inlineCss) name.setAttribute("style", ext.inlineCss);
          if (ext.keyframes) allKeyframes += ext.keyframes + "\\n";
        }
        if (j.badgeStyle) {
          const ext = extractKeyframesJs(j.badgeStyle);
          if (ext.inlineCss) badge.setAttribute("style", ext.inlineCss);
          if (ext.keyframes) allKeyframes += ext.keyframes + "\\n";
        }
        if (j.icon) {
          const rawIcon = j.icon.replace(/^fa[srb]?\\s+/, "");
          icon.className = "fas " + rawIcon;
        }
        styleTag.textContent = allKeyframes;
      } catch {
        const ext = extractKeyframesJs(styleVal);
        badge.setAttribute("style", ext.inlineCss);
        styleTag.textContent = ext.keyframes;
      }
    }

    function applyPreset(key) {
      const p = PRESETS[key];
      if (!p) return;
      document.getElementById("inputTitle").value = p.title;
      document.getElementById("inputStyle").value = JSON.stringify(p, null, 2);
      updateLivePreview();
      if (key === "king" && !document.getElementById("inputAdd").value.trim()) {
        document.getElementById("inputAdd").focus();
      }
    }

    function editVip(id) {
      const item = vipDataMap.get(id);
      if (!item) return;
      document.getElementById("inputAdd").value = item.id || "";
      document.getElementById("inputTitle").value = item.title || "ADMIN";
      document.getElementById("inputStyle").value = item.style || "";
      updateLivePreview();
      document.getElementById("inputTitle").focus();
      const formEl = document.getElementById("vipForm");
      if (formEl) window.scrollTo({ top: formEl.offsetTop - 30, behavior: "smooth" });
    }

    function copyText(str) {
      navigator.clipboard.writeText(str).then(() => {
        alert("ID tersalin: " + str);
      });
    }

    function copyPrompt() {
      const txt = document.getElementById("promptText").textContent;
      navigator.clipboard.writeText(txt).then(() => {
        const btn = document.getElementById("btnCopyPrompt");
        const prev = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-check"></i> Tersalin! Kirim ke AI';
        setTimeout(() => { btn.innerHTML = prev; }, 2500);
      });
    }

    updateLivePreview();
  </script>
</body>
</html>`;
}

const VIP_SESSION_COOKIE = "__Secure-ebd-vip";
const VIP_SESSION_SCOPE = "Path=/api/vip; Secure; HttpOnly; SameSite=Strict";
const JWT_FORMAT = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+){2}$/;

async function readVipForm(request) {
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) {
    return null;
  }
  const reader = request.body?.getReader();
  if (!reader) return null;
  let size = 0;
  let body = "";
  const decoder = new TextDecoder();
  while (true) {
    const { done, value } = await reader.read();
    if (done) return new URLSearchParams(body + decoder.decode());
    size += value.byteLength;
    if (size > 200000) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }
}

async function manageVip(request, env, url) {
  const info = (message, status) => new Response(message, { status, headers: {
    "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
  } });
  const entering = url.pathname === "/api/vip/session";
  const leaving = url.pathname === "/api/vip/logout";
  if (request.method !== "POST" && (request.method !== "GET" || entering || leaving)) {
    return info("Method not allowed", 405);
  }
  if (request.method === "POST" && request.headers.get("Origin") !== url.origin) {
    return info("Forbidden", 403);
  }
  if (leaving) {
    return new Response(null, { status: 204, headers: {
      "Set-Cookie": `${VIP_SESSION_COOKIE}=; ${VIP_SESSION_SCOPE}; Max-Age=0`,
      "Cache-Control": "no-store",
    } });
  }
  const sessionReady = url.search === "?session=ready";
  const reopenPanel = () => new Response(null, { status: 303, headers: {
    Location: "/?kelola-vip=1", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store",
  } });
  const sessionError = (message, status) => new Response(
    `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kelola VIP</title><main><h1>Kelola VIP</h1><p>${d(message)}</p><a href="/?kelola-vip=1">Buka ulang Kelola VIP</a></main></html>`,
    { status, headers: v }
  );
  if (request.method === "GET" && url.search && !sessionReady) {
    return new Response(null, { status: 303, headers: {
      Location: "/api/vip", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store",
    } });
  }

  const bearer = entering
    ? request.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1]
    : request.headers.get("Cookie")?.split(";").map(part => part.trim())
      .find(part => part.startsWith(VIP_SESSION_COOKIE + "="))?.slice(VIP_SESSION_COOKIE.length + 1);
  if (!bearer || bearer.length > 3600 || !JWT_FORMAT.test(bearer)) {
    if (entering) return info("Masuk pakai akun owner Ebdroom.", 401);
    if (request.method === "GET" && !sessionReady) return reopenPanel();
    return sessionError("Sesi VIP belum aktif atau sudah habis.", 401);
  }

  const changesVip = request.method === "POST" && !entering;
  const form = changesVip ? await readVipForm(request).catch(() => null) : null;
  if (changesVip && !form) return info("Form VIP tidak valid.", 400);
  const add = form?.get("add")?.trim();
  const remove = form?.get("remove")?.trim();
  const action = add ? "add" : remove ? "remove" : "list";
  const id = add || remove || null;
  if ((add && remove) || (id && !E.test(id))) return info("User ID tidak valid.", 400);

  try {
    const config = await P(request, env);
    if (!config.url || !config.key) return info("Konfigurasi Supabase belum tersedia.", 503);
    const response = await fetch(new URL("/rest/v1/rpc/vip_manage_owner", config.url), {
      method: "POST",
      headers: { apikey: config.key, Authorization: "Bearer " + bearer, "Content-Type": "application/json" },
      body: JSON.stringify({
        p_action: action, p_user: id, p_title: form?.get("title")?.trim() || "ADMIN",
        p_style: form?.get("style")?.trim() || null,
      }),
    });
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 401 || response.status === 403 || result?.code === "42501") {
        if (entering) return info("Sesi owner diperlukan.", 403);
        return sessionError("Sesi owner sudah habis atau akun ini tidak punya izin.", 403);
      }
      if (result?.code === "PGRST202" || result?.code === "42883") {
        return info("Terapkan migrasi VIP di Supabase dulu.", 503);
      }
      return info("Aksi VIP gagal.", response.status === 400 ? 400 : 502);
    }
    if (entering) {
      return new Response(null, { status: 204, headers: {
        "Set-Cookie": `${VIP_SESSION_COOKIE}=${bearer}; ${VIP_SESSION_SCOPE}; Max-Age=300`,
        "Cache-Control": "no-store",
      } });
    }
    if (changesVip) {
      return new Response(null, { status: 303, headers: { Location: "/api/vip", "Cache-Control": "no-store" } });
    }
    return new Response(h(Array.isArray(result) ? result : []), { headers: v });
  } catch {
    return info("Panel VIP lagi tidak bisa diakses.", 502);
  }
}

function isPrivateHost(host){
  const h=(host||"").toLowerCase().replace(/^\[|\]$/g,"").replace(/\.$/,"");
  if(!h||h==="localhost"||h.endsWith(".localhost")||h.endsWith(".local")||h.endsWith(".internal"))return true;
  if(h==="::1"||h==="::"||h.startsWith("fe80:")||h.startsWith("fc")||h.startsWith("fd")||h.startsWith("::ffff:"))return true;
  const m=h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if(m){
    const o1=Number(m[1]),o2=Number(m[2]);
    if(o1===0||o1===10||o1===127||(o1===169&&o2===254)||(o1===172&&o2>=16&&o2<=31)||(o1===192&&o2===168)||(o1===100&&o2>=64&&o2<=127)||o1>=224)return true;
  }
  if(/^\d+$/.test(h)||/^0x[0-9a-f]+$/i.test(h))return true;
  return false;
}

function decodeEnt(s){
  return(s||"").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;|&#x27;/g,"'").trim();
}

function pickMeta(html,key){
  const esc=key.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const r1=new RegExp(`<meta[^>]+(?:property|name)=["']${esc}["'][^>]+content=["']([^"']*)["']`,"i");
  const r2=new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${esc}["']`,"i");
  const m=html.match(r1)||html.match(r2);
  return m?decodeEnt(m[1]):"";
}

function previewTargetAllowed(target) {
  return (target.protocol === "http:" || target.protocol === "https:")
    && !target.username && !target.password && !target.port
    && !isPrivateHost(target.hostname);
}

async function handlePreview(req,urlObj,env){
  if(req.method!=="GET")return new Response("Method not allowed",{status:405});
  const auth=await requireSupabaseUser(req,env);
  if(!auth.ok)return auth.response;
  if(!env?.PREVIEW_LIMIT)return new Response("Preview rate limit unavailable",{status:503,headers:{"cache-control":"no-store"}});
  const quota=await env.PREVIEW_LIMIT.limit({key:auth.user.id});
  if(!quota.success){
    return new Response("Too many preview requests",{status:429,headers:{"cache-control":"no-store"}});
  }
  const raw=(urlObj.searchParams.get("url")||"").trim();
  let target;
  try{target=new URL(raw)}catch{return new Response("Invalid URL",{status:400})}
  if(!previewTargetAllowed(target)){
    return new Response("Forbidden URL",{status:403});
  }
  const cache=typeof caches!=="undefined"&&caches.default?caches.default:null;
  const cacheKey=new Request(urlObj.toString()+"&_pv=3",{method:"GET"});
  if(cache){
    const hit=await cache.match(cacheKey);
    if(hit)return hit;
  }
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),5000);
  try{
    let resp;
    let finalUrl = target;
    for (let hop = 0; hop <= 4; hop++) {
      resp = await fetch(finalUrl.toString(), {
        signal: ctrl.signal,
        redirect: "manual",
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; WhatsApp/2.23.20.76; EbdroomPreview/1.0)",
          accept: "text/html,application/xhtml+xml",
        },
      });
      const location = resp.headers.get("location");
      if (![301, 302, 303, 307, 308].includes(resp.status) || !location) break;
      await resp.body?.cancel();
      if (hop === 4) return new Response("Too many redirects", { status: 502 });
      const next = new URL(location, finalUrl);
      if (!previewTargetAllowed(next)) return new Response("Forbidden URL", { status: 403 });
      finalUrl = next;
    }
    const ct=(resp.headers.get("content-type")||"").toLowerCase();
    if(!resp.ok||(!ct.includes("text/html")&&!ct.includes("application/xhtml"))){
      return Response.json({url:finalUrl.toString(),domain:finalUrl.hostname,title:finalUrl.hostname,description:"",image:""},{headers:{"cache-control":"public, max-age=1800"}});
    }
    const reader=resp.body?resp.body.getReader():null;
    let html="";
    if(reader){
      const dec=new TextDecoder();
      let total=0;
      const maxBytes=524288;
      while(total<maxBytes){
        const{done,value}=await reader.read();
        if(done)break;
        total+=value.byteLength;
        html+=dec.decode(value,{stream:true});
        if(html.includes("</head>")&&/og:(?:title|image)/i.test(html))break;
      }
      try{await reader.cancel()}catch{}
    }
    const tMatch=html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title=pickMeta(html,"og:title")||pickMeta(html,"twitter:title")||(tMatch?decodeEnt(tMatch[1]):"")||finalUrl.hostname;
    const description=pickMeta(html,"og:description")||pickMeta(html,"twitter:description")||pickMeta(html,"description")||"";
    let image=pickMeta(html,"og:image")||pickMeta(html,"twitter:image")||"";
    if(image){
      try{image=new URL(image,finalUrl).toString()}catch{image=""}
    }
    const out=Response.json({
      url:finalUrl.toString(),
      domain:finalUrl.hostname.replace(/^www\./,""),
      title:title.slice(0,160),
      description:description.slice(0,260),
      image
    },{headers:{"cache-control":"public, max-age=3600"}});
    if(cache)await cache.put(cacheKey,out.clone());
    return out;
  }catch{
    return Response.json({url:target.toString(),domain:target.hostname,title:target.hostname,description:"",image:""},{status:200,headers:{"cache-control":"public, max-age=300"}});
  }finally{
    clearTimeout(timer);
  }
}

function sanitizeBotFileName(title) {
  const clean = String(title || "audio")
    .replace(/[\\/:*?"<>|\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return `${clean || "audio"}.mp3`;
}

function formatShortViews(raw) {
  if (raw == null || raw === "") return "-";
  const digits = typeof raw === "number" ? Math.round(raw) : Number(String(raw).replace(/[^\d]/g, ""));
  if (!Number.isFinite(digits) || digits <= 0) return String(raw || "-");
  const fmt = (val, suffix) => `${String(Math.round(val * 10) / 10).replace(/\.0$/, "").replace(".", ",")} ${suffix}`;
  if (digits >= 1_000_000_000) return fmt(digits / 1_000_000_000, "M");
  if (digits >= 1_000_000) return fmt(digits / 1_000_000, "JT");
  return digits.toLocaleString("id-ID");
}

async function handleBotPlay(request, env) {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const auth = await requireSupabaseUser(request, env);
  if (!auth.ok) return auth.response;
  if (env?.UPLOAD_LIMIT) {
    const quota = await env.UPLOAD_LIMIT.limit({ key: `bot:${auth.user.id}` });
    if (!quota.success) {
      return Response.json({ ok: false, error: "Terlalu sering memakai .play, tunggu sebentar." }, { status: 429, headers: { "cache-control": "no-store" } });
    }
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Payload tidak valid" }, { status: 400, headers: { "cache-control": "no-store" } });
  }
  const query = String(body?.query || "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!query) {
    return Response.json({ ok: false, error: "Gunakan: .play atau /play <judul lagu>" }, { status: 400, headers: { "cache-control": "no-store" } });
  }
  const cfg = await P(request, env);
  if (!cfg?.url || !cfg?.key) {
    return Response.json({ ok: false, error: "Konfigurasi Supabase tidak tersedia" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
  const authHeader = request.headers.get("authorization") || "";
  try {
    const apiUrl = `https://apiii-xrina.my.id/download/play?q=${encodeURIComponent(query)}`;
    const apiRes = await fetch(apiUrl, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(45000),
    });
    const apiJson = await apiRes.json().catch(() => null);
    const track = apiJson?.status && apiJson?.data ? apiJson.data : null;
    const mediaUrl = track?.music || (Array.isArray(track?.media) ? track.media[0] : "");
    if (!apiRes.ok || !track || !mediaUrl) {
      return Response.json(
        { ok: false, error: `Lagu "${query}" tidak ditemukan.` },
        { status: 404, headers: { "cache-control": "no-store" } }
      );
    }

    const mp3Res = await fetch(mediaUrl, { signal: AbortSignal.timeout(45000) });
    if (!mp3Res.ok) {
      return Response.json(
        { ok: false, error: "Gagal mengunduh file MP3." },
        { status: 502, headers: { "cache-control": "no-store" } }
      );
    }
    const mp3Buf = await mp3Res.arrayBuffer();
    if (!mp3Buf.byteLength) {
      return Response.json(
        { ok: false, error: "File MP3 kosong." },
        { status: 502, headers: { "cache-control": "no-store" } }
      );
    }
    if (mp3Buf.byteLength > 26214400) {
      return Response.json(
        { ok: false, error: "Ukuran audio terlalu besar (maksimal 25MB)." },
        { status: 413, headers: { "cache-control": "no-store" } }
      );
    }

    const fileName = sanitizeBotFileName(track.title || query);
    const form = new FormData();
    form.append("file", new Blob([mp3Buf], { type: "audio/mpeg" }), fileName);
    const upRes = await fetch(S, {
      method: "POST",
      headers: { accept: "application/json" },
      body: form,
      signal: AbortSignal.timeout(30000),
    });
    const upJson = await upRes.json().catch(() => null);
    if (!upRes.ok || !upJson?.success || typeof upJson.url !== "string" || !upJson.url.startsWith("https://")) {
      return Response.json(
        { ok: false, error: upJson?.message || "Gagal mengupload MP3 ke CDN." },
        { status: 502, headers: { "cache-control": "no-store" } }
      );
    }

    const channelName = track.author?.nickname || track.author?.unique_id || "-";
    const viewsText = formatShortViews(track.views);
    const detailText = [
      `🎵 ${track.title || query}`,
      `📺 Channel : ${channelName}`,
      `⏱️ Durasi : ${track.duration || "-"}`,
      `👁️ Views : ${viewsText}`,
    ].join("\n");

    const rt = body?.replyTo && typeof body.replyTo === "object" ? body.replyTo : null;
    const safeReplyTo = rt && rt.messageId ? {
      messageId: String(rt.messageId).slice(0, 64),
      user: String(rt.user || "User").slice(0, 40),
      userId: auth.user.id,
      text: String(rt.text || `.play ${query}`).slice(0, 140),
    } : null;

    const rpcRes = await fetch(new URL("/rest/v1/rpc/send_amba_bot_message", cfg.url), {
      method: "POST",
      headers: {
        apikey: cfg.key,
        authorization: authHeader,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        p_text: detailText,
        p_file_url: upJson.url,
        p_file_name: fileName,
        p_file_type: "audio/mpeg",
        p_reply_to: safeReplyTo,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!rpcRes.ok) {
      const errJson = await rpcRes.json().catch(() => null);
      const errMsg = errJson?.message || "Gagal mengirim balasan Amba Bot";
      return Response.json(
        { ok: false, error: errMsg },
        { status: rpcRes.status === 429 || errJson?.code === "PT429" ? 429 : 502, headers: { "cache-control": "no-store" } }
      );
    }
    const msgId = await rpcRes.json().catch(() => null);
    return Response.json({ ok: true, id: msgId }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return Response.json(
      { ok: false, error: err?.name === "TimeoutError" ? "Waktu pencarian audio habis, coba lagi." : "Amba Bot sedang sibuk, coba lagi." },
      { status: 504, headers: { "cache-control": "no-store" } }
    );
  }
}

export default {
  async fetch(a, n) {
    const t = new URL(a.url);
    const message = t.pathname.match(/^\/m\/([^/]+)\/?$/);
    if (message && (a.method === "GET" || a.method === "HEAD")) {
      const shell = await n.ASSETS.fetch(new Request(new URL("/", a.url)));
      if (!shell.ok) return shell;
      return renderMessageCard(a, message[1], await shell.text(), () => P(a, n));
    }
    if (t.pathname.startsWith("/@")) {
      return n.ASSETS.fetch(new Request(new URL("/", a.url), a));
    }
    if (["/api/vip", "/api/vip/session", "/api/vip/logout"].includes(t.pathname)) {
      return manageVip(a, n, t);
    }
    if (t.pathname === "/api/translate") return translateMessage(a, n, () => P(a, n));
    if (t.pathname === "/api/bot/play") return handleBotPlay(a, n);
    return t.pathname === "/api/upload"
      ? _(a, t, n)
      : t.pathname === "/api/preview"
        ? handlePreview(a, t, n)
        : t.pathname.startsWith("/media/")
          ? k(a, t.pathname)
          : n.ASSETS.fetch(a);
  }
};
