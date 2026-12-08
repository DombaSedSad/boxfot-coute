export const supabaseUrl = "https://gyyrqknguhlhpscsgcyf.supabase.co";
export const supabasePublishableKey = "sb_publishable_JfW12DAQyvv1W-OjA-Uc9w_rNvcNYBJ";
export const turnstileSiteKey = "0x4AAAAAAGlgDjt5r19ghUTq";

const isPlaceholder = (value) => !value || value.startsWith("GANTI_");

export const hasSupabaseConfig = !isPlaceholder(supabaseUrl)
  && !isPlaceholder(supabasePublishableKey);

export const hasTurnstileSiteKey = !isPlaceholder(turnstileSiteKey);
