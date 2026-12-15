(function () {
  let activeAudio = null;
  const metadataObserver = typeof IntersectionObserver === "function"
    ? new IntersectionObserver((entries, observer) => {
        for (const entry of entries) {
          if (!entry.target.isConnected) {
            observer.unobserve(entry.target);
            continue;
          }
          if (!entry.isIntersecting) continue;
          const audio = entry.target.querySelector("audio");
          audio.preload = "metadata";
          observer.unobserve(entry.target);
        }
      }, { rootMargin: "120px" })
    : null;

  function isAudio(type, fileName) {
    return /^audio\//i.test(type || "") || /\.mp3$/i.test(fileName || "");
  }

  function formatTime(seconds) {
    const total = Math.floor(seconds);
    return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
  }

  function createPlayer(url, fileName, { preview = false } = {}) {
    const player = document.createElement("div");
    player.className = preview ? "chat-audio chat-audio--preview" : "chat-audio";
    player.innerHTML = `
      <audio></audio>
      <button type="button" class="chat-audio-play" aria-label="Putar audio"></button>
      <div class="chat-audio-details">
        <div class="chat-audio-name"></div>
        <input type="range" class="chat-audio-seek" min="0" max="0" step="0.1" value="0"
          aria-label="Posisi audio" disabled>
        <span class="chat-audio-time"></span>
      </div>
    `;

    const audio = player.querySelector("audio");
    const play = player.querySelector(".chat-audio-play");
    const seek = player.querySelector(".chat-audio-seek");
    const time = player.querySelector(".chat-audio-time");
    const title = player.querySelector(".chat-audio-name");
    title.textContent = fileName || "Audio";
    title.title = title.textContent;
    audio.preload = preview ? "metadata" : "none";
    audio.src = url;
    seek.hidden = preview;
    if (!preview && metadataObserver) metadataObserver.observe(player);

    function updateTime() {
      const duration = audio.duration;
      const current = audio.currentTime;
      const ready = Number.isFinite(duration) && duration > 0;
      const durationText = ready ? formatTime(duration) : "–:–";
      time.textContent = preview || !ready ? durationText : formatTime(current) + " / " + durationText;
      seek.disabled = !ready || Boolean(audio.error);
      if (ready) {
        seek.max = String(duration);
        seek.value = String(current);
        seek.style.setProperty("--audio-progress", (current / duration * 100) + "%");
        seek.setAttribute("aria-valuetext", formatTime(current) + " dari " + durationText);
      }
    }

    function updatePlay() {
      const playing = !audio.paused && !audio.ended;
      play.classList.toggle("playing", playing);
      play.setAttribute("aria-label", playing ? "Jeda audio" : "Putar audio");
    }

    play.addEventListener("click", async () => {
      if (!audio.paused) {
        audio.pause();
        return;
      }
      if (activeAudio && activeAudio !== audio) activeAudio.pause();
      activeAudio = audio;
      if (audio.error) audio.load();
      try {
        await audio.play();
      } catch (error) {
        if (error.name !== "AbortError") time.textContent = "Audio gagal diputar";
      }
    });
    seek.addEventListener("input", () => {
      audio.currentTime = Number(seek.value);
      updateTime();
    });
    audio.addEventListener("play", updatePlay);
    audio.addEventListener("pause", updatePlay);
    audio.addEventListener("ended", updatePlay);
    audio.addEventListener("loadedmetadata", updateTime);
    audio.addEventListener("durationchange", updateTime);
    audio.addEventListener("timeupdate", () => {
      if (!player.isConnected) audio.pause();
      updateTime();
    });
    audio.addEventListener("error", () => {
      seek.disabled = true;
      time.textContent = "Audio gagal dimuat";
      updatePlay();
    });

    updateTime();
    return player;
  }

  window.ebChatAudio = { isAudio, createPlayer };
})();
