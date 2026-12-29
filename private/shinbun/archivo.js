
/* ==========================================
   YŌRŌ SHINBUN — 記録
   ARCHIVO HISTÓRICO DINÁMICO
   ========================================== */

document.addEventListener("DOMContentLoaded", async () => {

    const db = window.shinbunDB;

    const $ = id => document.getElementById(id);

    const TIMEZONE = "America/Argentina/Buenos_Aires";

    let articles = [];

    const categories = {

        noticias: "Noticias",
        personajes: "Personajes",
        agenda: "Agenda",
        avisos: "Avisos",
        rumores: "Rumores"

    };

    /* ======================================
       UTILIDADES
       ====================================== */

    function normalize(value) {

        return String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase();

    }

    function element(tag, className, text) {

        const node = document.createElement(tag);

        if (className) {

            node.className = className;

        }

        if (text !== undefined) {

            node.textContent = text;

        }

        return node;

    }

    function safeImage(value) {

        if (!value) return null;

        try {

            const url = new URL(value);

            return url.protocol === "https:"
                ? url.href
                : null;

        } catch {

            return null;

        }

    }

    /* ======================================
       FORMATO DE FECHAS
       ====================================== */

    function formatDate(value) {

        if (!value) return "";

        return new Intl.DateTimeFormat("es-AR", {

            timeZone: TIMEZONE,
            day: "2-digit",
            month: "short",
            year: "numeric"

        }).format(new Date(value)).toUpperCase();

    }

    function dateParts(value) {

        const parts = new Intl.DateTimeFormat("es-AR", {

            timeZone: TIMEZONE,
            year: "numeric",
            month: "long"

        }).formatToParts(new Date(value));

        return Object.fromEntries(

            parts.map(part => [

                part.type,
                part.value

            ])

        );

    }

    function showMessage(text) {

        $("archiveList").replaceChildren(

            element("div", "empty", text)

        );

    }

    /* ======================================
       CARGAR ARCHIVO DESDE SUPABASE
       ====================================== */

    async function loadArchive() {

        if (!db) {

            showMessage(
                "No se encontró la conexión con Supabase."
            );

            return;

        }

        try {

            const now = new Date().toISOString();

            const pageSize = 100;

            let offset = 0;

            let records = [];

            while (true) {

                const { data, error } = await db

                    .from("shinbun_articles")

                    .select(`
                        id,
                        title,
                        subtitle,
                        content,
                        category,
                        role_type,
                        author,
                        image_url,
                        status,
                        published_at
                    `)

                    .in("status", [
                        "published",
                        "archived"
                    ])

                    .not("published_at", "is", null)

                    .lte("published_at", now)

                    .order("published_at", {
                        ascending: false
                    })

                    .order("id", {
                        ascending: false
                    })

                    .range(
                        offset,
                        offset + pageSize - 1
                    );

                if (error) throw error;

                const page = data || [];

                records.push(...page);

                if (page.length < pageSize) break;

                offset += pageSize;

            }

            articles = records;

            loadYears();

            renderArchive();

        } catch (error) {

            console.error(
                "SHINBUN ARCHIVE:",
                error
            );

            showMessage(
                "No se pudo consultar el archivo. Intentá actualizar la página."
            );

        }

    }

    /* ======================================
       FILTRO DE AÑOS
       ====================================== */

    function loadYears() {

        const select = $("archiveYear");

        const previous = select.value;

        const years = [...new Set(

            articles.map(article =>

                dateParts(article.published_at).year

            )

        )].sort((a, b) => Number(b) - Number(a));

        select.replaceChildren();

        const all = element(
            "option",
            "",
            "Todos los años"
        );

        all.value = "all";

        select.appendChild(all);

        years.forEach(year => {

            const option = element(
                "option",
                "",
                year
            );

            option.value = year;

            select.appendChild(option);

        });

        select.value = years.includes(previous)
            ? previous
            : "all";

    }

    /* ======================================
       CREAR PUBLICACIONES
       ====================================== */

    function createArticle(article) {

        const card = element("article", "edition");

        const imageURL = safeImage(article.image_url);

        if (imageURL) {

            card.classList.add("has-image");

            const image = element(
                "img",
                "edition-image"
            );

            image.src = imageURL;
            image.alt = article.title;
            image.loading = "lazy";
            image.referrerPolicy = "no-referrer";

            image.addEventListener("error", () => {

                image.remove();

                card.classList.remove("has-image");

            });

            card.appendChild(image);

        }

        const info = element("div", "edition-info");

        const category = categories[article.category]
            || article.category
            || "Noticias";

        info.appendChild(

            element(
                "div",
                "edition-number",
                (article.role_type || "IC") +
                " · " +
                category.toUpperCase()
            )

        );

        info.appendChild(

            element("h2", "", article.title)

        );

        if (article.subtitle) {

            info.appendChild(

                element("p", "", article.subtitle)

            );

        }

        info.appendChild(

            element(
                "p",
                "edition-author",
                article.author || "Redacción YŌRŌ"
            )

        );

        const action = element(
            "div",
            "edition-action"
        );

        action.appendChild(

            element(
                "div",
                "edition-date",
                formatDate(article.published_at)
            )

        );

        const button = element(
            "button",
            "read",
            "LEER →"
        );

        button.type = "button";

        button.addEventListener("click", () => {

            openArticle(article.id);

        });

        action.appendChild(button);

        if (article.status === "archived") {

            action.appendChild(

                element(
                    "div",
                    "archive-status",
                    "ARCHIVADA"
                )

            );

        }

        card.append(info, action);

        return card;

    }

    /* ======================================
       MOSTRAR ARCHIVO
       ====================================== */

    function renderArchive() {

        const search = normalize(
            $("archiveSearch").value.trim()
        );

        const category = $("archiveCategory").value;

        const year = $("archiveYear").value;

        const filtered = articles.filter(article => {

            const searchable = normalize(

                [
                    article.title,
                    article.subtitle,
                    article.author,
                    article.content
                ].join(" ")

            );

            const matchesSearch =
                searchable.includes(search);

            const matchesCategory =
                category === "all" ||
                article.category === category;

            const matchesYear =
                year === "all" ||
                dateParts(article.published_at).year === year;

            return matchesSearch &&
                matchesCategory &&
                matchesYear;

        });

        $("archiveCount").textContent =

            filtered.length +
            (filtered.length === 1
                ? " PUBLICACIÓN REGISTRADA"
                : " PUBLICACIONES REGISTRADAS");

        const container = $("archiveList");

        container.replaceChildren();

        if (!filtered.length) {

            showMessage(
                "No se encontraron publicaciones para esta búsqueda."
            );

            return;

        }

        const groups = new Map();

        filtered.forEach(article => {

            const parts = dateParts(
                article.published_at
            );

            const key =
                parts.year +
                " · " +
                parts.month.toUpperCase();

            if (!groups.has(key)) {

                groups.set(key, []);

            }

            groups.get(key).push(article);

        });

        groups.forEach((items, heading) => {

            const section = element(
                "section",
                "year"
            );

            section.appendChild(

                element(
                    "h2",
                    "year-title",
                    heading
                )

            );

            items.forEach(article => {

                section.appendChild(
                    createArticle(article)
                );

            });

            container.appendChild(section);

        });

    }

    /* ======================================
       ABRIR NOTICIA COMPLETA
       ====================================== */

    function openArticle(id) {

        const article = articles.find(

            item => item.id === id

        );

        if (!article) return;

        $("modalCategory").textContent =

            (article.role_type || "IC") +
            " · " +
            (categories[article.category]
                || article.category
                || "Noticias").toUpperCase();

        $("modalTitle").textContent = article.title;

        $("modalDate").textContent =

            formatDate(article.published_at) +
            " · " +
            (article.author || "Redacción YŌRŌ");

        const image = $("modalImage");

        const imageURL = safeImage(
            article.image_url
        );

        image.hidden = true;

        image.removeAttribute("src");

        if (imageURL) {

            image.alt = article.title;

            image.referrerPolicy = "no-referrer";

            image.src = imageURL;

            image.hidden = false;

        }

        const body = $("modalBody");

        body.replaceChildren();

        if (article.subtitle) {

            body.appendChild(

                element(
                    "p",
                    "modal-subtitle",
                    article.subtitle
                )

            );

        }

        String(article.content || "")

            .split(/\n\s*\n/)

            .filter(Boolean)

            .forEach(paragraph => {

                body.appendChild(

                    element("p", "", paragraph)

                );

            });

        const modal = $("archiveModal");

        if (!modal.open) {

            modal.showModal();

        }

        document.body.style.overflow = "hidden";

    }

    /* ======================================
       EVENTOS
       ====================================== */

    $("archiveSearch").addEventListener(
        "input",
        renderArchive
    );

    $("archiveCategory").addEventListener(
        "change",
        renderArchive
    );

    $("archiveYear").addEventListener(
        "change",
        renderArchive
    );

    $("modalImage").addEventListener("error", () => {

        $("modalImage").hidden = true;

    });

    $("closeArchiveModal").addEventListener(
        "click",
        () => $("archiveModal").close()
    );

    $("archiveModal").addEventListener(
        "close",
        () => {

            document.body.style.overflow = "";

        }
    );

    $("archiveModal").addEventListener(
        "click",
        event => {

            if (event.target !== $("archiveModal")) {
                return;
            }

            const rect =
                $("archiveModal").getBoundingClientRect();

            const outside =
                event.clientX < rect.left ||
                event.clientX > rect.right ||
                event.clientY < rect.top ||
                event.clientY > rect.bottom;

            if (outside) {

                $("archiveModal").close();

            }

        }
    );

    /* ======================================
       INICIAR ARCHIVO
       ====================================== */

    await loadArchive();

});
