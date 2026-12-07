const canvas = document.querySelector("#photo-canvas");
const context = canvas.getContext("2d");
const video = document.querySelector("#camera-video");
const emptyState = document.querySelector("#empty-state");
const fileInput = document.querySelector("#file-input");
const uploadButton = document.querySelector("#upload-button");
const cameraButton = document.querySelector("#camera-button");
const cameraButtonLabel = document.querySelector("#camera-button-label");
const captureButton = document.querySelector("#capture-button");
const downloadButton = document.querySelector("#download-button");
const statusMessage = document.querySelector("#status-message");
const captionInput = document.querySelector("#caption-input");
const captionColor = document.querySelector("#caption-color");
const countdown = document.querySelector("#camera-countdown");
const donateDialog = document.querySelector("#donate-dialog");

const frameStyles = {
  cherry: { color: "#f6b8c2", accent: "#fff2e8", ink: "#743f52", label: "cutie patootie" },
  dream: { color: "#d8c9f0", accent: "#fffaf1", ink: "#66517c", label: "cloud nine" },
  matcha: { color: "#c5dfc7", accent: "#fff8df", ink: "#456957", label: "little moments" },
  film: { color: "#f3d9a5", accent: "#fff9e9", ink: "#665135", label: "the good stuff" },
};

let sourceImage = null;
let cameraStream = null;
let selectedFrame = "cherry";
let selectedSticker = null;
let stickers = [];
let countdownTimer = null;

function setStatus(message) {
  statusMessage.textContent = message;
}

function drawPhoto() {
  if (!sourceImage) return;

  const frame = frameStyles[selectedFrame];
  const width = canvas.width;
  const height = canvas.height;
  const frameHeight = 178;
  const imageHeight = height - frameHeight;
  const sourceWidth = sourceImage.videoWidth || sourceImage.naturalWidth || sourceImage.width;
  const sourceHeight = sourceImage.videoHeight || sourceImage.naturalHeight || sourceImage.height;
  const scale = Math.max(width / sourceWidth, imageHeight / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;

  context.clearRect(0, 0, width, height);
  context.fillStyle = frame.color;
  context.fillRect(0, 0, width, height);
  context.save();
  context.beginPath();
  context.rect(0, 0, width, imageHeight);
  context.clip();
  context.drawImage(sourceImage, (width - drawWidth) / 2, (imageHeight - drawHeight) / 2, drawWidth, drawHeight);
  context.restore();

  drawFrame(frame, width, height, imageHeight);
  drawCaption(frame, width, height);
  drawStickers();
  canvas.style.display = "block";
  video.style.display = "none";
  emptyState.style.display = "none";
  downloadButton.disabled = false;
}

function drawFrame(frame, width, height, imageHeight) {
  context.fillStyle = frame.color;
  context.fillRect(0, imageHeight, width, height - imageHeight);

  context.fillStyle = frame.accent;
  context.beginPath();
  context.arc(57, imageHeight + 55, 15, 0, Math.PI * 2);
  context.arc(width - 62, imageHeight + 49, 8, 0, Math.PI * 2);
  context.fill();

  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = frame.ink;
  context.font = "800 27px 'Nunito', 'Trebuchet MS', sans-serif";
  context.fillText(frame.label, width / 2, imageHeight + 45, width - 190);
  context.fillStyle = frame.ink;
  context.globalAlpha = 0.72;
  context.font = "700 17px 'DM Sans', sans-serif";
  context.fillText("✿  PHOTOBOOTH  ✿", width / 2, imageHeight + 82, width - 140);
  context.globalAlpha = 1;
}

function drawCaption(frame, width, height) {
  const caption = captionInput.value.trim();
  if (!caption) return;
  context.save();
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = captionColor.value || frame.ink;
  context.font = "700 23px 'Nunito', 'Trebuchet MS', sans-serif";
  context.shadowColor = "rgba(255,255,255,.85)";
  context.shadowBlur = 7;
  context.fillText(caption, width / 2, height - 31, width - 70);
  context.restore();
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

function stopCamera() {
  if (countdownTimer) {
    window.clearInterval(countdownTimer);
    countdownTimer = null;
  }
  countdown.style.display = "none";
  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
  }
  video.srcObject = null;
  video.style.display = "none";
  captureButton.disabled = true;
  cameraButtonLabel.textContent = "Buka kamera";
}

function clearSourceImage() {
  if (sourceImage && sourceImage._objectUrl) URL.revokeObjectURL(sourceImage._objectUrl);
  sourceImage = null;
}

async function openCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    setStatus("Kamera perlu koneksi aman (HTTPS). Kamu tetap bisa unggah foto, ya!");
    return;
  }

  cameraButton.disabled = true;
  uploadButton.disabled = true;
  stopCamera();
  setStatus("Meminta izin kamera...");
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1600 } },
    });
    clearSourceImage();
    canvas.style.display = "none";
    emptyState.style.display = "none";
    downloadButton.disabled = true;
    cameraStream = stream;
    video.srcObject = cameraStream;
    video.style.display = "block";
    captureButton.disabled = false;
    cameraButtonLabel.textContent = "Tutup kamera";
    setStatus("Kamera siap! Senyum dulu, lalu jepret ✨");
  } catch (error) {
    stopCamera();
    if (sourceImage) {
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

function loadImage(file) {
  if (!file || !file.type.startsWith("image/")) {
    setStatus("Pilih berkas gambar (JPG, PNG, atau format gambar lain), ya.");
    return;
  }

  const imageUrl = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    if (sourceImage && sourceImage._objectUrl) URL.revokeObjectURL(sourceImage._objectUrl);
    stopCamera();
    image._objectUrl = imageUrl;
    sourceImage = image;
    stickers = [];
    selectedSticker = null;
    document.querySelectorAll(".sticker-choice").forEach((button) => button.classList.remove("active"));
    drawPhoto();
    setStatus("Fotonya sudah siap! Sekarang hias sesukamu ♡");
  };
  image.onerror = () => {
    URL.revokeObjectURL(imageUrl);
    setStatus("Foto ini belum bisa dibuka. Coba pilih gambar yang lain.");
  };
  image.src = imageUrl;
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
    const snapshot = document.createElement("canvas");
    snapshot.width = video.videoWidth;
    snapshot.height = video.videoHeight;
    snapshot.getContext("2d").drawImage(video, 0, 0, snapshot.width, snapshot.height);
    sourceImage = snapshot;
    stopCamera();
    drawPhoto();
    setStatus("Cek hasil fotomu! Masih bisa dihias lagi, lho ♡");
  }, 700);
}

uploadButton.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", (event) => {
  loadImage(event.target.files[0]);
  event.target.value = "";
});

cameraButton.addEventListener("click", () => {
  if (cameraStream) {
    stopCamera();
    emptyState.style.display = "flex";
    setStatus("Kamera ditutup. Foto yang sudah jadi tetap aman.");
    return;
  }
  openCamera();
});

captureButton.addEventListener("click", capturePhoto);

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
    selectedSticker = button.dataset.sticker;
    document.querySelectorAll(".sticker-choice").forEach((choice) => {
      choice.classList.toggle("active", choice === button);
    });
    if (!sourceImage) setStatus("Pilih atau ambil foto dulu, lalu ketuk posisi stiker di fotomu.");
    else setStatus("Sekarang ketuk bagian foto tempat stikermu mau ditempel ✨");
  });
});

canvas.addEventListener("click", (event) => {
  if (!selectedSticker || !sourceImage) return;
  const bounds = canvas.getBoundingClientRect();
  const x = ((event.clientX - bounds.left) / bounds.width) * canvas.width;
  const y = ((event.clientY - bounds.top) / bounds.height) * canvas.height;
  const colors = { "♡": "#fff3f7", "✿": "#ffe0a7", "✦": "#fff1a8", "☁": "#f2fbff", "★": "#ffe38b" };
  stickers.push({ icon: selectedSticker, x, y, color: colors[selectedSticker] || "#fff" });
  drawPhoto();
  setStatus("Stikernya sudah menempel! Pilih lagi kalau mau tambah ♡");
});

document.querySelector("#clear-stickers").addEventListener("click", () => {
  stickers = [];
  drawPhoto();
  setStatus("Stiker dihapus. Yuk hias lagi kalau mau!");
});

downloadButton.addEventListener("click", () => {
  if (!sourceImage) return;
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
