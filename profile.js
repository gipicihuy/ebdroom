const SUPABASE_URL=window.__ENV__?.SUPABASE_URL,SUPABASE_ANON_KEY=window.__ENV__?.SUPABASE_ANON_KEY;
if(!SUPABASE_URL||!SUPABASE_ANON_KEY)throw document.body.innerHTML="<p style='color:#f55;padding:2rem;font-family:sans-serif'>Konfigurasi Supabase belum ke-load.</p>",new Error("SUPABASE_URL atau SUPABASE_ANON_KEY kosong");

const{createClient}=supabase,supabaseClient=createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
const PROXIED_MEDIA_HOSTS={"cdn.zass.in":"/media/zass","athars.space":"/media"};

function toMediaUrl(e){
  if(!e||typeof e!="string"||e.startsWith("/media/"))return e;
  try{
    const t=new URL(e,window.location.origin),a=Object.hasOwn(PROXIED_MEDIA_HOSTS,t.hostname)&&PROXIED_MEDIA_HOSTS[t.hostname];
    if(a)return a+t.pathname+t.search;
  }catch{}
  return e;
}

// Elements
const bannerWrap=document.getElementById("profileBannerWrap");
const bannerPreview=document.getElementById("profileBannerPreview");
const bannerFallback=document.getElementById("profileBannerFallback");
const bannerInput=document.getElementById("profileBannerInput");
const bannerDel=document.getElementById("profileBannerDel");
const bannerDimRow=document.getElementById("profileBannerDimRow");
const bannerDimInput=document.getElementById("profileBannerDim");
const bannerDimVal=document.getElementById("profileBannerDimVal");
const dimChips=document.querySelectorAll(".dim-chip");

const avatarWrap=document.getElementById("profileAvatarWrap");
const avatarPreview=document.getElementById("profileAvatarPreview");
const avatarLetter=document.getElementById("profileAvatarLetter");
const avatarInput=document.getElementById("profileAvatarInput");

const nameInput=document.getElementById("profileNameInput");
const usernameInput=document.getElementById("profileUsernameInput");
const bioRow=document.getElementById("profileBioRow");
const bioInput=document.getElementById("profileBioInput");
const bioCount=document.getElementById("profileBioCount");

const songTitleInput=document.getElementById("profileSongTitleInput");
const songUrlInput=document.getElementById("profileSongUrlInput");
const songFileInput=document.getElementById("profileSongFileInput");
const btnUploadSong=document.getElementById("btnUploadSong");
const btnDelSong=document.getElementById("btnDelSong");
const audioPreviewWrap=document.getElementById("profileAudioPreview");
const audioPlayer=document.getElementById("profileAudioPlayer");

const emailField=document.getElementById("profileEmailField");
const joinedField=document.getElementById("profileJoinedField");
const saveBtn=document.getElementById("profileSaveBtn");
const statusEl=document.getElementById("profileStatus");
const guestOverlay=document.getElementById("profileGuestOverlay");
const nameFeedback=document.getElementById("profileNameFeedback");

let currentUser=null;
let currentProfile=null;
let selectedAvatarFile=null;
let selectedBannerFile=null;
let currentBannerUrl="";
let originalBannerUrl="";
let originalBannerDim=60;

let selectedSongFile=null;
let currentSongUrl="";
let originalSongUrl="";
let originalSongTitle="";

let originalName="";
let originalUsername="";
let originalBio="";
let bioSupported=!1;
let bannerSupported=!0;
let nameCheckTimer=null;
let nameIsAvailable=!0;

function stringToColor(e){
  if(!e)return"#4f8fb0";
  let t=0;
  for(let a=0;a<e.length;a++)t=e.charCodeAt(a)+((t<<5)-t);
  return`hsl(${Math.abs(t)%360},60%,42%)`;
}

function renderAvatar(e){
  if(e){
    avatarPreview.src=toMediaUrl(e);
    avatarPreview.style.display="block";
    avatarLetter.style.display="none";
  }else{
    const t=(nameInput.value.trim()||emailField.value||"?").trim();
    avatarLetter.textContent=t.charAt(0).toUpperCase();
    avatarLetter.style.background=stringToColor(t.toLowerCase());
    avatarPreview.style.display="none";
    avatarLetter.style.display="flex";
  }
  window.ebAvatarFrames?.updatePreview(e ? avatarPreview.src : "",avatarLetter.textContent,avatarLetter.style.background);
}

function renderBanner(url, dim){
  const brightnessVal = dim || 60;
  bannerDimInput.value = brightnessVal;
  bannerDimVal.textContent = brightnessVal + "%";
  
  dimChips.forEach(chip => {
    chip.classList.toggle("active", Number(chip.dataset.val) === Number(brightnessVal));
  });

  if(url){
    bannerPreview.src = toMediaUrl(url);
    bannerPreview.style.filter = `brightness(${brightnessVal}%)`;
    bannerPreview.style.display = "block";
    bannerFallback.style.display = "none";
    bannerDel.style.display = "flex";
    bannerDimRow.style.display = "flex";
  }else{
    bannerPreview.src = "";
    bannerPreview.style.display = "none";
    bannerFallback.style.display = "block";
    bannerDel.style.display = "none";
    bannerDimRow.style.display = "none";
  }
}

function renderSong(url, title){
  if(songTitleInput) songTitleInput.value = title || "";
  if(songUrlInput) songUrlInput.value = (url && !url.startsWith("blob:")) ? url : "";
  if(url && audioPlayer && audioPreviewWrap){
    audioPlayer.src = toMediaUrl(url);
    audioPreviewWrap.style.display = "flex";
  }else if(audioPlayer && audioPreviewWrap){
    audioPlayer.src = "";
    audioPreviewWrap.style.display = "none";
  }
}

async function checkNameAvailability(val){
  const trimmed=(val||"").trim();
  if(!trimmed||trimmed.toLowerCase()===originalUsername.toLowerCase()){
    nameIsAvailable=!0;
    if(nameFeedback)nameFeedback.style.display="none";
    refreshSaveState();
    return!0;
  }
  if(!/^[a-z0-9](?:[a-z0-9._]{1,18}[a-z0-9])?$/.test(trimmed)){
    nameIsAvailable=!1;
    if(nameFeedback){
      nameFeedback.textContent="Username 3-20 karakter huruf kecil (a-z), angka, titik (.), atau underscore (_), tanpa spasi & kapital";
      nameFeedback.className="profile-name-feedback error";
      nameFeedback.style.display="block";
    }
    refreshSaveState();
    return!1;
  }
  try{
    const{data:res,error:err}=await supabaseClient
      .from("profiles")
      .select("id")
      .ilike("username",trimmed)
      .neq("id",currentUser.id)
      .limit(1);
    if(err){nameIsAvailable=!0;return!0}
    if(res&&res.length>0){
      nameIsAvailable=!1;
      if(nameFeedback){
        nameFeedback.textContent=`Username @${trimmed} sudah terpakai! Pilih username lain.`;
        nameFeedback.className="profile-name-feedback error";
        nameFeedback.style.display="block";
      }
      refreshSaveState();
      return!1;
    }else{
      nameIsAvailable=!0;
      if(nameFeedback){
        nameFeedback.textContent=`Username @${trimmed} tersedia!`;
        nameFeedback.className="profile-name-feedback success";
        nameFeedback.style.display="block";
      }
      refreshSaveState();
      return!0;
    }
  }catch{
    nameIsAvailable=!0;
    return!0;
  }
}

function refreshSaveState(){
  const nameChanged = nameInput.value.trim() !== originalName;
  const usernameChanged = usernameInput ? usernameInput.value.trim() !== originalUsername : !1;
  const bioChanged = bioSupported && bioInput.value.trim() !== originalBio;
  const bannerChanged = currentBannerUrl !== originalBannerUrl || selectedBannerFile !== null;
  const dimChanged = currentBannerUrl && Number(bannerDimInput.value) !== Number(originalBannerDim);
  const avatarChanged = selectedAvatarFile !== null;
  const songUrlChanged = currentSongUrl !== originalSongUrl || selectedSongFile !== null;
  const songTitleChanged = (songTitleInput?.value || "").trim() !== originalSongTitle;

  bioCount.textContent = bioInput.value.length + "/150";

  const isDirty = nameChanged || usernameChanged || bioChanged || bannerChanged || dimChanged || avatarChanged || songUrlChanged || songTitleChanged;
  const hasUsername = !usernameInput || usernameInput.value.trim().length > 0;
  saveBtn.disabled = !currentUser || !isDirty || nameInput.value.trim().length === 0 || !hasUsername || !nameIsAvailable;
}

function setStatus(e,t){
  statusEl.textContent=e||"";
  statusEl.classList.remove("error","success");
  t&&statusEl.classList.add(t);
}

const SAFE_PROFILE_COLS="id,display_name,username,avatar_url,bio,banner_url,banner_dim,song_url,song_title,last_seen,is_verified,updated_at";

async function loadProfile(e){
  const{data:t,error:a}=await supabaseClient.from("profiles").select(SAFE_PROFILE_COLS).eq("id",e).single();
  return a?(console.error("Error loading profile:",a),{display_name:"",avatar_url:""}):t;
}

async function uploadFile(file){
  const t=new FormData;
  t.append("file",file);
  const headers={};
  const{data:sess}=await supabaseClient.auth.getSession();
  if(sess?.session?.access_token)headers.Authorization=`Bearer ${sess.session.access_token}`;
  const a=await fetch("/api/upload",{method:"POST",headers,body:t});
  const n=(await a.text()).trim();
  if(!a.ok)throw new Error(n||("Upload gagal, status "+a.status));
  if(!n.startsWith("http"))throw new Error("Response uploader tidak valid: "+n);
  return toMediaUrl(n);
}

function formatJoinedDate(e){
  return e?new Date(e).toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"}):"-";
}

async function initProfilePage(e){
  currentUser=e;
  currentProfile=await loadProfile(e.id);
  
  originalName=currentProfile.display_name||"";
  nameInput.value=originalName;
  originalUsername=currentProfile.username||"";
  if(usernameInput)usernameInput.value=originalUsername;

  bioSupported="bio" in currentProfile;
  originalBio=(currentProfile.bio||"").trim();
  bioInput.value=originalBio;
  bioRow.hidden=!bioSupported;

  originalBannerUrl = currentProfile.banner_url || "";
  currentBannerUrl = originalBannerUrl;
  originalBannerDim = Number(currentProfile.banner_dim) || 60;
  selectedBannerFile = null;
  selectedAvatarFile = null;

  originalSongUrl = currentProfile.song_url || "";
  currentSongUrl = originalSongUrl;
  originalSongTitle = currentProfile.song_title || "";
  selectedSongFile = null;

  emailField.value=e.email||"";
  joinedField.value=formatJoinedDate(e.created_at);

  renderAvatar(currentProfile.avatar_url||"");
  window.ebAvatarFrames?.mountPicker(supabaseClient,e.id,{src:currentProfile.avatar_url ? avatarPreview.src : "",letter:avatarLetter.textContent,background:avatarLetter.style.background},avatarWrap);
  renderBanner(originalBannerUrl, originalBannerDim);
  renderSong(originalSongUrl, originalSongTitle);

  refreshSaveState();
  guestOverlay.style.display="none";
}

function showGuestOverlay(){
  window.ebAvatarFrames?.resetPicker();
  window.ebAvatarFrames?.setAccount(supabaseClient,null);
  guestOverlay.style.display="flex";
}

// Banner interactions
bannerWrap.addEventListener("click", (e) => {
  if (e.target.closest("#profileBannerDel")) return;
  bannerInput.click();
});

bannerDel.addEventListener("click", (e) => {
  e.stopPropagation();
  selectedBannerFile = null;
  currentBannerUrl = "";
  renderBanner("", 60);
  refreshSaveState();
});

async function chooseProfileImage(input, banner = null) {
  try {
    const result = await window.pickProfileImage(input, banner);
    if (!result) return;
    if (banner) {
      selectedBannerFile = result.file;
      currentBannerUrl = result.preview;
      renderBanner(result.preview, Number(bannerDimInput.value));
    } else {
      selectedAvatarFile = result.file;
      renderAvatar(result.preview);
    }
    setStatus("", null);
    refreshSaveState();
  } catch (error) {
    setStatus(error.message, "error");
  }
}

bannerInput.addEventListener("change", () => chooseProfileImage(bannerInput, bannerWrap));

// Dimmer / Brightness slider
bannerDimInput.addEventListener("input", () => {
  const val = bannerDimInput.value;
  bannerDimVal.textContent = val + "%";
  bannerPreview.style.filter = `brightness(${val}%)`;
  dimChips.forEach(chip => {
    chip.classList.toggle("active", Number(chip.dataset.val) === Number(val));
  });
  refreshSaveState();
});

dimChips.forEach(chip => {
  chip.addEventListener("click", () => {
    const val = chip.dataset.val;
    bannerDimInput.value = val;
    bannerDimVal.textContent = val + "%";
    bannerPreview.style.filter = `brightness(${val}%)`;
    dimChips.forEach(c => c.classList.remove("active"));
    chip.classList.add("active");
    refreshSaveState();
  });
});

// Profile Song Interactions
if (songUrlInput) {
  songUrlInput.addEventListener("input", () => {
    const url = songUrlInput.value.trim();
    selectedSongFile = null;
    currentSongUrl = url;
    if (url && audioPlayer && audioPreviewWrap) {
      audioPlayer.src = toMediaUrl(url);
      audioPreviewWrap.style.display = "flex";
    } else if (audioPlayer && audioPreviewWrap) {
      audioPlayer.src = "";
      audioPreviewWrap.style.display = "none";
    }
    refreshSaveState();
  });
}

if (songTitleInput) {
  songTitleInput.addEventListener("input", refreshSaveState);
}

if (btnUploadSong && songFileInput) {
  btnUploadSong.addEventListener("click", () => songFileInput.click());
  songFileInput.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("audio/") && !/\.(mp3|m4a|wav|ogg|aac|flac|opus|webm|mp4|mpeg|3gp|amr)$/i.test(file.name)) {
      return void setStatus("Format audio tidak didukung (gunakan MP3, M4A, WAV, OGG, AAC, OPUS)!", "error");
    }
    if (file.size > 52428800) {
      return void setStatus("Ukuran audio maksimal 50MB!", "error");
    }
    const prevHtml = btnUploadSong.innerHTML;
    btnUploadSong.disabled = true;
    btnUploadSong.textContent = "Mengupload...";
    setStatus("Mengupload audio...", null);
    if (songTitleInput && !songTitleInput.value.trim()) {
      songTitleInput.value = file.name.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ");
    }
    try {
      const uploadedUrl = await uploadFile(file);
      selectedSongFile = null;
      currentSongUrl = uploadedUrl;
      if (songUrlInput) songUrlInput.value = uploadedUrl;
      if (audioPlayer && audioPreviewWrap) {
        audioPlayer.src = uploadedUrl;
        audioPreviewWrap.style.display = "flex";
      }
      setStatus("Audio berhasil diupload! Tekan Simpan di kanan atas.", "success");
      refreshSaveState();
    } catch (err) {
      setStatus("Gagal upload audio: " + (err?.message || "Unknown error"), "error");
    } finally {
      btnUploadSong.disabled = false;
      btnUploadSong.innerHTML = prevHtml;
    }
  });
}

if (btnDelSong) {
  btnDelSong.addEventListener("click", () => {
    selectedSongFile = null;
    currentSongUrl = "";
    if (songTitleInput) songTitleInput.value = "";
    if (songUrlInput) songUrlInput.value = "";
    if (audioPlayer && audioPreviewWrap) {
      audioPlayer.src = "";
      audioPreviewWrap.style.display = "none";
    }
    refreshSaveState();
  });
}

// Avatar & text interactions
nameInput.addEventListener("input",()=>{
  selectedAvatarFile||currentProfile?.avatar_url||renderAvatar("");
  refreshSaveState();
});
if(usernameInput){
  usernameInput.addEventListener("input",()=>{
    refreshSaveState();
    clearTimeout(nameCheckTimer);
    nameCheckTimer=setTimeout(()=>{
      checkNameAvailability(usernameInput.value);
    },350);
  });
}
bioInput.addEventListener("input",refreshSaveState);

avatarWrap.addEventListener("click",()=>avatarInput.click());
avatarInput.addEventListener("change", () => chooseProfileImage(avatarInput));

// Save button handler
saveBtn.addEventListener("click",async()=>{
  if(!currentUser)return;
  const e=nameInput.value.trim();
  const uname=usernameInput?usernameInput.value.trim():"";
  if(!e)return void setStatus("Nama tampilan tidak boleh kosong.","error");
  if(usernameInput){
    if(!uname)return void setStatus("Username tidak boleh kosong.","error");
    if(!/^[a-z0-9](?:[a-z0-9._]{1,18}[a-z0-9])?$/.test(uname))return void setStatus("Username harus 3-20 karakter huruf kecil (a-z), angka, . atau _, tanpa spasi & kapital.","error");
    const avail=await checkNameAvailability(uname);
    if(!avail||!nameIsAvailable)return void setStatus("Username tersebut tidak valid atau sudah terpakai.","error");
  }
  
  saveBtn.disabled=!0;
  const t=saveBtn.textContent;
  saveBtn.textContent="...";
  setStatus("Menyimpan...",null);

  try{
    let avatarUrl=currentProfile?.avatar_url||"";
    if(selectedAvatarFile){
      avatarUrl=await uploadFile(selectedAvatarFile);
    }

    let bannerUrl = currentBannerUrl;
    if(selectedBannerFile){
      bannerUrl = await uploadFile(selectedBannerFile);
    }

    let songUrl = currentSongUrl;
    if(selectedSongFile){
      songUrl = await uploadFile(selectedSongFile);
    }

    const bannerDim = Number(bannerDimInput.value) || 60;
    const songTitle = (songTitleInput?.value || "").trim();
    const r=bioInput.value.trim();

    const updateData = {
      display_name: e,
      avatar_url: avatarUrl,
      banner_url: bannerUrl || null,
      banner_dim: bannerDim,
      song_url: songUrl || null,
      song_title: songTitle || null
    };
    if(usernameInput && uname) updateData.username = uname;
    if(bioSupported) updateData.bio = r || null;

    let { error: i } = await supabaseClient.from("profiles").update(updateData).eq("id",currentUser.id);

    // Fallback jika column banner/song belum ditambahkan di database
    if(i && (i.message?.includes("banner") || i.message?.includes("song") || i.code === "PGRST204" || i.code === "42703")){
      delete updateData.banner_url;
      delete updateData.banner_dim;
      delete updateData.song_url;
      delete updateData.song_title;
      const res = await supabaseClient.from("profiles").update(updateData).eq("id",currentUser.id);
      i = res.error;
    }
    if(i) throw i;

    // Update profil di local state
    currentProfile.display_name = e;
    if(usernameInput && uname){
      currentProfile.username = uname;
      originalUsername = uname;
    }
    currentProfile.avatar_url = avatarUrl;
    currentProfile.banner_url = bannerUrl;
    currentProfile.banner_dim = bannerDim;
    currentProfile.song_url = songUrl;
    currentProfile.song_title = songTitle;
    currentProfile.bio = r;

    originalName = e;
    originalBio = r;
    originalBannerUrl = bannerUrl;
    currentBannerUrl = bannerUrl;
    originalBannerDim = bannerDim;
    originalSongUrl = songUrl;
    currentSongUrl = songUrl;
    originalSongTitle = songTitle;

    selectedAvatarFile = null;
    selectedBannerFile = null;
    selectedSongFile = null;

    renderAvatar(avatarUrl);
    renderBanner(bannerUrl, bannerDim);
    renderSong(songUrl, songTitle);

    await supabaseClient.from("messages").update({user_name:e,photo_url:avatarUrl}).eq("user_id",currentUser.id);
    setStatus("Profil berhasil diperbarui.","success");
  }catch(a){
    console.error("Error updating profile:",a);
    setStatus("Gagal menyimpan: "+a.message,"error");
  }finally{
    saveBtn.textContent=t;
    refreshSaveState();
  }
});

supabaseClient.auth.onAuthStateChange((e,t)=>{
  const a=t?.user||null;
  a?initProfilePage(a):(currentUser=null,currentProfile=null,showGuestOverlay());
});
supabaseClient.auth.getSession().then(({data:{session:e}})=>{
  const t=e?.user||null;
  t?initProfilePage(t):showGuestOverlay();
});
