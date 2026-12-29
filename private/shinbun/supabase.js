/* ==========================================
   YŌRŌ SHINBUN — 夜報
   CONEXIÓN CON SUPABASE
   ========================================== */

(function () {

    const SUPABASE_URL =
        "https://wzhdxfzsgiyxhqshojtj.supabase.co";

    const SUPABASE_KEY =
        "sb_publishable_MfKVcVjF6cmiG-l46kAALg_1JVhJ2RT";

    if (!window.supabase) {

        console.error(
            "SHINBUN: La librería Supabase no está cargada."
        );

        return;

    }

    window.shinbunDB = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY
    );

    console.log(
        "SHINBUN: Supabase conectado correctamente."
    );

})();
