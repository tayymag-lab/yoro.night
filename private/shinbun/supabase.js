/* ==========================================
   YŌRŌ SHINBUN — 夜報
   CONEXIÓN CON SUPABASE
   ========================================== */

const SHINBUN_SUPABASE_URL =
    "https://wzhdxfzsgiyxhqshojtj.supabase.co";

const SHINBUN_SUPABASE_KEY =
    "sb_publishable_MfKVcVjF6cmiG-l46kAALg_1JVhJ2RT";


window.shinbunDB = window.supabase.createClient(

    SHINBUN_SUPABASE_URL,

    SHINBUN_SUPABASE_KEY

);
