/* ==========================================
   YŌRŌ SHINBUN — 編集局
   SISTEMA DE ADMINISTRACIÓN EDITORIAL
   ========================================== */

document.addEventListener("DOMContentLoaded", async () => {

    const db = [
        window.supabaseClient,
        window.shinbunSupabase,
        window.sb,
        window.supabase
    ].find(client =>
        client &&
        typeof client.from === "function" &&
        client.auth
    ) || (
        typeof supabaseClient !== "undefined"
            ? supabaseClient
            : null
    );

    const $ = id => document.getElementById(id);

    let articles = [];
    let editor = null;
    let messageTimer;

    function notify(text, type = "success") {

        $("message").textContent = text;
        $("message").className = type;

        clearTimeout(messageTimer);

        messageTimer = setTimeout(() => {
            $("message").textContent = "";
        }, 6000);
    }

    if (!db) {
        notify("No se encontró la conexión con Supabase.", "error");
        return;
    }

    const roles = {
        owner: "Owner",
        co_owner: "C-owner",
        admin: "Administrador"
    };

    const statuses = {
        draft: "Borrador",
        published: "Publicado",
        scheduled: "Programado",
        archived: "Archivado"
    };

    const categories = {
        noticias: "Noticias",
        personajes: "Personajes",
        agenda: "Agenda",
        avisos: "Avisos",
        rumores: "Rumores"
    };

    /* ======================================
       AUTENTICACIÓN
       ====================================== */

    async function verifySession() {

        $("editorPanel").hidden = true;
        $("loginPanel").hidden = false;

        const { data, error } = await db.auth.getUser();

        if (error || !data.user) return;

        const result = await db
            .from("shinbun_editors")
            .select("*")
            .eq("user_id", data.user.id)
            .eq("active", true)
            .maybeSingle();

        if (result.error) {
            notify(result.error.message, "error");
            return;
        }

        if (!result.data || !roles[result.data.role]) {

            await db.auth.signOut();

            notify(
                "No tenés autorización para acceder a Redacción.",
                "error"
            );

            return;
        }

        editor = result.data;

        $("editorName").textContent = editor.name;
        $("editorRole").textContent = roles[editor.role];

        $("loginPanel").hidden = true;
        $("editorPanel").hidden = false;

        await loadArticles();
    }

    $("loginForm").addEventListener("submit", async event => {

        event.preventDefault();

        const email = $("email").value.trim();
        const password = $("password").value;

        const button = event.target.querySelector(
            'button[type="submit"]'
        );

        button.disabled = true;

        try {

            const { error } = await db.auth.signInWithPassword({
                email,
                password
            });

            if (error) {
                notify("No se pudo iniciar sesión: " + error.message, "error");
                return;
            }

            $("password").value = "";

            await verifySession();

        } finally {

            button.disabled = false;

        }
    });

    $("logoutButton")?.addEventListener("click", async () => {

        const { error } = await db.auth.signOut();

        if (error) {
            notify(error.message, "error");
            return;
        }

        editor = null;
        articles = [];

        $("articlesList").replaceChildren();
        $("editorPanel").hidden = true;
        $("loginPanel").hidden = false;

        resetForm();

        notify("Sesión cerrada.");
    });

    /* ======================================
       CARGAR PUBLICACIONES
       ====================================== */

    async function loadArticles() {

        const { data, error } = await db
            .from("shinbun_articles")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) {
            notify(error.message, "error");
            return;
        }

        articles = data || [];

        updateStats();
        renderArticles();
    }

    function updateStats() {

        const stats = {
            totalArticles: articles.length,
            publishedArticles: articles.filter(
                a => a.status === "published"
            ).length,
            draftArticles: articles.filter(
                a => a.status === "draft"
            ).length,
            archivedArticles: articles.filter(
                a => a.status === "archived"
            ).length,
            scheduledArticles: articles.filter(
                a => a.status === "scheduled"
            ).length
        };

        Object.entries(stats).forEach(([id, value]) => {
            if ($(id)) $(id).textContent = value;
        });
    }

    /* ======================================
       LISTADO EDITORIAL
       ====================================== */

    function renderArticles() {

        const container = $("articlesList");

        const search = (
            $("searchArticles")?.value || ""
        ).toLowerCase();

        const filter = $("filterStatus")?.value || "all";

        const filtered = articles.filter(article => {

            const matchesSearch = article.title
                .toLowerCase()
                .includes(search);

            const matchesStatus =
                !filter ||
                filter === "all" ||
                article.status === filter;

            return matchesSearch && matchesStatus;
        });

        container.replaceChildren();

        if (!filtered.length) {

            const empty = document.createElement("p");

            empty.className = "muted";
            empty.textContent = "No hay publicaciones para mostrar.";

            container.appendChild(empty);

            return;
        }

        filtered.forEach(article => {

            const card = document.createElement("article");
            card.className = "article-card";

            const meta = document.createElement("div");
            meta.className = "article-meta";

            const status = document.createElement("span");

            status.className = "status status-" + article.status;

            status.textContent =
                statuses[article.status] || article.status;

            meta.appendChild(status);

            const category = document.createElement("span");

            category.textContent =
                categories[article.category] || article.category;

            meta.appendChild(category);

            const title = document.createElement("h3");
            title.textContent = article.title;

            const subtitle = document.createElement("p");
            subtitle.textContent = article.subtitle || "";

            const author = document.createElement("p");

            author.textContent =
                "Autor: " + (article.author || "Redacción YŌRŌ");

            const actions = document.createElement("div");
            actions.className = "article-actions";

            function addButton(text, callback, className = "") {

                const button = document.createElement("button");

                button.type = "button";
                button.textContent = text;
                button.className = className;

                button.addEventListener("click", callback);

                actions.appendChild(button);
            }

            addButton("EDITAR", () => editArticle(article.id));

            if (article.status !== "published") {

                addButton("PUBLICAR", () =>
                    changeStatus(article.id, "published")
                );
            }

            if (article.status !== "archived") {

                addButton("ARCHIVAR", () =>
                    changeStatus(article.id, "archived")
                );
            }

            if (article.status !== "draft") {

                addButton("BORRADOR", () =>
                    changeStatus(article.id, "draft")
                );
            }

            addButton(
                "ELIMINAR",
                () => deleteArticle(article.id),
                "delete-button"
            );

            card.append(
                meta,
                title,
                subtitle,
                author,
                actions
            );

            container.appendChild(card);
        });
    }

    $("searchArticles")?.addEventListener(
        "input",
        renderArticles
    );

    $("filterStatus")?.addEventListener(
        "change",
        renderArticles
    );

    /* ======================================
       FORMULARIO EDITORIAL
       ====================================== */

    function showForm() {

        $("articleForm").hidden = false;

        $("articleForm").closest(".panel")
            ?.removeAttribute("hidden");

        $("articleForm").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    function resetForm() {

        $("articleForm").reset();

        $("articleId").value = "";
        $("articleAuthor").value = "Redacción YŌRŌ";
        $("articleStatus").value = "draft";
        $("articleFeatured").checked = false;
    }

    $("newArticle")?.addEventListener("click", () => {

        resetForm();
        showForm();
    });

    $("cancelEdit")?.addEventListener("click", resetForm);

    $("cancelArticle")?.addEventListener("click", resetForm);

    function generateSlug(title) {

        return title
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 90) || "publicacion";
    }

    function localDate(value) {

        if (!value) return "";

        const date = new Date(value);

        date.setMinutes(
            date.getMinutes() - date.getTimezoneOffset()
        );

        return date.toISOString().slice(0, 16);
    }

    function editArticle(id) {

        const article = articles.find(a => a.id === id);

        if (!article) return;

        $("articleId").value = article.id;
        $("articleTitle").value = article.title;
        $("articleSubtitle").value = article.subtitle || "";
        $("articleCategory").value = article.category;
        $("articleRoleType").value = article.role_type;
        $("articleAuthor").value = article.author;
        $("articleContent").value = article.content;
        $("articleImage").value = article.image_url || "";
        $("articleFeatured").checked = article.featured;
        $("articleStatus").value = article.status;
        $("articleDate").value = localDate(article.published_at);

        showForm();
    }

    /* ======================================
       GUARDAR PUBLICACIONES
       ====================================== */

    $("articleForm").addEventListener("submit", async event => {

        event.preventDefault();

        if (!editor) return;

        const id = $("articleId").value;
        const title = $("articleTitle").value.trim();
        const content = $("articleContent").value.trim();
        const status = $("articleStatus").value;
        const date = $("articleDate").value;

        if (!title || !content) {

            notify("Completá el título y el contenido.", "error");

            return;
        }

        if (
            status === "scheduled" &&
            (!date || new Date(date) <= new Date())
        ) {

            notify("Seleccioná una fecha futura.", "error");

            return;
        }

        const previous = articles.find(a => a.id === id);

        let publishedAt = null;

        if (status === "scheduled") {

            publishedAt = new Date(date).toISOString();

        } else if (status === "published") {

            publishedAt =
                previous?.status === "published" &&
                previous.published_at
                    ? previous.published_at
                    : new Date().toISOString();

        } else if (status === "archived") {

            publishedAt = previous?.published_at || null;
        }

        const article = {

            title,
            subtitle: $("articleSubtitle").value.trim() || null,

            slug: previous?.slug ||
                generateSlug(title) + "-" + crypto.randomUUID().slice(0, 8),

            content,
            category: $("articleCategory").value,
            role_type: $("articleRoleType").value,

            author: $("articleAuthor").value.trim() ||
                "Redacción YŌRŌ",

            image_url: $("articleImage").value.trim() || null,
            featured: $("articleFeatured").checked,
            status,
            published_at: publishedAt,
            updated_at: new Date().toISOString()
        };

        const button = event.target.querySelector(
            'button[type="submit"]'
        );

        button.disabled = true;

        try {

            let result;

            if (id) {

                result = await db
                    .from("shinbun_articles")
                    .update(article)
                    .eq("id", id)
                    .select("id")
                    .single();

            } else {

                result = await db
                    .from("shinbun_articles")
                    .insert(article)
                    .select("id")
                    .single();
            }

            if (result.error) {

                notify(result.error.message, "error");

                return;
            }

            notify(
                id
                    ? "Publicación actualizada."
                    : "Publicación creada correctamente."
            );

            resetForm();

            await loadArticles();

        } finally {

            button.disabled = false;
        }
    });

    /* ======================================
       CAMBIAR ESTADO
       ====================================== */

    async function changeStatus(id, status) {

        if (!editor) return;

        const article = articles.find(a => a.id === id);

        if (!article) return;

        const changes = {

            status,
            updated_at: new Date().toISOString()
        };

        if (status === "published") {

            changes.published_at = new Date().toISOString();

        } else if (status === "draft") {

            changes.published_at = null;

        } else if (status === "archived") {

            changes.published_at = article.published_at || null;
        }

        const { error } = await db
            .from("shinbun_articles")
            .update(changes)
            .eq("id", id)
            .select("id")
            .single();

        if (error) {

            notify(error.message, "error");

            return;
        }

        notify("Estado actualizado correctamente.");

        await loadArticles();
    }

    /* ======================================
       ELIMINAR PUBLICACIONES
       ====================================== */

    async function deleteArticle(id) {

        if (!editor) return;

        const article = articles.find(a => a.id === id);

        if (!article) return;

        const confirmed = confirm(
            '¿Eliminar definitivamente "' + article.title + '"?'
        );

        if (!confirmed) return;

        const { error } = await db
            .from("shinbun_articles")
            .delete()
            .eq("id", id)
            .select("id")
            .single();

        if (error) {

            notify(error.message, "error");

            return;
        }

        notify("Publicación eliminada.");

        await loadArticles();
    }

    /* ======================================
       INICIALIZACIÓN
       ====================================== */

    await verifySession();

});
