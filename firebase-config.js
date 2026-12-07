export const firebaseConfig = {
  apiKey: "GANTI_API_KEY",
  authDomain: "GANTI_PROJECT_ID.firebaseapp.com",
  projectId: "GANTI_PROJECT_ID",
  storageBucket: "GANTI_STORAGE_BUCKET",
  messagingSenderId: "GANTI_MESSAGING_SENDER_ID",
  appId: "GANTI_APP_ID",
};

export const recaptchaEnterpriseSiteKey = "GANTI_RECAPTCHA_ENTERPRISE_SITE_KEY";

export const hasFirebaseConfig = Object.values(firebaseConfig).every(
  (value) => value && !value.startsWith("GANTI_"),
);

export const hasRecaptchaEnterpriseKey = recaptchaEnterpriseSiteKey
  && !recaptchaEnterpriseSiteKey.startsWith("GANTI_");
