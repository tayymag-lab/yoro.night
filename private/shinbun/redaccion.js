
/* ==========================================
   YŌRŌ SHINBUN — 編集局
   SISTEMA DE ADMINISTRACIÓN EDITORIAL
   VERSIÓN 7 — FOTOGRAFÍAS
   ========================================== */

document.addEventListener("DOMContentLoaded", async () => {

    const db = window.shinbunDB;
    const $ = id => document.getElementById(id);

    let articles = [];
    let editor = null;
    let messageTimer;

    let selectedImage = null;
    let previewObjectURL = null;
    let uploadedImageURL = null;
    let savingArticle = false;

    const TIMEZONE = "America/Argentina/Buenos_Aires";

    const IMAGE_BUCKET = "shinbun-images";
    const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

    const IMAGE_TYPES = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp"
    };

    function notify(text, type = "success") {

        $("message").textContent = text;
        $("message").className = type;

        clearTimeout(messageTimer);

        messageTimer = setTimeout(() => {
            $("message").textContent = "";
        }, 6000);
    }

    if (!db) {

        notify(
            "No se encontró la conexión con Supabase.",
            "error"
        );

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
       PERMISOS
       ====================================== */

    function canDelete() {

        return editor &&
            ["owner", "co_owner"].includes(editor.role);
    }

    /* ======================================
       FECHAS Y PROGRAMACIÓN
       ====================================== */

    function getStatus(article) {

        if (
            article.status === "published" &&
            article.published_at &&
            new Date(article.published_at).getTime() > Date.now()
        ) {
            return "scheduled";
        }

        return article.status;
    }

    function localDate(value) {

        if (!value) return "";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return "";

        const parts = new Intl.DateTimeFormat("en-CA", {
            timeZone: TIMEZONE,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23"
        }).formatToParts(date);

        const p = Object.fromEntries(
            parts.map(part => [part.type, part.value])
        );

        return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
    }

    function argentinaDate(value) {

        if (!value) return null;

        const date = new Date(value + ":00-03:00");

        if (Number.isNaN(date.getTime())) return null;

        return date;
    }

    function formatDate(value) {

        if (!value) return "";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return "";

        return new Intl.DateTimeFormat("es-AR", {
            timeZone: TIMEZONE,
            dateStyle: "medium",
            timeStyle: "short"
        }).format(date) + " hs";
    }

    /* ======================================
       SISTEMA DE FOTOGRAFÍAS
       ====================================== */

    function safeImageURL(value) {

        if (!value) return "";

        try {

            const url = new URL(value);

            return url.protocol === "https:"
                ? url.href
                : "";

        } catch {

            return "";
        }
    }

    function releasePreviewURL() {

        if (previewObjectURL) {

            URL.revokeObjectURL(previewObjectURL);

            previewObjectURL = null;
        }
    }

    function hideImagePreview() {

        $("imagePreview").removeAttribute("src");
        $("imagePreviewPanel").hidden = true;
        $("imageFileName").textContent = "";
    }

    function showImagePreview(url, description) {

        $("imagePreview").hidden = false;
        $("imagePreviewPanel").hidden = false;

        $("imageFileName").textContent = description;

        $("imagePreview").src = url;
    }

    function resetImageSelection() {

        releasePreviewURL();

        selectedImage = null;
        uploadedImageURL = null;

        $("articleImageFile").value = "";
        $("articleImage").value = "";

        $("imageUploadProgress").hidden = true;

        hideImagePreview();
    }

    function loadExistingImage(value) {

        resetImageSelection();

        $("articleImage").value = value || "";

        const url = safeImageURL(value);

        if (url) {

            showImagePreview(
                url,
                "Fotografía actual de la publicación."
            );
        }
    }

    $("articleImageFile").addEventListener("change", event => {

        if (savingArticle) return;

        const file = event.target.files[0];

        if (!file) return;

        if (!Object.hasOwn(IMAGE_TYPES, file.type)) {

            notify(
                "Formato no permitido. Utilizá JPG, PNG o WEBP.",
                "error"
            );

            event.target.value = "";

            return;
        }

        if (file.size > MAX_IMAGE_SIZE || file.size === 0) {

            notify(
                "La fotografía debe tener un tamaño válido de hasta 5 MB.",
                "error"
            );

            event.target.value = "";

            return;
        }

        releasePreviewURL();

        selectedImage = file;
        uploadedImageURL = null;

        $("articleImage").value = "";

        previewObjectURL = URL.createObjectURL(file);

        const size = (file.size / 1024 / 1024).toFixed(2);

        showImagePreview(
            previewObjectURL,
            `${file.name} · ${size} MB`
        );
    });

    $("changeImage").addEventListener("click", () => {

        if (savingArticle) return;

        $("articleImageFile").click();
    });

    $("removeImage").addEventListener("click", () => {

        if (savingArticle) return;

        resetImageSelection();

        notify("Fotografía quitada del formulario.");
    });

    $("articleImage").addEventListener("input", () => {

        if (savingArticle) return;

        releasePreviewURL();

        selectedImage = null;
        uploadedImageURL = null;

        $("articleImageFile").value = "";

        const url = safeImageURL(
            $("articleImage").value.trim()
        );

        if (url) {

            showImagePreview(
                url,
                "Fotografía mediante URL externa."
            );

        } else {

            hideImagePreview();
        }
    });

    $("imagePreview").addEventListener("error", () => {

        $("imagePreview").hidden = true;

        $("imageFileName").textContent =
            "No se pudo cargar la vista previa. Revisá la fotografía o su URL.";
    });

    $("imagePreview").addEventListener("load", () => {

        $("imagePreview").hidden = false;
    });

    /* ======================================
       SUBIR FOTOGRAFÍA A SUPABASE
       ====================================== */

    async function uploadArticleImage() {

        if (!selectedImage) {

            const value = $("articleImage").value.trim();

            if (!value) return null;

            const url = safeImageURL(value);

            if (!url) {

                throw new Error(
                    "Ingresá una URL de imagen válida que utilice HTTPS."
                );
            }

            return url;
        }

        // Reutilizar una subida exitosa si falla
        // posteriormente el guardado de la noticia.

        if (uploadedImageURL) {

            return uploadedImageURL;
        }

        const extension = IMAGE_TYPES[selectedImage.type];

        const fileName =
            crypto.randomUUID() + "." + extension;

        const filePath =
            "articles/" + fileName;

        $("imageUploadProgress").hidden = false;

        $("imageUploadText").textContent =
            "Subiendo fotografía a YŌRŌ SHINBUN...";

        try {

            const { error } = await db.storage
                .from(IMAGE_BUCKET)
                .upload(filePath, selectedImage, {
                    cacheControl: "3600",
                    contentType: selectedImage.type,
                    upsert: false
                });

            if (error) {

                throw new Error(
                    "No se pudo subir la fotografía: " +
                    error.message
                );
            }

            const { data } = db.storage
                .from(IMAGE_BUCKET)
                .getPublicUrl(filePath);

            if (!data?.publicUrl) {

                throw new Error(
                    "No se pudo obtener la URL de la fotografía."
                );
            }

            uploadedImageURL = data.publicUrl;

            $("imageUploadText").textContent =
                "Fotografía subida correctamente.";

            return uploadedImageURL;

        } finally {

            $("imageUploadProgress").hidden = true;
        }
    }

    /* ======================================
       BLOQUEO DURANTE EL GUARDADO
       ====================================== */

    function setSaving(value) {

        savingArticle = value;

        $("articleForm")
            .querySelectorAll("input, textarea, select, button")
            .forEach(element => {

                element.disabled = value;
            });

        $("newArticle").disabled = value;
        $("showArticles").disabled = value;
        $("logoutButton").disabled = value;

        const button = $("articleForm")
            .querySelector('button[type="submit"]');

        button.textContent = value
            ? "GUARDANDO PUBLICACIÓN..."
            : "GUARDAR PUBLICACIÓN";
    }

    /* ======================================
       AUTENTICACIÓN
       ====================================== */

    async function verifySession() {

        $("editorPanel").hidden = true;
        $("loginPanel").hidden = false;

        editor = null;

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

        if (
            !result.data ||
            !Object.hasOwn(roles, result.data.role)
        ) {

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

        resetForm();
        showArticles();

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

                notify(
                    "No se pudo iniciar sesión: " + error.message,
                    "error"
                );

                return;
            }

            $("password").value = "";

            await verifySession();

        } catch (error) {

            notify(error.message, "error");

        } finally {

            button.disabled = false;
        }
    });

    $("logoutButton").addEventListener("click", async () => {

        if (savingArticle) return;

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
        updateStats();

        notify("Sesión cerrada.");
    });

    /* ======================================
       CARGAR PUBLICACIONES
       ====================================== */

    async function loadArticles() {

        if (!editor) return;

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

            countPublished: articles.filter(
                a => getStatus(a) === "published"
            ).length,

            countDrafts: articles.filter(
                a => getStatus(a) === "draft"
            ).length,

            countScheduled: articles.filter(
                a => getStatus(a) === "scheduled"
            ).length,

            countArchived: articles.filter(
                a => getStatus(a) === "archived"
            ).length
        };

        Object.entries(stats).forEach(([id, value]) => {

            if ($(id)) {

                $(id).textContent = value;
            }
        });
    }

    /* ======================================
       LISTADO EDITORIAL
       ====================================== */

    function renderArticles() {

        const container = $("articlesList");

        const search = (
            $("searchArticles").value || ""
        ).trim().toLowerCase();

        const filter = $("filterStatus").value || "all";

        const filtered = articles.filter(article => {

            const matchesSearch = article.title
                .toLowerCase()
                .includes(search);

            const matchesStatus =
                filter === "all" ||
                getStatus(article) === filter;

            return matchesSearch && matchesStatus;
        });

        container.replaceChildren();

        if (!filtered.length) {

            const empty = document.createElement("p");

            empty.className = "muted";

            empty.textContent =
                "No hay publicaciones para mostrar.";

            container.appendChild(empty);

            return;
        }

        filtered.forEach(article => {

            const currentStatus = getStatus(article);

            const card = document.createElement("article");

            card.className = "article-card";

            const meta = document.createElement("div");

            meta.className = "article-meta";

            const status = document.createElement("span");

            status.className = "status status-" + currentStatus;

            status.textContent =
                statuses[currentStatus] || currentStatus;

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

            const date = document.createElement("p");

            date.className = "muted";

            if (article.published_at) {

                date.textContent =
                    (currentStatus === "scheduled"
                        ? "Programada para: "
                        : "Fecha editorial: ") +
                    formatDate(article.published_at);
            }

            const actions = document.createElement("div");

            actions.className = "article-actions";

            function addButton(text, callback, className = "") {

                const button = document.createElement("button");

                button.type = "button";
                button.textContent = text;
                button.className = className;

                button.addEventListener("click", () => {

                    if (!savingArticle) callback();
                });

                actions.appendChild(button);
            }

            addButton("EDITAR", () => editArticle(article.id));

            if (currentStatus !== "published") {

                addButton("PUBLICAR AHORA", () =>
                    changeStatus(article.id, "published")
                );
            }

            if (
                currentStatus !== "archived" &&
                currentStatus !== "scheduled" &&
                article.published_at &&
                new Date(article.published_at).getTime() <= Date.now()
            ) {

                addButton("ARCHIVAR", () =>
                    changeStatus(article.id, "archived")
                );
            }

            if (currentStatus !== "draft") {

                addButton(
                    currentStatus === "scheduled"
                        ? "CANCELAR PROGRAMACIÓN"
                        : "BORRADOR",

                    () => changeStatus(article.id, "draft")
                );
            }

            if (canDelete()) {

                addButton(
                    "ELIMINAR",
                    () => deleteArticle(article.id),
                    "delete-button"
                );
            }

            card.append(meta, title);

            const imageURL = safeImageURL(article.image_url);

            if (imageURL) {

                const image = document.createElement("img");

                image.src = imageURL;
                image.alt = article.title;
                image.loading = "lazy";
                image.referrerPolicy = "no-referrer";
                image.className = "article-thumbnail";

                image.addEventListener("error", () => {

                    image.remove();
                });

                card.appendChild(image);
            }

            card.append(
                subtitle,
                author,
                date,
                actions
            );

            container.appendChild(card);
        });
    }

    $("searchArticles").addEventListener(
        "input",
        renderArticles
    );

    $("filterStatus").addEventListener(
        "change",
        renderArticles
    );

    /* ======================================
       NAVEGACIÓN EDITORIAL
       ====================================== */

    function showForm() {

        $("articlePanel").hidden = false;
        $("articlesPanel").hidden = true;

        $("articlePanel").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    function showArticles() {

        $("articlePanel").hidden = true;
        $("articlesPanel").hidden = false;
    }

    function resetForm() {

        $("articleForm").reset();

        $("articleId").value = "";
        $("articleAuthor").value = "Redacción YŌRŌ";
        $("articleStatus").value = "draft";
        $("articleFeatured").checked = false;
        $("articleDate").value = "";

        $("formTitle").textContent = "Nueva publicación";

        resetImageSelection();
    }

    $("newArticle").addEventListener("click", () => {

        if (savingArticle) return;

        resetForm();
        showForm();
    });

    $("showArticles").addEventListener("click", () => {

        if (savingArticle) return;

        showArticles();
    });

    function cancelForm() {

        if (savingArticle) return;

        resetForm();
        showArticles();
    }

    $("cancelArticle").addEventListener("click", cancelForm);

    $("cancelEdit")?.addEventListener("click", cancelForm);

    /* ======================================
       FORMULARIO EDITORIAL
       ====================================== */

    function generateSlug(title) {

        return title
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 90) || "publicacion";
    }

    function editArticle(id) {

        if (savingArticle) return;

        const article = articles.find(a => a.id === id);

        if (!article) return;

        resetForm();

        $("formTitle").textContent = "Editar publicación";

        $("articleId").value = article.id;
        $("articleTitle").value = article.title;
        $("articleSubtitle").value = article.subtitle || "";
        $("articleCategory").value = article.category;
        $("articleRoleType").value = article.role_type || "IC";

        $("articleAuthor").value =
            article.author || "Redacción YŌRŌ";

        $("articleContent").value = article.content;

        $("articleFeatured").checked = article.featured;

        $("articleStatus").value =
            getStatus(article) === "scheduled"
                ? "published"
                : article.status;

        $("articleDate").value =
            localDate(article.published_at);

        loadExistingImage(article.image_url);

        showForm();
    }

    /* ======================================
       GUARDAR PUBLICACIONES
       ====================================== */

    $("articleForm").addEventListener("submit", async event => {

        event.preventDefault();

        if (!editor || savingArticle) return;

        const id = $("articleId").value;
        const title = $("articleTitle").value.trim();
        const content = $("articleContent").value.trim();
        const status = $("articleStatus").value;
        const date = $("articleDate").value;

        if (!title || !content) {

            notify(
                "Completá el título y el contenido.",
                "error"
            );

            return;
        }

        const previous = articles.find(a => a.id === id);

        const selectedDate = argentinaDate(date);

        let publishedAt = null;

        if (date && !selectedDate) {

            notify(
                "La fecha seleccionada no es válida.",
                "error"
            );

            return;
        }

        if (status === "published") {

            if (selectedDate) {

                publishedAt = selectedDate.toISOString();

            } else if (
                previous?.status === "published" &&
                previous.published_at &&
                getStatus(previous) !== "scheduled"
            ) {

                publishedAt = previous.published_at;

            } else {

                publishedAt = new Date().toISOString();
            }

        } else if (status === "archived") {

            if (
                !previous?.published_at ||
                new Date(previous.published_at).getTime() > Date.now()
            ) {

                notify(
                    "Solo podés archivar publicaciones que ya fueron publicadas.",
                    "error"
                );

                return;
            }

            publishedAt = previous.published_at;
        }

        const article = {

            title,

            subtitle:
                $("articleSubtitle").value.trim() || null,

            slug: previous?.slug ||
                generateSlug(title) + "-" +
                crypto.randomUUID().slice(0, 8),

            content,

            category: $("articleCategory").value,

            role_type: $("articleRoleType").value,

            author: $("articleAuthor").value.trim() ||
                "Redacción YŌRŌ",

            image_url: null,

            featured: $("articleFeatured").checked,

            status,

            published_at: publishedAt,

            updated_at: new Date().toISOString()
        };

        setSaving(true);

        try {

            // Subir fotografía antes de guardar la noticia.

            article.image_url = await uploadArticleImage();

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

            if (getStatus(article) === "scheduled") {

                notify(
                    "Publicación programada para el " +
                    formatDate(publishedAt)
                );

            } else {

                notify(
                    id
                        ? "Publicación actualizada."
                        : "Publicación creada correctamente."
                );
            }

            resetForm();
            showArticles();

            await loadArticles();

        } catch (error) {

            notify(error.message, "error");

        } finally {

            setSaving(false);
        }
    });

    /* ======================================
       CAMBIAR ESTADO
       ====================================== */

    async function changeStatus(id, status) {

        if (!editor || savingArticle) return;

        const article = articles.find(a => a.id === id);

        if (!article) return;

        if (
            status === "published" &&
            !confirm("¿Publicar esta noticia ahora?")
        ) return;

        if (
            status === "draft" &&
            getStatus(article) === "scheduled" &&
            !confirm("¿Cancelar la programación de esta noticia?")
        ) return;

        const changes = {

            status,

            updated_at: new Date().toISOString()
        };

        if (status === "published") {

            changes.published_at = new Date().toISOString();

        } else if (status === "draft") {

            changes.published_at = null;

        } else if (status === "archived") {

            if (
                !article.published_at ||
                new Date(article.published_at).getTime() > Date.now()
            ) {

                notify(
                    "La publicación todavía no fue publicada.",
                    "error"
                );

                return;
            }

            changes.published_at = article.published_at;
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

        if (savingArticle) return;

        if (!canDelete()) {

            notify(
                "No tenés permiso para eliminar publicaciones.",
                "error"
            );

            return;
        }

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
       ACTUALIZACIÓN AUTOMÁTICA DEL PANEL
       ====================================== */

    setInterval(() => {

        if (!editor || savingArticle) return;

        updateStats();
        renderArticles();

    }, 15000);

    /* ======================================
       INICIALIZACIÓN
       ====================================== */

    await verifySession();

});
