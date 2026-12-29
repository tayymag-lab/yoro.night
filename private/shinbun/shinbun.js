
/* ==========================================
   YŌRŌ SHINBUN — 夜報
   SISTEMA DINÁMICO DE PUBLICACIONES
   VERSIÓN 5 — CONTENIDO ENRIQUECIDO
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

    const date = new Date(value);

    if(Number.isNaN(date.getTime())) return "";

    return date.toLocaleDateString("es-AR", {

        day: "2-digit",

        month: "short",

        year: "numeric",

        timeZone: "America/Argentina/Buenos_Aires"

    }).toUpperCase();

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
   VALIDACIÓN DE FOTOGRAFÍAS
   ========================================== */

function shinbunSafeImage(value){

    if(!value) return "";

    try{

        const url = new URL(value);

        return url.protocol === "https:"

            ? url.href

            : "";

    }catch{

        return "";

    }

}


/* ==========================================
   CREAR FOTOGRAFÍAS EDITORIALES
   ========================================== */

function createShinbunImage(article, type = "card"){

    const url = shinbunSafeImage(article.image_url);

    if(!url) return "";

    const imageClass = type === "featured"

        ? "featured-news-image"

        : "recent-news-image";

    const loading = type === "featured"

        ? "eager"

        : "lazy";

    return `

        <figure class="${imageClass} shinbun-photo">

            <img
                src="${shinbunEscape(url)}"
                alt="${shinbunEscape(article.title)}"
                loading="${loading}"
                decoding="async"
                referrerpolicy="no-referrer"
            >

        </figure>

    `;

}


/* ==========================================
   OCULTAR FOTOGRAFÍAS ROTAS
   ========================================== */

function protectShinbunImages(container){

    container

        .querySelectorAll(".shinbun-photo img")

        .forEach(image => {

            function removeBrokenImage(){

                const figure =

                    image.closest(".shinbun-photo");

                const article =

                    image.closest(

                        ".featured-news, .recent-news-card"

                    );

                if(figure){

                    figure.remove();

                }

                if(article){

                    article.classList.remove("has-image");

                }

            }

            image.addEventListener(

                "error",

                removeBrokenImage,

                { once: true }

            );

            if(

                image.complete &&

                image.naturalWidth === 0

            ){

                removeBrokenImage();

            }

        });

}


/* ==========================================
   CARGAR PUBLICACIONES
   ========================================== */

async function loadShinbun(){

    try{

        if(!window.shinbunDB){

            throw new Error(

                "No se encontró la conexión con Supabase."

            );

        }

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
document.querySelector(".shinbun-loading")?.remove();
        console.error(

            "SHINBUN — Error:",

            error

        );

        const message =

            document.createElement("p");

        message.textContent =

            "No se pudieron cargar las publicaciones. " +

            "Intentá actualizar la página.";

        message.style.textAlign = "center";

        message.style.padding = "20px";

        message.style.color = "var(--muted)";

        document

            .querySelector(".shinbun-main")

            .prepend(message);

    }

}


/* ==========================================
   CREAR TARJETAS
   ========================================== */

function createShinbunCard(article, index){

    const hasImage =

        Boolean(shinbunSafeImage(article.image_url));

    return `

        <article class="recent-news-card
            ${hasImage ? "has-image" : ""}">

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

            ${createShinbunImage(article)}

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

    const hasImage =

        Boolean(shinbunSafeImage(article.image_url));

    return `

        <article class="featured-news
            ${hasImage ? "has-image" : ""}">

            ${createShinbunImage(article, "featured")}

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

        protectShinbunImages(section);

    });

}


/* ==========================================
   MOSTRAR CONTENIDO EDITORIAL
   ========================================== */

function renderShinbunContent(container, article){

    if(window.ShinbunRichContent){

        window.ShinbunRichContent.render(

            container,

            article

        );

        return;

    }

    /* ALTERNATIVA SI NO CARGA RICH-CONTENT.JS */

    String(article.content || "")

        .split(/\n\s*\n/)

        .filter(Boolean)

        .forEach(paragraph => {

            const p =

                document.createElement("p");

            p.textContent = paragraph;

            p.style.whiteSpace = "pre-wrap";

            container.appendChild(p);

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

        (article.author || "Redacción YŌRŌ");


    const body =

        document.getElementById("modalBody");

    body.replaceChildren();


    /* SUBTÍTULO */

    if(article.subtitle){

        const subtitle =

            document.createElement("p");

        subtitle.className = "news-modal-lead";

        subtitle.textContent = article.subtitle;

        body.appendChild(subtitle);

    }


    /* FOTOGRAFÍA COMPLETA */

    const imageURL =

        shinbunSafeImage(article.image_url);

    if(imageURL){

        const figure =

            document.createElement("figure");

        figure.className =

            "news-modal-image shinbun-photo";

        const image =

            document.createElement("img");

        image.alt = article.title;

        image.decoding = "async";

        image.referrerPolicy = "no-referrer";

        image.addEventListener("error", () => {

            figure.remove();

        }, { once: true });

        figure.appendChild(image);

        body.appendChild(figure);

        image.src = imageURL;

    }


    /* CONTENIDO ENRIQUECIDO */

    renderShinbunContent(

        body,

        article

    );


    /* MOSTRAR VENTANA */

    document.getElementById(

        "newsModal"

    ).classList.add("active");

    document.body.style.overflow = "hidden";

    const modalBox =

        document.querySelector(".news-modal-box");

    if(modalBox){

        modalBox.scrollTop = 0;

    }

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

        return;

    }

    const featured =

        event.target.closest(".featured-news");

    if(featured){

        const readButton =

            featured.querySelector("[data-shinbun-id]");

        if(readButton){

            openShinbunArticle(

                readButton.dataset.shinbunId

            );

        }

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
