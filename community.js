import {
  hasSupabaseConfig,
  hasTurnstileSiteKey,
  supabasePublishableKey,
  supabaseUrl,
  turnstileSiteKey,
} from "./supabase-config.js";

const supabaseSdkUrl = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm";
const storageBucket = "community-photos";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const feed = document.querySelector("#community-feed");
const albumStatus = document.querySelector("#community-status");
const albumCount = document.querySelector("#community-count");
const postButton = document.querySelector("#post-photo-button");
const postDialog = document.querySelector("#post-dialog");
const postPreview = document.querySelector("#post-preview");
const postForm = document.querySelector("#community-post-form");
const displayNameInput = document.querySelector("#post-display-name");
const consentInput = document.querySelector("#post-consent");
const postFormStatus = document.querySelector("#post-form-status");
const submitPostButton = document.querySelector("#confirm-post-button");
const captchaContainer = document.querySelector("#community-captcha");
const photoCanvas = document.querySelector("#photo-canvas");

let supabase;
let currentUser = null;
let latestPosts = [];
let captchaToken = null;
let captchaWidgetId = null;
let captchaScriptPromise;

postButton.dataset.backendReady = "false";
postButton.disabled = true;
submitPostButton.disabled = true;

function setAlbumStatus(message, visible = true) {
  albumStatus.textContent = message;
  albumStatus.hidden = !visible;
}

function setPostFormStatus(message) {
  postFormStatus.textContent = message;
}

function updateSubmitButton() {
  submitPostButton.disabled = !currentUser && !captchaToken;
}

function validStoragePath(value) {
  if (typeof value !== "string") return false;
  const [ownerId, filename, ...extraParts] = value.split("/");
  return extraParts.length === 0
    && uuidPattern.test(ownerId)
    && uuidPattern.test(filename?.replace(/\.jpg$/, ""));
}

function renderPosts() {
  feed.replaceChildren();
  albumCount.textContent = `${latestPosts.length} kenangan`;

  if (!latestPosts.length) {
    setAlbumStatus("Belum ada yang berbagi. Kamu bisa jadi yang pertama! ♡");
    return;
  }

  setAlbumStatus("", false);
  latestPosts.forEach((post) => {
    const card = document.createElement("article");
    card.className = "community-card";

    const image = document.createElement("img");
    const { data: imageData } = supabase.storage
      .from(storageBucket)
      .getPublicUrl(post.storage_path);
    image.src = imageData.publicUrl;
    image.alt = `Foto kolase dari ${post.display_name}`;
    image.loading = "lazy";
    image.decoding = "async";
    image.referrerPolicy = "no-referrer";
    card.append(image);

    const caption = document.createElement("div");
    caption.className = "community-card-caption";
    const name = document.createElement("div");
    name.className = "community-card-name";
    name.textContent = post.display_name;
    caption.append(name);

    if (post.created_at) {
      const createdAt = new Date(post.created_at);
      if (!Number.isNaN(createdAt.getTime())) {
        const time = document.createElement("time");
        time.className = "community-card-date";
        time.dateTime = createdAt.toISOString();
        time.textContent = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(createdAt);
        caption.append(time);
      }
    }

    if (currentUser && post.owner_id === currentUser.id) {
      const deleteButton = document.createElement("button");
      deleteButton.className = "community-delete-button";
      deleteButton.type = "button";
      deleteButton.textContent = "Hapus postingan";
      deleteButton.addEventListener("click", async () => {
        if (!window.confirm("Hapus foto ini dari album publik?")) return;
        deleteButton.disabled = true;
        try {
          const { data: deletedPosts, error: deleteError } = await supabase
            .from("community_posts")
            .delete()
            .eq("id", post.id)
            .eq("owner_id", currentUser.id)
            .select("id");
          if (deleteError) throw deleteError;
          if (!deletedPosts?.length) throw new Error("Postingan tidak ditemukan atau bukan milikmu.");

          const { error: storageError } = await supabase.storage
            .from(storageBucket)
            .remove([post.storage_path]);
          await loadPosts().catch((error) => console.error("Could not refresh community posts:", error));
          if (storageError) {
            console.error("Post removed but its image could not be deleted:", storageError);
            setAlbumStatus("Postingan dihapus, tetapi file fotonya perlu dibersihkan oleh pemilik situs.", true);
          } else {
            setAlbumStatus("Postinganmu sudah dihapus dari album.", true);
          }
        } catch (error) {
          console.error("Could not remove community post:", error);
          setAlbumStatus("Postingan belum bisa dihapus. Coba lagi sebentar.", true);
          deleteButton.disabled = false;
        }
      });
      caption.append(deleteButton);
    }

    card.append(caption);
    feed.append(card);
  });
}

async function loadPosts() {
  const { data, error } = await supabase
    .from("community_posts")
    .select("id, display_name, storage_path, owner_id, created_at")
    .order("created_at", { ascending: false })
    .limit(24);
  if (error) throw error;

  latestPosts = data.filter((post) => (
    typeof post.display_name === "string"
    && post.display_name.trim().length > 0
    && post.display_name.length <= 24
    && uuidPattern.test(post.id)
    && uuidPattern.test(post.owner_id)
    && validStoragePath(post.storage_path)
  ));
  renderPosts();
}

function loadTurnstileScript() {
  if (window.turnstile) return Promise.resolve();
  if (captchaScriptPromise) return captchaScriptPromise;

  captchaScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error("Verifikasi anti-spam belum bisa dimuat."));
    document.head.append(script);
  });
  return captchaScriptPromise;
}

async function prepareCaptcha() {
  if (!hasTurnstileSiteKey) {
    throw new Error("Verifikasi anti-spam belum dikonfigurasi.");
  }

  captchaContainer.hidden = false;
  await loadTurnstileScript();

  const callbacks = {
    sitekey: turnstileSiteKey,
    callback(token) {
      captchaToken = token;
      setPostFormStatus("");
      updateSubmitButton();
    },
    "expired-callback"() {
      captchaToken = null;
      setPostFormStatus("Verifikasi kedaluwarsa. Selesaikan lagi sebelum posting.");
      updateSubmitButton();
    },
    "error-callback"() {
      captchaToken = null;
      setPostFormStatus("Verifikasi gagal dimuat. Periksa koneksi lalu coba lagi.");
      updateSubmitButton();
    },
  };

  if (captchaWidgetId === null) {
    captchaWidgetId = window.turnstile.render(captchaContainer, callbacks);
  } else {
    captchaToken = null;
    window.turnstile.reset(captchaWidgetId);
    updateSubmitButton();
  }
}

async function getCurrentOrAnonymousUser() {
  if (currentUser) return currentUser;
  if (!captchaToken) throw new Error("Selesaikan verifikasi anti-spam terlebih dahulu.");

  const token = captchaToken;
  captchaToken = null;
  updateSubmitButton();
  const { data, error } = await supabase.auth.signInAnonymously({
    options: { captchaToken: token },
  });
  if (error) {
    if (captchaWidgetId !== null) window.turnstile.reset(captchaWidgetId);
    throw error;
  }
  if (!data.user) throw new Error("Akun tamu belum bisa dibuat. Coba lagi sebentar.");

  currentUser = data.user;
  captchaToken = null;
  captchaContainer.hidden = true;
  updateSubmitButton();
  if (captchaWidgetId !== null) window.turnstile.reset(captchaWidgetId);
  return currentUser;
}

async function submitPost(event) {
  event.preventDefault();
  if (!postForm.reportValidity()) return;

  const displayName = displayNameInput.value.trim();
  if (!displayName || displayName.length > 24 || !consentInput.checked) return;

  submitPostButton.disabled = true;
  setPostFormStatus("Menyiapkan foto untuk album publik…");
  let uploadedPath = null;

  try {
    const imageBlob = await new Promise((resolve) => photoCanvas.toBlob(resolve, "image/jpeg", 0.88));
    if (!imageBlob) throw new Error("Hasil foto tidak bisa disiapkan.");
    if (imageBlob.size >= 3 * 1024 * 1024) {
      throw new Error("Ukuran foto terlalu besar. Coba sederhanakan bingkai atau foto.");
    }

    const user = await getCurrentOrAnonymousUser();
    const postId = crypto.randomUUID();
    uploadedPath = `${user.id}/${postId}.jpg`;

    setPostFormStatus("Mengunggah foto dan mem-posting…");
    const { error: uploadError } = await supabase.storage
      .from(storageBucket)
      .upload(uploadedPath, imageBlob, {
        contentType: "image/jpeg",
        cacheControl: "3600",
        upsert: false,
      });
    if (uploadError) throw uploadError;

    const { error: insertError } = await supabase.from("community_posts").insert({
      id: postId,
      display_name: displayName,
      storage_path: uploadedPath,
      owner_id: user.id,
    });
    if (insertError) throw insertError;

    uploadedPath = null;
    await loadPosts().catch((error) => console.error("Could not refresh community posts:", error));
    postDialog.close();
    postForm.reset();
    setPostFormStatus("");
    setAlbumStatus("Yeay! Postinganmu sekarang ada di album bersama ♡", true);
    document.querySelector("#community-album").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    console.error("Could not publish community photo:", error);
    if (uploadedPath) {
      const { error: cleanupError } = await supabase.storage.from(storageBucket).remove([uploadedPath]);
      if (cleanupError) console.error("Could not clean up the unlisted uploaded photo:", cleanupError);
    }
    setPostFormStatus(error.message || "Posting gagal. Periksa koneksi dan pengaturan album, lalu coba lagi.");
  } finally {
    updateSubmitButton();
  }
}

postButton.addEventListener("click", async () => {
  try {
    postPreview.src = photoCanvas.toDataURL("image/png");
    consentInput.checked = false;
    captchaToken = null;
    setPostFormStatus("");
    updateSubmitButton();
    postDialog.showModal();
    if (!currentUser) await prepareCaptcha();
    else captchaContainer.hidden = true;
  } catch (error) {
    console.error("Could not prepare community post:", error);
    setPostFormStatus(error.message || "Pratinjau atau verifikasi belum bisa disiapkan. Coba lagi.");
  }
});

document.querySelector("#close-post-dialog").addEventListener("click", () => {
  postDialog.close();
});

postDialog.addEventListener("click", (event) => {
  if (event.target === postDialog) postDialog.close();
});

postForm.addEventListener("submit", submitPost);

async function initializeCommunity() {
  albumCount.textContent = "album publik";

  if (!hasSupabaseConfig) {
    setAlbumStatus("Album publik belum dihubungkan. Pemilik situs perlu menyiapkan Supabase.");
    return;
  }

  try {
    const { createClient } = await import(supabaseSdkUrl);
    supabase = createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });

    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    currentUser = sessionData.session?.user || null;
    updateSubmitButton();

    supabase.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null;
      updateSubmitButton();
      renderPosts();
    });

    await loadPosts();
    if (!hasTurnstileSiteKey) {
      setAlbumStatus("Album bisa dilihat, tetapi posting belum aktif sampai Turnstile dikonfigurasi.");
      return;
    }

    postButton.dataset.backendReady = "true";
    window.dispatchEvent(new Event("community-backend-ready"));
    supabase
      .channel("community-posts-feed")
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "community_posts",
      }, () => {
        void loadPosts().catch((error) => {
          console.error("Could not refresh community posts:", error);
          setAlbumStatus("Album belum bisa diperbarui. Periksa koneksi lalu muat ulang halaman.");
        });
      })
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.error("Supabase realtime connection failed:", status);
        }
      });
  } catch (error) {
    console.error("Could not initialize community album:", error);
    postButton.dataset.backendReady = "false";
    postButton.disabled = true;
    setAlbumStatus("Album bersama belum bisa dihubungkan. Periksa konfigurasi Supabase dan aturan akses.");
  }
}

void initializeCommunity();
