(function () {
  const views = new WeakMap();

  // Language translation by alex.mitov (http://sanckles.com/), via SVG Repo.
  // Source: https://www.svgrepo.com/svg/324210/language-translation/
  // CC Attribution: https://www.svgrepo.com/page/licensing/#CC%20Attribution
  // Adaptation: use currentColor to follow the message theme.
  const icon = `<svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" width="1em" height="1em" viewBox="0 0 52 52" aria-hidden="true" focusable="false">
    <path d="M39,18.67H35.42l-4.2,11.12A29,29,0,0,1,20.6,24.91a28.76,28.76,0,0,0,7.11-14.49h5.21a2,2,0,0,0,0-4H19.67V2a2,2,0,1,0-4,0V6.42H2.41a2,2,0,0,0,0,4H7.63a28.73,28.73,0,0,0,7.1,14.49A29.51,29.51,0,0,1,3.27,30a2,2,0,0,0,.43,4,1.61,1.61,0,0,0,.44-.05,32.56,32.56,0,0,0,13.53-6.25,32,32,0,0,0,12.13,5.9L22.83,52H28l2.7-7.76H43.64L46.37,52h5.22Zm-15.3-8.25a23.76,23.76,0,0,1-6,11.86,23.71,23.71,0,0,1-6-11.86Zm8.68,29.15,4.83-13.83L42,39.57Z"/>
  </svg>`;

  const indonesianWords = new Set((
    "aku kamu kalian gue gua gw lu lo elu ane ente saya kita kami mereka dia beliau " +
    "gak ga nggak ngga ngk gaknya enggak kagak tidak bukan jangan belum udah dah sudah " +
    "apa apakah siapa kenapa mengapa bagaimana gimana dimanakah dimana kapan berapa " +
    "boleh bisa mau pengen ingin sedang lagi masih nanti besok kemarin sekarang bakalan " +
    "nih tuh dong deh kok kayak kek banget makasih terima kasih tolong bentar sebentar " +
    "selamat pagi siang sore malam kabar sampai jumpa semoga maaf iya iyah yoi siap bahasa indonesia " +
    "belajar makan minum tidur pulang berangkat pergi datang beli bawa kirim " +
    "lihat baca ngetik ngobrol minta coba bagus keren mantap lama cepat cepet " +
    "ketemu ngerti paham becanda bener beneran wkwk wkwkw bang kak sob"
  ).split(" "));
  const englishWords = new Set((
    "the a an is are was were am be been being have has had not this that these those " +
    "i im you your he she they we it its my our their what when where why how who " +
    "can could would should will wont dont didnt much many very please thanks just " +
    "for with from about into here there now tomorrow today send after before"
  ).split(" "));

  // Keep translation available for messages with little language signal or mixed text.
  function isClearlyIndonesian(text) {
    const withoutLinksOrMentions = text.toLowerCase().replace(/(?:https?:\/\/|www\.)\S+|@[\p{L}\p{N}_.-]+/gu, " ");
    const words = withoutLinksOrMentions.match(/\p{L}+/gu) || [];
    let indonesian = 0;
    let english = 0;
    for (const word of words) {
      if (indonesianWords.has(word)) indonesian++;
      if (englishWords.has(word)) english++;
    }
    return indonesian > 0 && (english === 0 || indonesian >= english * 3);
  }

  function attach(node, message) {
    const previous = views.get(node);
    const text = message.text?.trim();
    const isBot = !message.user_id && message.user_name === "Amba Bot";
    const special = isBot || message.file_type === "sticker/webp" || message.file_type?.startsWith("system/");
    const eligible = text && /\p{L}/u.test(text) && !message.deleted && !special && !isClearlyIndonesian(text);
    if (eligible && previous?.text === text && previous.button.isConnected) return;
    previous?.button.remove();
    previous?.panel.remove();
    views.delete(node);
    if (!eligible) return;

    const body = node.querySelector(".message-text, .message-caption");
    const timestamp = body?.querySelector(".timestamp");
    if (!timestamp) return;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "message-translate-btn";
    button.title = "Terjemahkan Inggris ke Indonesia";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-expanded", "false");
    button.innerHTML = icon;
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

    function updatePanel(update) {
      const messages = document.getElementById("messages");
      const wasAtBottom = messages?.contains(panel) &&
        messages.scrollHeight - messages.clientHeight - messages.scrollTop <= 3;
      update();
      if (wasAtBottom) messages.scrollTop = messages.scrollHeight;
    }

    function show(open) {
      panel.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
    }

    button.addEventListener("click", async event => {
      event.stopPropagation();
      if (pending || window.ebSelectMode?.isActive()) return;
      if (translated) return updatePanel(() => show(panel.hidden));

      pending = true;
      updatePanel(() => {
        output.innerHTML = `<span class="message-translation-loading">${window.ebLoadingDots?.html(4) ?? ""}<span>Menerjemahkan...</span></span>`;
        show(true);
      });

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
        updatePanel(() => {
          output.textContent = translated;
          output.lang = "id";
        });
      } catch (error) {
        if (views.get(node) !== view) return;
        updatePanel(() => {
          output.textContent = error instanceof SyntaxError ? "Terjemahan lagi tidak tersedia." : error.message;
        });
      } finally {
        pending = false;
      }
    });
  }

  window.ebMessageTranslation = { attach };
})();
