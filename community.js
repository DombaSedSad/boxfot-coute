import {
  firebaseConfig,
  hasFirebaseConfig,
  hasRecaptchaEnterpriseKey,
  recaptchaEnterpriseSiteKey,
} from "./firebase-config.js";

const firebaseVersion = "10.14.1";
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
const photoCanvas = document.querySelector("#photo-canvas");

let auth;
let database;
let storage;
let currentUser = null;
let latestPosts = [];

postButton.dataset.backendReady = "false";
postButton.disabled = true;

function setAlbumStatus(message, visible = true) {
  albumStatus.textContent = message;
  albumStatus.hidden = !visible;
}

function setPostFormStatus(message) {
  postFormStatus.textContent = message;
}

function renderPosts() {
  feed.replaceChildren();
  albumCount.textContent = `${latestPosts.length} kenangan`;

  if (!latestPosts.length) {
    setAlbumStatus("Belum ada yang berbagi. Kamu bisa jadi yang pertama! ♡");
    return;
  }

  setAlbumStatus("", false);
  latestPosts.forEach(({ id, data }) => {
    const card = document.createElement("article");
    card.className = "community-card";

    const image = document.createElement("img");
    image.src = data.imageUrl;
    image.alt = `Foto kolase dari ${data.displayName}`;
    image.loading = "lazy";
    image.decoding = "async";
    image.referrerPolicy = "no-referrer";
    card.append(image);

    const caption = document.createElement("div");
    caption.className = "community-card-caption";
    const name = document.createElement("div");
    name.className = "community-card-name";
    name.textContent = data.displayName;
    caption.append(name);

    if (data.createdAt && typeof data.createdAt.toDate === "function") {
      const time = document.createElement("time");
      const createdAt = data.createdAt.toDate();
      time.className = "community-card-date";
      time.dateTime = createdAt.toISOString();
      time.textContent = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(createdAt);
      caption.append(time);
    }

    if (currentUser && data.ownerUid === currentUser.uid) {
      const deleteButton = document.createElement("button");
      deleteButton.className = "community-delete-button";
      deleteButton.type = "button";
      deleteButton.textContent = "Hapus postingan";
      deleteButton.addEventListener("click", async () => {
        if (!window.confirm("Hapus foto ini dari album publik?")) return;
        deleteButton.disabled = true;
        try {
          await firestoreSdk.deleteDoc(firestoreSdk.doc(database, "communityPosts", id));
          try {
            await storageSdk.deleteObject(storageSdk.ref(storage, data.storagePath));
            setAlbumStatus("Postinganmu sudah dihapus dari album.", true);
          } catch (error) {
            console.error("Post removed but its image could not be deleted:", error);
            setAlbumStatus("Postingan dihapus, tetapi file fotonya perlu dibersihkan oleh pemilik situs.", true);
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

function validImageUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "firebasestorage.googleapis.com";
  } catch {
    return false;
  }
}

function handlePostSnapshot(snapshot) {
  latestPosts = snapshot.docs
    .map((post) => ({ id: post.id, data: post.data() }))
    .filter(({ data }) => (
      typeof data.displayName === "string"
      && typeof data.storagePath === "string"
      && typeof data.ownerUid === "string"
      && validImageUrl(data.imageUrl)
    ));
  renderPosts();
}

async function submitPost(event) {
  event.preventDefault();
  if (!postForm.reportValidity()) return;

  const displayName = displayNameInput.value.trim();
  if (!displayName || displayName.length > 24 || !consentInput.checked) return;

  submitPostButton.disabled = true;
  setPostFormStatus("Menyiapkan foto untuk album publik…");
  let uploadedImage = null;
  let imageUploaded = false;

  try {
    const imageBlob = await new Promise((resolve) => photoCanvas.toBlob(resolve, "image/jpeg", 0.88));
    if (!imageBlob) throw new Error("Hasil foto tidak bisa disiapkan.");
    if (imageBlob.size >= 3 * 1024 * 1024) throw new Error("Ukuran foto terlalu besar. Coba sederhanakan bingkai atau foto.");

    const user = auth.currentUser || (await authSdk.signInAnonymously(auth)).user;
    currentUser = user;
    const postDocument = firestoreSdk.doc(firestoreSdk.collection(database, "communityPosts"));
    const storagePath = `community/${user.uid}/${postDocument.id}.jpg`;
    uploadedImage = storageSdk.ref(storage, storagePath);

    setPostFormStatus("Mengunggah foto dan mem-posting…");
    await storageSdk.uploadBytes(uploadedImage, imageBlob, {
      contentType: "image/jpeg",
      cacheControl: "public,max-age=3600",
    });
    imageUploaded = true;
    const imageUrl = await storageSdk.getDownloadURL(uploadedImage);

    await firestoreSdk.setDoc(postDocument, {
      displayName,
      imageUrl,
      storagePath,
      ownerUid: user.uid,
      createdAt: firestoreSdk.serverTimestamp(),
    });

    postDialog.close();
    postForm.reset();
    setPostFormStatus("");
    setAlbumStatus("Yeay! Postinganmu sekarang ada di album bersama ♡", true);
    document.querySelector("#community-album").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    console.error("Could not publish community photo:", error);
    if (uploadedImage && imageUploaded) {
      try {
        await storageSdk.deleteObject(uploadedImage);
      } catch (cleanupError) {
        console.error("Could not clean up the unlisted uploaded photo:", cleanupError);
      }
    }
    setPostFormStatus(error.message || "Posting gagal. Periksa koneksi dan pengaturan album, lalu coba lagi.");
  } finally {
    submitPostButton.disabled = false;
  }
}

postButton.addEventListener("click", () => {
  try {
    postPreview.src = photoCanvas.toDataURL("image/png");
    consentInput.checked = false;
    setPostFormStatus("");
    postDialog.showModal();
  } catch (error) {
    console.error("Could not prepare post preview:", error);
    setAlbumStatus("Pratinjau foto belum bisa disiapkan. Coba lagi.", true);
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

  if (!hasFirebaseConfig) {
    setAlbumStatus("Album publik belum dihubungkan. Pemilik situs perlu menyiapkan Firebase.");
    return;
  }

  try {
    const baseUrl = `https://www.gstatic.com/firebasejs/${firebaseVersion}`;
    [appSdk, authSdk, firestoreSdk, storageSdk] = await Promise.all([
      import(`${baseUrl}/firebase-app.js`),
      import(`${baseUrl}/firebase-auth.js`),
      import(`${baseUrl}/firebase-firestore.js`),
      import(`${baseUrl}/firebase-storage.js`),
    ]);

    const firebaseApp = appSdk.initializeApp(firebaseConfig);
    if (hasRecaptchaEnterpriseKey) {
      const appCheckSdk = await import(`${baseUrl}/firebase-app-check.js`);
      appCheckSdk.initializeAppCheck(firebaseApp, {
        provider: new appCheckSdk.ReCaptchaEnterpriseProvider(recaptchaEnterpriseSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
    }

    auth = authSdk.getAuth(firebaseApp);
    database = firestoreSdk.getFirestore(firebaseApp);
    storage = storageSdk.getStorage(firebaseApp);
    authSdk.onAuthStateChanged(auth, (user) => {
      currentUser = user;
      renderPosts();
    });

    const postsQuery = firestoreSdk.query(
      firestoreSdk.collection(database, "communityPosts"),
      firestoreSdk.orderBy("createdAt", "desc"),
      firestoreSdk.limit(24),
    );
    firestoreSdk.onSnapshot(postsQuery, (snapshot) => {
      handlePostSnapshot(snapshot);
      if (hasRecaptchaEnterpriseKey && postButton.dataset.backendReady !== "true") {
        postButton.dataset.backendReady = "true";
        window.dispatchEvent(new Event("community-backend-ready"));
      }
    }, (error) => {
      console.error("Could not load community album:", error);
      postButton.dataset.backendReady = "false";
      postButton.disabled = true;
      setAlbumStatus("Album belum bisa dimuat. Periksa koneksi atau pengaturan Firebase.");
    });

    if (!hasRecaptchaEnterpriseKey) {
      setAlbumStatus("Album publik perlu konfigurasi Firebase App Check sebelum posting bisa dibuka.");
    }
  } catch (error) {
    console.error("Could not initialize community album:", error);
    postButton.dataset.backendReady = "false";
    postButton.disabled = true;
    setAlbumStatus("Album bersama belum bisa dihubungkan. Fotobox tetap bisa dipakai seperti biasa.");
  }
}

let appSdk;
let authSdk;
let firestoreSdk;
let storageSdk;
void initializeCommunity();
