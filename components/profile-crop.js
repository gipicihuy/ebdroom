import Cropper from "cropperjs";
import "cropperjs/dist/cropper.css";
import "./profile-crop.css";

const template = document.createElement("dialog");
template.className = "profile-crop";
template.setAttribute("aria-labelledby", "cropTitle");
template.innerHTML = `
  <h2 id="cropTitle"></h2>
  <div class="crop-stage"><img alt="Pratinjau potongan"></div>
  <div class="crop-tools">
    <button type="button" data-zoom="-0.15" aria-label="Perkecil">−</button>
    <button type="button" data-reset>Atur ulang</button>
    <button type="button" data-zoom="0.15" aria-label="Perbesar">+</button>
  </div>
  <div class="crop-actions">
    <button type="button" data-cancel>Batal</button>
    <button type="button" data-original>Pakai asli</button>
    <button type="button" data-apply>Terapkan</button>
  </div>
`;
async function cropImage(file, banner) {
  const dialog = template.cloneNode(true);
  document.body.append(dialog);

  const image = dialog.querySelector("img");
  const apply = dialog.querySelector("[data-apply]");
  let cropper;

  dialog.querySelector("[data-cancel]").onclick = () => dialog.close();
  dialog.querySelector("[data-original]").onclick = () => dialog.close("original");
  dialog.querySelector("[data-reset]").onclick = () => cropper?.reset();
  for (const button of dialog.querySelectorAll("[data-zoom]")) {
    button.onclick = () => cropper?.zoom(Number(button.dataset.zoom));
  }
  dialog.addEventListener("keydown", event => {
    const direction = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] };
    if (!Object.hasOwn(direction, event.key)) return;
    event.preventDefault();
    cropper?.move(...direction[event.key]);
  });
  const url = URL.createObjectURL(file);
  try {
    dialog.classList.toggle("is-avatar", !banner);
    dialog.querySelector("h2").textContent = banner ? "Atur banner" : "Atur foto profil";
    apply.disabled = true;
    dialog.returnValue = "";
    image.src = url;
    const closed = new Promise(resolve => dialog.addEventListener("close", resolve, { once: true }));
    dialog.showModal();
    await image.decode();
    if (!dialog.open) return null;
    cropper = new Cropper(image, {
      aspectRatio: banner ? banner.clientWidth / banner.clientHeight : 1,
      viewMode: 1,
      dragMode: "move",
      autoCropArea: 0.94,
      background: false,
      guides: false,
      center: false,
      cropBoxMovable: false,
      cropBoxResizable: false,
      toggleDragModeOnDblclick: false,
      ready() { apply.disabled = false; },
    });
    apply.onclick = () => dialog.close("apply");
    await closed;
    if (dialog.returnValue === "original") return file;
    if (dialog.returnValue !== "apply") return null;

    const canvas = cropper.getCroppedCanvas({
      maxWidth: banner ? 1920 : 1024,
      maxHeight: 1024,
      imageSmoothingQuality: "high",
    });
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", 0.94));
    if (!blob || !blob.size) throw new Error("Crop gagal");
    const ext = blob.type === "image/webp" ? "webp" : "png";
    return new File([blob], (banner ? "banner." : "avatar.") + ext, { type: blob.type });
  } finally {
    dialog.close();
    cropper?.destroy();
    dialog.remove();
    image.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}

window.pickProfileImage = async function (input, banner = null) {
  const file = input.files[0];
  input.value = "";
  if (!file) return null;
  const limit = banner ? 8 : 5;
  if (!file.type.startsWith("image/")) throw new Error("Pilih file gambar.");
  if (file.size > limit * 1024 * 1024) throw new Error("Ukuran maksimal " + limit + " MB.");
  const result = await cropImage(file, banner).catch(() => {
    throw new Error("Gambar gagal diproses. Coba gambar lain.");
  });
  if (!result) return null;
  if (result.size > limit * 1024 * 1024) throw new Error("Hasil potongan terlalu besar.");
  const reader = new FileReader();
  const preview = await new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Gambar gagal dibaca."));
    reader.readAsDataURL(result);
  });
  return { file: result, preview };
};
