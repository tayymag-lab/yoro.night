/* ==========================================
   YŌRŌ SHINBUN — 夜報
   SISTEMA DINÁMICO DE PUBLICACIONES
   ========================================== */

const SHINBUN_CATEGORIES = {

    noticias: {
        jp: "最新情報",
        title: "ÚLTIMAS NOTICIAS"
    },

    personajes: {
        jp: "登場人物",
        title: "PERSONAJES"
    },

    agenda: {
        jp: "今夜の予定",
        title: "AGENDA"
    },

    avisos: {
        jp: "掲示板",
        title: "AVISOS"
    },

    rumores: {
        jp: "噂",
        title: "RUMORES"
    }

};

let shinbunArticles = [];


/* ==========================================
   FORMATO DE FECHAS
   ========================================== */

function shinbunDate(value){

    if(!value) return "";

    return new Date(value)
        .toLocaleDateString("es-AR", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            timeZone: "America/Argentina/Buenos_Aires"
        })
        .toUpperCase();

}


/* ==========================================
   PROTECCIÓN DEL CONTENIDO
   ========================================== */

function shinbunEscape(value){

    const element = document.createElement("div");

    element.textContent = String(value ?? "");

    return element.innerHTML
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

}


/* ==========================================
   CARGAR PUBLICACIONES
   ========================================== */

async function loadShinbun(){

    try{

        const { data, error } =
            await window.shinbunDB
                .from("shinbun_articles")
                .select("*")
                .eq("status", "published")
                .lte(
                    "published_at",
                    new Date().toISOString()
                )
                .order("published_at", {
                    ascending: false
                });

        if(error) throw error;

        shinbunArticles = data || [];

        renderShinbun();

    }catch(error){

        console.error(
            "SHINBUN — Error:",
            error
        );

        const message =
            document.createElement("p");

message.textContent =
    "ERROR SHINBUN: " +
    (error.message || String(error)) +
    (error.code ? " | Código: " + error.code : "");

        message.style.textAlign = "center";
        message.style.padding = "20px";

        document
            .querySelector(".shinbun-main")
            .prepend(message);

    }

}


/* ==========================================
   CREAR TARJETAS
   ========================================== */

function createShinbunCard(article, index){

    return `

        <article class="recent-news-card">

            <div class="recent-news-top">

                <span class="recent-news-category">

                    ${shinbunEscape(article.role_type)}
                    ·
                    ${shinbunEscape(
                        article.category.toUpperCase()
                    )}

                </span>

                <span class="recent-news-number">

                    ${String(index + 1).padStart(2,"0")}

                </span>

            </div>

            <div class="recent-news-content">

                <h2>
                    ${shinbunEscape(
                        article.title.toUpperCase()
                    )}
                </h2>

                <p>
                    ${shinbunEscape(article.subtitle)}
                </p>

            </div>

            <div class="recent-news-footer">

                <span>
                    ${shinbunDate(article.published_at)}
                </span>

                <button
                    type="button"
                    class="news-read"
                    data-shinbun-id="${shinbunEscape(article.id)}">

                    → LEER

                </button>

            </div>

        </article>

    `;

}


/* ==========================================
   NOTICIA DESTACADA
   ========================================== */

function createShinbunFeatured(article){

    return `

        <article class="featured-news">

            <div class="featured-news-inner">

                <div class="featured-news-kicker">

                    <span>◆</span>

                    ${shinbunEscape(article.role_type)}
                    · ACTUALIDAD

                    <span>◆</span>

                </div>

                <h1>
                    ${shinbunEscape(
                        article.title.toUpperCase()
                    )}
                </h1>

                <div class="featured-news-rule"></div>

                <p class="featured-news-lead">

                    ${shinbunEscape(article.subtitle)}

                </p>

                <div class="featured-news-meta">

                    ${shinbunDate(article.published_at)}

                </div>

                <button
                    type="button"
                    class="news-read"
                    data-shinbun-id="${shinbunEscape(article.id)}">

                    → LEER PUBLICACIÓN

                </button>

            </div>

            <div class="featured-news-corner top-left">
                夜
            </div>

            <div class="featured-news-corner top-right">
                報
            </div>

            <div class="featured-news-corner bottom-right">
                YŌRŌ
            </div>

        </article>

    `;

}


/* ==========================================
   MOSTRAR LAS CINCO SECCIONES
   ========================================== */

function renderShinbun(){

    Object.entries(SHINBUN_CATEGORIES)
        .forEach(([category, config]) => {

        const section =
            document.getElementById(category);

        if(!section) return;

        section.classList.remove("future-section");

        section.classList.add("news-section");

        section.style.marginBottom = "65px";

        const articles = shinbunArticles.filter(
            article => article.category === category
        );

        const featured = category === "noticias"
            ? articles.find(article => article.featured)
            : null;

        const remaining = articles.filter(
            article => article.id !== featured?.id
        );

        section.innerHTML = `

            <div class="section-heading">

                <span class="section-heading-jp">
                    ${config.jp}
                </span>

                <span class="section-heading-line"></span>

                <span class="section-heading-es">
                    ${config.title}
                </span>

            </div>

            ${featured
                ? createShinbunFeatured(featured)
                : ""
            }

            ${remaining.length
                ? `

                    <div class="recent-news-grid"
                         style="margin-top:25px">

                        ${remaining.map(
                            createShinbunCard
                        ).join("")}

                    </div>

                `
                : !featured
                    ? `

                        <div class="future-section">

                            <span>◆</span>

                            <p>
                                SIN PUBLICACIONES POR EL MOMENTO
                            </p>

                        </div>

                    `
                    : ""
            }

        `;

    });

}


/* ==========================================
   ABRIR PUBLICACIÓN COMPLETA
   ========================================== */

function openShinbunArticle(id){

    const article = shinbunArticles.find(
        item => item.id === id
    );

    if(!article) return;

    document.getElementById(
        "modalCategory"
    ).textContent =

        article.role_type +
        " · " +
        article.category.toUpperCase();


    document.getElementById(
        "modalTitle"
    ).textContent = article.title;


    document.getElementById(
        "modalDate"
    ).textContent =

        shinbunDate(article.published_at) +
        " · " +
        article.author;


    const body =
        document.getElementById("modalBody");

    body.replaceChildren();

    if(article.subtitle){

        const subtitle =
            document.createElement("p");

        subtitle.style.fontStyle = "italic";

        subtitle.textContent = article.subtitle;

        body.appendChild(subtitle);

    }

    String(article.content || "")
        .split(/\n\s*\n/)
        .filter(Boolean)
        .forEach(paragraph => {

            const p =
                document.createElement("p");

            p.textContent = paragraph;

            p.style.whiteSpace = "pre-wrap";

            body.appendChild(p);

        });


    document.getElementById(
        "newsModal"
    ).classList.add("active");

    document.body.style.overflow = "hidden";

}


/* ==========================================
   NAVEGACIÓN Y BOTONES
   ========================================== */

document.addEventListener("click", event => {

    const button =
        event.target.closest("[data-shinbun-id]");

    if(button){

        openShinbunArticle(
            button.dataset.shinbunId
        );

    }

});


document.querySelectorAll(".shinbun-nav-item")
    .forEach(item => {

        item.addEventListener("click", () => {

            document
                .querySelectorAll(".shinbun-nav-item")
                .forEach(link => {

                    link.classList.remove("active");

                });

            item.classList.add("active");

        });

    });


/* ==========================================
   INICIAR SHINBUN
   ========================================== */

loadShinbun();
