const canvas = document.querySelector("#photo-canvas");
const context = canvas.getContext("2d");
const photoWrap = document.querySelector(".photo-wrap");
const video = document.querySelector("#camera-video");
const emptyState = document.querySelector("#empty-state");
const fileInput = document.querySelector("#file-input");
const uploadButton = document.querySelector("#upload-button");
const cameraButton = document.querySelector("#camera-button");
const cameraButtonLabel = document.querySelector("#camera-button-label");
const captureButton = document.querySelector("#capture-button");
const captureButtonLabel = document.querySelector("#capture-button-label");
const downloadButton = document.querySelector("#download-button");
const postButton = document.querySelector("#post-photo-button");
const statusMessage = document.querySelector("#status-message");
const photoEditHint = document.querySelector("#photo-edit-hint");
const resetCropButton = document.querySelector("#reset-crop-button");
const photoZoomSlider = document.querySelector("#photo-zoom-slider");
const photoZoomValue = document.querySelector("#photo-zoom-value");
const captionInput = document.querySelector("#caption-input");
const captionColor = document.querySelector("#caption-color");
const countdown = document.querySelector("#camera-countdown");
const donateDialog = document.querySelector("#donate-dialog");
const layoutPreviewTag = document.querySelector("#layout-preview-tag");

const frameStyles = {
  cherry: { color: "#f6b8c2", accent: "#fff2e8", ink: "#743f52" },
  dream: { color: "#d8c9f0", accent: "#fffaf1", ink: "#66517c" },
  matcha: { color: "#c5dfc7", accent: "#fff8df", ink: "#456957" },
  film: { color: "#f3d9a5", accent: "#fff9e9", ink: "#665135" },
};

const photoLayouts = {
  single: { count: 1, width: 900, height: 1305, photoAreaHeight: 1125, badge: "1 FOTO" },
  strip3: { count: 3, width: 900, height: 1650, photoAreaHeight: 1470, badge: "3 FOTO" },
  grid4: { count: 4, width: 1200, height: 1500, photoAreaHeight: 1200, badge: "4 KOTAK" },
};

let selectedFrame = "cherry";
let selectedLayout = "strip3";
let photoSlots = Array(photoLayouts[selectedLayout].count).fill(null);
let cameraStream = null;
let selectedSticker = null;
let stickers = [];
let activeCropIndex = -1;
let cropDrag = null;
let countdownTimer = null;
let isLoadingPhotos = false;
let cameraReadyTimer = null;

function setStatus(message) {
  statusMessage.textContent = message;
}

function hasPhotos() {
  return photoSlots.some(Boolean);
}

function filledPhotoCount() {
  return photoSlots.filter(Boolean).length;
}

function allPhotosReady() {
  return photoSlots.length > 0 && photoSlots.every(Boolean);
}

function setCanvasLayout() {
  const layout = photoLayouts[selectedLayout];
  canvas.width = layout.width;
  canvas.height = layout.height;
  photoWrap.style.aspectRatio = `${layout.width} / ${layout.height}`;
  layoutPreviewTag.textContent = `✧ ${layout.badge}`;
}

function updateCropControls() {
  const photo = cameraStream ? null : photoSlots[activeCropIndex];
  const isPhotoSelected = Boolean(photo);
  const zoom = isPhotoSelected ? photo._zoom || 1 : 1;
  const zoomPercent = Math.round(zoom * 100);

  resetCropButton.disabled = !isPhotoSelected;
  resetCropButton.textContent = isPhotoSelected ? `Reset foto ${activeCropIndex + 1}` : "Atur ulang posisi";
  photoZoomSlider.disabled = !isPhotoSelected;
  photoZoomSlider.value = String(zoomPercent);
  photoZoomValue.textContent = `${zoomPercent}%`;
}

function photoBoxes(layout) {
  const margin = 28;
  const gap = 18;

  if (selectedLayout === "single") {
    return [{ x: margin, y: margin, width: layout.width - margin * 2, height: layout.photoAreaHeight - margin * 2 }];
  }

  if (selectedLayout === "strip3") {
    const height = (layout.photoAreaHeight - margin * 2 - gap * 2) / 3;
    return Array.from({ length: 3 }, (_, index) => ({
      x: margin,
      y: margin + index * (height + gap),
      width: layout.width - margin * 2,
      height,
    }));
  }

  const size = (layout.width - margin * 2 - gap) / 2;
  const top = (layout.photoAreaHeight - size * 2 - gap) / 2;
  return Array.from({ length: 4 }, (_, index) => ({
    x: margin + (index % 2) * (size + gap),
    y: top + Math.floor(index / 2) * (size + gap),
    width: size,
    height: size,
  }));
}

function drawPhotoCover(image, box) {
  const sourceWidth = image.videoWidth || image.naturalWidth || image.width;
  const sourceHeight = image.videoHeight || image.naturalHeight || image.height;
  if (!sourceWidth || !sourceHeight) return;

  const scale = Math.max(box.width / sourceWidth, box.height / sourceHeight) * (image._zoom || 1);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  const overflowX = drawWidth - box.width;
  const overflowY = drawHeight - box.height;
  const pan = image._pan || { x: 0, y: 0 };
  context.drawImage(
    image,
    box.x - overflowX * (0.5 + pan.x / 2),
    box.y - overflowY * (0.5 + pan.y / 2),
    drawWidth,
    drawHeight,
  );
}

function drawPhotoSlot(image, box, frame, index) {
  context.fillStyle = frame.accent;
  context.fillRect(box.x - 8, box.y - 8, box.width + 16, box.height + 16);
  context.save();
  context.beginPath();
  context.rect(box.x, box.y, box.width, box.height);
  context.clip();

  if (image) {
    drawPhotoCover(image, box);
  } else {
    context.fillStyle = "#fffaf8";
    context.fillRect(box.x, box.y, box.width, box.height);
    context.strokeStyle = frame.color;
    context.lineWidth = 3;
    context.setLineDash([12, 10]);
    context.strokeRect(box.x + 12, box.y + 12, box.width - 24, box.height - 24);
    context.setLineDash([]);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = frame.ink;
    context.globalAlpha = 0.72;
    context.font = "800 27px 'Nunito', 'Trebuchet MS', sans-serif";
    context.fillText(`FOTO ${index + 1}`, box.x + box.width / 2, box.y + box.height / 2 - 12);
    context.font = "600 17px 'DM Sans', sans-serif";
    context.fillText("belum diisi", box.x + box.width / 2, box.y + box.height / 2 + 22);
  }

  context.restore();
}

function drawCaption(frame, layout) {
  const caption = captionInput.value.trim();
  const footerHeight = layout.height - layout.photoAreaHeight;
  const centerY = layout.photoAreaHeight + footerHeight / 2;

  context.textAlign = "center";
  context.textBaseline = "middle";
  if (caption) {
    context.save();
    context.fillStyle = captionColor.value || frame.ink;
    context.font = "800 34px 'Nunito', 'Trebuchet MS', sans-serif";
    context.shadowColor = "rgba(255,255,255,.72)";
    context.shadowBlur = 7;
    context.fillText(caption, layout.width / 2, centerY, layout.width - 120);
    context.restore();
    return;
  }

  context.fillStyle = frame.accent;
  context.beginPath();
  context.arc(layout.width / 2 - 46, centerY, 8, 0, Math.PI * 2);
  context.arc(layout.width / 2 + 46, centerY, 8, 0, Math.PI * 2);
  context.fill();
}

function drawStickers() {
  context.save();
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = "700 66px 'Nunito', 'Trebuchet MS', sans-serif";
  stickers.forEach((sticker) => {
    context.fillStyle = sticker.color;
    context.shadowColor = "rgba(58, 35, 48, .3)";
    context.shadowBlur = 9;
    context.fillText(sticker.icon, sticker.x, sticker.y);
  });
  context.restore();
}

function drawPhoto() {
  if (cameraStream) return;
  if (!hasPhotos()) {
    canvas.style.display = "none";
    emptyState.style.display = "flex";
    downloadButton.disabled = true;
    postButton.disabled = true;
    updateCropControls();
    photoEditHint.textContent = "Pilih kotak foto, lalu seret untuk menggeser atau atur zoom.";
    return;
  }

  const frame = frameStyles[selectedFrame];
  const layout = photoLayouts[selectedLayout];
  context.clearRect(0, 0, layout.width, layout.height);
  context.fillStyle = frame.color;
  context.fillRect(0, 0, layout.width, layout.height);
  const boxes = photoBoxes(layout);
  photoSlots.forEach((image, index) => drawPhotoSlot(image, boxes[index], frame, index));
  drawCaption(frame, layout);
  drawStickers();
  canvas.style.display = "block";
  video.style.display = "none";
  emptyState.style.display = "none";
  downloadButton.disabled = !allPhotosReady();
  postButton.disabled = !allPhotosReady() || postButton.dataset.backendReady !== "true";
  updateCropControls();
  photoEditHint.textContent = selectedSticker
    ? "Stiker dipilih. Ketuk kolase untuk menempelkan; pilih stiker ini lagi untuk menggeser foto."
    : activeCropIndex >= 0 && photoSlots[activeCropIndex]
      ? `Foto ${activeCropIndex + 1} dipilih. Seret untuk menggeser atau gunakan slider untuk zoom.`
      : "Pilih kotak foto, lalu seret untuk menggeser atau atur zoom.";
}

function stopCamera() {
  if (countdownTimer) {
    window.clearInterval(countdownTimer);
    countdownTimer = null;
  }
  countdown.style.display = "none";
  if (cameraReadyTimer) {
    window.clearInterval(cameraReadyTimer);
    cameraReadyTimer = null;
  }
  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
  }
  video.srcObject = null;
  video.style.display = "none";
  captureButton.disabled = true;
  captureButtonLabel.textContent = "Jepret!";
  cameraButtonLabel.textContent = "Buka kamera";
}

function releasePhoto(image) {
  if (image && image._objectUrl) URL.revokeObjectURL(image._objectUrl);
}

function clearPhotoSlots() {
  photoSlots.forEach(releasePhoto);
  photoSlots = Array(photoLayouts[selectedLayout].count).fill(null);
  stickers = [];
  selectedSticker = null;
  activeCropIndex = -1;
  postButton.disabled = true;
  updateCropControls();
  cropDrag = null;
  canvas.classList.remove("dragging", "placing-sticker");
  document.querySelectorAll(".sticker-choice").forEach((button) => button.classList.remove("active"));
}

function updateLayout(layoutName) {
  if (!photoLayouts[layoutName] || layoutName === selectedLayout || isLoadingPhotos) return;
  if (cameraStream) stopCamera();

  const oldLayout = photoLayouts[selectedLayout];
  const newLayout = photoLayouts[layoutName];
  const oldSlots = photoSlots;
  const retainedSlots = oldSlots.slice(0, newLayout.count);
  oldSlots.slice(newLayout.count).forEach(releasePhoto);
  photoSlots = Array.from({ length: newLayout.count }, (_, index) => retainedSlots[index] || null);
  activeCropIndex = -1;
  updateCropControls();
  stickers = stickers.map((sticker) => ({
    ...sticker,
    x: sticker.x * newLayout.width / oldLayout.width,
    y: sticker.y * newLayout.height / oldLayout.height,
  }));
  selectedLayout = layoutName;
  setCanvasLayout();

  document.querySelectorAll(".layout-choice").forEach((button) => {
    const selected = button.dataset.layout === layoutName;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  drawPhoto();
  setStatus(`Susunan ${newLayout.badge.toLowerCase()} dipilih. Isi semua slot untuk menyimpan kolase.`);
}

function setPhotoLoading(isLoading) {
  isLoadingPhotos = isLoading;
  uploadButton.disabled = isLoading;
  cameraButton.disabled = isLoading;
  document.querySelectorAll(".layout-choice").forEach((button) => {
    button.disabled = isLoading;
  });
}

async function openCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    setStatus("Kamera perlu koneksi aman (HTTPS). Kamu tetap bisa unggah foto, ya!");
    return;
  }

  const startsNewSet = allPhotosReady();
  cameraButton.disabled = true;
  uploadButton.disabled = true;
  stopCamera();
  setStatus("Meminta izin kamera...");
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1600 } },
    });
    if (startsNewSet) clearPhotoSlots();
    canvas.style.display = "none";
    emptyState.style.display = "none";
    downloadButton.disabled = true;
    postButton.disabled = true;
    resetCropButton.disabled = true;
    photoEditHint.textContent = "Tutup kamera untuk mengatur posisi foto.";
    cameraStream = stream;
    updateCropControls();
    video.srcObject = cameraStream;
    video.style.display = "block";
    captureButton.disabled = true;
    cameraButtonLabel.textContent = "Tutup kamera";
    const nextPhoto = Math.min(filledPhotoCount() + 1, photoSlots.length);
    captureButtonLabel.textContent = `Jepret ${nextPhoto}/${photoSlots.length}`;
    let readinessChecks = 0;
    const markCameraReady = () => {
      if (cameraStream !== stream) {
        window.clearInterval(cameraReadyTimer);
        cameraReadyTimer = null;
        return;
      }
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
        window.clearInterval(cameraReadyTimer);
        cameraReadyTimer = null;
        captureButton.disabled = false;
        setStatus(`Kamera siap! Foto ${nextPhoto} dari ${photoSlots.length} ✨`);
        return;
      }
      readinessChecks += 1;
      if (readinessChecks >= 100) {
        window.clearInterval(cameraReadyTimer);
        cameraReadyTimer = null;
        setStatus("Kamera belum mengirim video. Coba tutup lalu buka lagi, atau unggah foto.");
      }
    };
    setStatus("Kamera sedang menyiapkan jepretan...");
    cameraReadyTimer = window.setInterval(markCameraReady, 100);
    markCameraReady();
  } catch (error) {
    stopCamera();
    if (hasPhotos()) {
      drawPhoto();
    } else {
      canvas.style.display = "none";
      emptyState.style.display = "flex";
    }
    if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
      setStatus("Izin kamera belum diberikan. Izinkan kamera atau unggah foto, ya.");
    } else if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      setStatus("Kamera tidak ditemukan. Coba unggah foto dari perangkatmu.");
    } else {
      setStatus("Kamera belum bisa dibuka. Coba unggah foto sebagai gantinya.");
    }
  } finally {
    cameraButton.disabled = false;
    uploadButton.disabled = false;
  }
}

function decodePhoto(file, slotIndex) {
  return new Promise((resolve) => {
    const imageUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      image._objectUrl = imageUrl;
      image._pan = { x: 0, y: 0 };
      image._zoom = 1;
      photoSlots[slotIndex] = image;
      resolve(true);
    };
    image.onerror = () => {
      URL.revokeObjectURL(imageUrl);
      resolve(false);
    };
    image.src = imageUrl;
  });
}

async function loadPhotos(fileList) {
  const files = Array.from(fileList);
  const imageFiles = files.filter((file) => file.type.startsWith("image/"));
  if (!imageFiles.length) {
    setStatus("Pilih berkas gambar (JPG, PNG, atau format gambar lain), ya.");
    return;
  }

  if (cameraStream) stopCamera();
  setPhotoLoading(true);
  try {
    if (allPhotosReady()) clearPhotoSlots();
    const availableSlots = photoSlots
      .map((photo, index) => photo ? -1 : index)
      .filter((index) => index >= 0);
    const selectedFiles = imageFiles.slice(0, availableSlots.length);
    const results = await Promise.all(selectedFiles.map((file, index) => decodePhoto(file, availableSlots[index])));
    const loadedCount = results.filter(Boolean).length;
    drawPhoto();

    if (!loadedCount) {
      setStatus("Foto belum bisa dibuka. Coba pilih gambar yang lain.");
    } else if (allPhotosReady()) {
      setStatus(`Semua ${photoSlots.length} foto siap! Tambahkan hiasan atau simpan hasilnya ♡`);
    } else {
      setStatus(`${filledPhotoCount()} dari ${photoSlots.length} foto siap. Unggah sisanya atau buka kamera lagi.`);
    }
    if (files.length > selectedFiles.length) {
      setStatus(`Slot foto sudah penuh. ${files.length - selectedFiles.length} foto tambahan tidak dimasukkan.`);
    }
  } finally {
    setPhotoLoading(false);
  }
}

function capturePhoto() {
  if (!cameraStream || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    setStatus("Tunggu sebentar, kamera sedang menyiapkan fotomu.");
    return;
  }

  let seconds = 3;
  countdown.textContent = seconds;
  countdown.style.display = "flex";
  captureButton.disabled = true;
  countdownTimer = window.setInterval(() => {
    seconds -= 1;
    if (seconds > 0) {
      countdown.textContent = seconds;
      return;
    }

    window.clearInterval(countdownTimer);
    countdownTimer = null;
    countdown.style.display = "none";
    if (!video.videoWidth || !video.videoHeight) {
      stopCamera();
      if (hasPhotos()) drawPhoto();
      setStatus("Kamera belum siap mengambil foto. Coba buka kamera lagi.");
      return;
    }

    const snapshot = document.createElement("canvas");
    snapshot.width = video.videoWidth;
    snapshot.height = video.videoHeight;
    snapshot.getContext("2d").drawImage(video, 0, 0, snapshot.width, snapshot.height);
    snapshot._pan = { x: 0, y: 0 };
    snapshot._zoom = 1;
    const emptySlot = photoSlots.findIndex((photo) => !photo);
    if (emptySlot < 0) {
      clearPhotoSlots();
      photoSlots[0] = snapshot;
    } else {
      photoSlots[emptySlot] = snapshot;
    }
    stopCamera();
    drawPhoto();

    if (allPhotosReady()) {
      setStatus(`Semua ${photoSlots.length} foto siap! Tambahkan hiasan atau simpan hasilnya ♡`);
    } else {
      setStatus(`${filledPhotoCount()} dari ${photoSlots.length} foto masuk. Buka kamera lagi atau unggah foto berikutnya.`);
    }
  }, 700);
}

uploadButton.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", (event) => {
  loadPhotos(event.target.files);
  event.target.value = "";
});

cameraButton.addEventListener("click", () => {
  if (cameraStream) {
    stopCamera();
    if (hasPhotos()) drawPhoto();
    else emptyState.style.display = "flex";
    setStatus(hasPhotos() ? `${filledPhotoCount()} dari ${photoSlots.length} foto sudah siap.` : "Kamera ditutup.");
    return;
  }
  openCamera();
});

captureButton.addEventListener("click", capturePhoto);

document.querySelectorAll(".layout-choice").forEach((button) => {
  button.addEventListener("click", () => updateLayout(button.dataset.layout));
});

document.querySelectorAll(".frame-choice").forEach((button) => {
  button.addEventListener("click", () => {
    selectedFrame = button.dataset.frame;
    document.querySelectorAll(".frame-choice").forEach((choice) => {
      const selected = choice === button;
      choice.classList.toggle("selected", selected);
      choice.setAttribute("aria-pressed", String(selected));
    });
    drawPhoto();
  });
});

captionInput.addEventListener("input", drawPhoto);
captionColor.addEventListener("input", drawPhoto);

document.querySelectorAll(".sticker-choice").forEach((button) => {
  button.addEventListener("click", () => {
    if (cameraStream) {
      setStatus("Selesaikan jepretan dulu untuk menempelkan stiker.");
      return;
    }
    const deselectSticker = selectedSticker === button.dataset.sticker;
    selectedSticker = deselectSticker ? null : button.dataset.sticker;
    canvas.classList.toggle("placing-sticker", Boolean(selectedSticker));
    document.querySelectorAll(".sticker-choice").forEach((choice) => {
      choice.classList.toggle("active", !deselectSticker && choice === button);
    });
    if (deselectSticker) {
      photoEditHint.textContent = activeCropIndex >= 0
        ? `Seret foto ${activeCropIndex + 1} di dalam kotaknya untuk mengatur posisi.`
        : "Seret foto di dalam kotaknya untuk mengatur posisi.";
      setStatus("Mode geser foto aktif. Seret foto di dalam kotaknya untuk mengatur posisi.");
    } else {
      photoEditHint.textContent = "Stiker dipilih. Ketuk kolase untuk menempelkan; pilih stiker ini lagi untuk menggeser foto.";
      if (!hasPhotos()) setStatus("Pilih atau ambil foto dulu, lalu ketuk posisi stiker di kolase.");
      else setStatus("Sekarang ketuk bagian kolase tempat stikermu mau ditempel ✨");
    }
  });
});

function photoAtPointer(event) {
  const bounds = canvas.getBoundingClientRect();
  const x = ((event.clientX - bounds.left) / bounds.width) * canvas.width;
  const y = ((event.clientY - bounds.top) / bounds.height) * canvas.height;
  const boxes = photoBoxes(photoLayouts[selectedLayout]);
  return boxes.findIndex((box, index) => (
    photoSlots[index] && x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height
  ));
}

canvas.addEventListener("pointerdown", (event) => {
  if (!hasPhotos() || cameraStream || selectedSticker) return;
  const photoIndex = photoAtPointer(event);
  if (photoIndex < 0) return;

  activeCropIndex = photoIndex;
  updateCropControls();
  photoEditHint.textContent = `Foto ${photoIndex + 1} dipilih. Seret untuk menggeser atau gunakan slider untuk zoom.`;
  cropDrag = { pointerId: event.pointerId, photoIndex, lastX: event.clientX, lastY: event.clientY, moved: false };
  canvas.classList.add("dragging");
  if (event.isTrusted && canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
  event.preventDefault();
});

canvas.addEventListener("pointermove", (event) => {
  if (!cropDrag || cropDrag.pointerId !== event.pointerId) return;
  const photo = photoSlots[cropDrag.photoIndex];
  const box = photoBoxes(photoLayouts[selectedLayout])[cropDrag.photoIndex];
  const sourceWidth = photo.videoWidth || photo.naturalWidth || photo.width;
  const sourceHeight = photo.videoHeight || photo.naturalHeight || photo.height;
  const bounds = canvas.getBoundingClientRect();
  const scale = Math.max(box.width / sourceWidth, box.height / sourceHeight) * (photo._zoom || 1);
  const overflowX = sourceWidth * scale - box.width;
  const overflowY = sourceHeight * scale - box.height;
  const deltaX = (event.clientX - cropDrag.lastX) * canvas.width / bounds.width;
  const deltaY = (event.clientY - cropDrag.lastY) * canvas.height / bounds.height;
  const pan = photo._pan || { x: 0, y: 0 };
  const oldX = pan.x;
  const oldY = pan.y;

  if (overflowX > 0) pan.x = Math.max(-1, Math.min(1, pan.x - 2 * deltaX / overflowX));
  if (overflowY > 0) pan.y = Math.max(-1, Math.min(1, pan.y - 2 * deltaY / overflowY));
  photo._pan = pan;
  cropDrag.moved = cropDrag.moved || pan.x !== oldX || pan.y !== oldY;
  cropDrag.lastX = event.clientX;
  cropDrag.lastY = event.clientY;

  if (pan.x !== oldX || pan.y !== oldY) drawPhoto();
});

function finishCropDrag(event) {
  if (!cropDrag || cropDrag.pointerId !== event.pointerId) return;
  const { photoIndex, moved } = cropDrag;
  cropDrag = null;
  canvas.classList.remove("dragging");
  if (canvas.hasPointerCapture && canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }
  setStatus(moved
    ? `Posisi foto ${photoIndex + 1} sudah disesuaikan.`
    : `Foto ${photoIndex + 1} dipilih. Seret atau gunakan slider untuk zoom.`);
}

canvas.addEventListener("pointerup", finishCropDrag);
canvas.addEventListener("pointercancel", finishCropDrag);

canvas.addEventListener("click", (event) => {
  if (!selectedSticker || !hasPhotos() || cameraStream) return;
  const bounds = canvas.getBoundingClientRect();
  const x = ((event.clientX - bounds.left) / bounds.width) * canvas.width;
  const y = ((event.clientY - bounds.top) / bounds.height) * canvas.height;
  const colors = { "♡": "#fff3f7", "✿": "#ffe0a7", "✦": "#fff1a8", "☁": "#f2fbff", "★": "#ffe38b" };
  stickers.push({ icon: selectedSticker, x, y, color: colors[selectedSticker] || "#fff" });
  drawPhoto();
  setStatus("Stikernya sudah menempel! Pilih lagi kalau mau tambah ♡");
});

resetCropButton.addEventListener("click", () => {
  if (activeCropIndex < 0 || !photoSlots[activeCropIndex]) return;
  photoSlots[activeCropIndex]._pan = { x: 0, y: 0 };
  photoSlots[activeCropIndex]._zoom = 1;
  drawPhoto();
  setStatus(`Posisi dan zoom foto ${activeCropIndex + 1} diatur ulang.`);
});

photoZoomSlider.addEventListener("input", () => {
  if (activeCropIndex < 0 || !photoSlots[activeCropIndex]) return;
  photoSlots[activeCropIndex]._zoom = Number(photoZoomSlider.value) / 100;
  drawPhoto();
});

photoZoomSlider.addEventListener("change", () => {
  if (activeCropIndex < 0 || !photoSlots[activeCropIndex]) return;
  setStatus(`Zoom foto ${activeCropIndex + 1} disesuaikan ke ${photoZoomSlider.value}%.`);
});

document.querySelector("#clear-stickers").addEventListener("click", () => {
  stickers = [];
  drawPhoto();
  setStatus("Stiker dihapus. Yuk hias lagi kalau mau!");
});

downloadButton.addEventListener("click", () => {
  if (!allPhotosReady()) return;
  drawPhoto();
  canvas.toBlob((blob) => {
    if (!blob) {
      setStatus("Fotomu belum bisa disimpan. Coba sekali lagi, ya.");
      return;
    }
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = "fotobox-gemas.png";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    setStatus("Yeay! Fotomu sudah tersimpan di perangkat ♡");
  }, "image/png");
});

document.querySelector("#donate-button").addEventListener("click", () => {
  donateDialog.showModal();
});

document.querySelector("#close-donate-dialog").addEventListener("click", () => {
  donateDialog.close();
});

donateDialog.addEventListener("click", (event) => {
  if (event.target === donateDialog) donateDialog.close();
});

document.querySelectorAll(".layout-choice").forEach((button) => {
  button.setAttribute("aria-pressed", String(button.dataset.layout === selectedLayout));
});
setCanvasLayout();

window.addEventListener("community-backend-ready", () => {
  postButton.disabled = !allPhotosReady();
});

const installButton = document.querySelector("#install-button");
const installButtonLabel = document.querySelector("#install-button-label");
const installDialog = document.querySelector("#install-dialog");
let deferredInstallPrompt = null;

function markAppInstalled() {
  installButton.disabled = true;
  installButtonLabel.textContent = "Terpasang";
  installButton.setAttribute("aria-label", "Aplikasi fotobox sudah terpasang");
}

if (window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true) {
  markAppInstalled();
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
});

installButton.addEventListener("click", async () => {
  if (!deferredInstallPrompt) {
    installDialog.showModal();
    return;
  }

  const promptEvent = deferredInstallPrompt;
  deferredInstallPrompt = null;
  await promptEvent.prompt();
  const { outcome } = await promptEvent.userChoice;
  if (outcome === "accepted") markAppInstalled();
});

window.addEventListener("appinstalled", markAppInstalled);

document.querySelector("#close-install-dialog").addEventListener("click", () => {
  installDialog.close();
});

installDialog.addEventListener("click", (event) => {
  if (event.target === installDialog) installDialog.close();
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch((error) => {
      console.error("Service worker registration failed:", error);
    });
  });
}
