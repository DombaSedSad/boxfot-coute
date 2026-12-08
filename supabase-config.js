export const supabaseUrl = "GANTI_SUPABASE_URL";
export const supabasePublishableKey = "GANTI_SUPABASE_PUBLISHABLE_KEY";
export const turnstileSiteKey = "GANTI_TURNSTILE_SITE_KEY";

const isPlaceholder = (value) => !value || value.startsWith("GANTI_");

export const hasSupabaseConfig = !isPlaceholder(supabaseUrl)
  && !isPlaceholder(supabasePublishableKey);

export const hasTurnstileSiteKey = !isPlaceholder(turnstileSiteKey);
