(function () {
  const views = new WeakMap();

  function attach(node, message) {
    const previous = views.get(node);
    const text = message.text?.trim();
    const eligible = text && /\p{L}/u.test(text) && !message.deleted && !message.file_url && !message.file_type;
    if (eligible && previous?.text === text && previous.button.isConnected) return;
    previous?.button.remove();
    previous?.panel.remove();
    views.delete(node);
    if (!eligible) return;

    const body = node.querySelector(".message-text");
    const timestamp = body?.querySelector(".timestamp");
    if (!timestamp) return;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "message-translate-btn";
    button.title = "Terjemahkan Inggris ke Indonesia";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-expanded", "false");
    button.innerHTML = '<i class="fas fa-language" aria-hidden="true"></i>';
    timestamp.before(button);

    const panel = document.createElement("div");
    panel.className = "message-translation";
    panel.id = "translation-" + message.id;
    panel.hidden = true;
    button.setAttribute("aria-controls", panel.id);
    const output = document.createElement("div");
    output.setAttribute("aria-live", "polite");
    panel.append(output);
    body.after(panel);
    const view = { text, button, panel };
    views.set(node, view);
    let translated = "";
    let pending = false;

    function show(open) {
      panel.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
    }

    button.addEventListener("click", async event => {
      event.stopPropagation();
      if (pending || window.ebSelectMode?.isActive()) return;
      if (translated) return show(panel.hidden);

      pending = true;
      show(true);
      if (window.ebLoadingDots) output.innerHTML = window.ebLoadingDots.html(4, "Menerjemahkan");
      else output.textContent = "Menerjemahkan…";

      try {
        const { data } = await supabaseClient.auth.getSession();
        const token = data.session?.access_token;
        if (!token) throw new Error("Masuk lagi untuk menerjemahkan.");
        const response = await fetch("/api/translate?message=" + encodeURIComponent(message.id), {
          method: "POST",
          headers: { Authorization: "Bearer " + token },
        });
        const result = await response.json();
        if (!response.ok || !result.translation) throw new Error(result.error || "Terjemahan gagal.");
        if (views.get(node) !== view) return;
        if (result.sourceText !== text) throw new Error("Pesan berubah. Coba setelah chat diperbarui.");
        translated = result.translation;
        output.textContent = translated;
        output.lang = "id";
      } catch (error) {
        if (views.get(node) !== view) return;
        output.textContent = error instanceof SyntaxError ? "Terjemahan lagi tidak tersedia." : error.message;
      } finally {
        pending = false;
      }
    });
  }

  window.ebMessageTranslation = { attach };
})();
