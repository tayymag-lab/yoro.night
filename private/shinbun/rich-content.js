
/* ==========================================
   YŌRŌ SHINBUN — 執筆
   VISUALIZACIÓN DE CONTENIDO ENRIQUECIDO
   VERSIÓN 1
   ========================================== */

(function(){

    "use strict";

    const ALLOWED_CLASSES = new Set([

        "ql-align-center",
        "ql-align-right",
        "ql-align-justify"

    ]);

    /* ======================================
       SANITIZAR CONTENIDO EDITORIAL
       ====================================== */

    function sanitize(value){

        if(!window.DOMPurify) return null;

        const fragment = window.DOMPurify.sanitize(

            String(value || ""),

            {

                ALLOWED_TAGS: [

                    "p", "br",
                    "strong", "b",
                    "em", "i",
                    "u", "s", "strike",
                    "h2", "h3",
                    "blockquote",
                    "ol", "ul", "li",
                    "a", "hr", "span"

                ],

                ALLOWED_ATTR: [

                    "href",
                    "class",
                    "data-list"

                ],

                ALLOW_DATA_ATTR: false,

                ALLOW_ARIA_ATTR: false,

                RETURN_DOM_FRAGMENT: true

            }

        );


        /* ELIMINAR ELEMENTOS INTERNOS DE QUILL */

        fragment.querySelectorAll("span.ql-ui")
            .forEach(element => {

                element.remove();

            });


        /* VALIDAR CLASES DE FORMATO */

        fragment.querySelectorAll("[class]")
            .forEach(element => {

                const classes = Array.from(

                    element.classList

                ).filter(name =>

                    ALLOWED_CLASSES.has(name)

                );

                if(classes.length){

                    element.className =
                        classes.join(" ");

                }else{

                    element.removeAttribute("class");

                }

            });


        /* VALIDAR TIPOS DE LISTAS */

        fragment.querySelectorAll("[data-list]")
            .forEach(element => {

                const value =
                    element.getAttribute("data-list");

                if(

                    element.tagName !== "LI" ||

                    !["ordered", "bullet"].includes(value)

                ){

                    element.removeAttribute("data-list");

                }

            });


        /* VALIDAR ENLACES */

        fragment.querySelectorAll("a")
            .forEach(link => {

                try{

                    const url = new URL(

                        link.getAttribute("href") || ""

                    );

                    if(

                        !["https:", "http:"]
                            .includes(url.protocol)

                    ){

                        throw new Error(
                            "Enlace no permitido."
                        );

                    }

                    link.setAttribute(
                        "href",
                        url.href
                    );

                    link.setAttribute(
                        "target",
                        "_blank"
                    );

                    link.setAttribute(
                        "rel",
                        "noopener noreferrer"
                    );

                }catch{

                    link.replaceWith(
                        ...link.childNodes
                    );

                }

            });

        return fragment;

    }


    /* ======================================
       NORMALIZAR LISTAS DE QUILL 2
       ====================================== */

    function normalizeLists(fragment){

        const lists = Array.from(

            fragment.querySelectorAll("ol, ul")

        ).reverse();

        lists.forEach(list => {

            const items = Array.from(
                list.children
            ).filter(element =>

                element.tagName === "LI"

            );

            if(!items.length) return;

            const replacement =
                document.createDocumentFragment();

            let currentList = null;

            let currentType = null;

            items.forEach(item => {

                const format =
                    item.getAttribute("data-list");

                const type = format === "bullet"

                    ? "ul"

                    : format === "ordered"

                        ? "ol"

                        : list.tagName.toLowerCase();

                if(type !== currentType){

                    currentList =
                        document.createElement(type);

                    currentList.className =
                        list.className;

                    replacement.appendChild(
                        currentList
                    );

                    currentType = type;

                }

                item.removeAttribute("data-list");

                currentList.appendChild(item);

            });

            list.replaceWith(replacement);

        });

    }


    /* ======================================
       CONTENIDO ANTIGUO — TEXTO PLANO
       ====================================== */

    function renderPlainText(container, value){

        String(value || "")

            .split(/\n\s*\n/)

            .filter(paragraph =>

                paragraph.trim()

            )

            .forEach(paragraph => {

                const element =
                    document.createElement("p");

                element.className =
                    "rich-plain-paragraph";

                element.textContent = paragraph;

                container.appendChild(element);

            });

    }


    /* ======================================
       MOSTRAR PUBLICACIÓN
       ====================================== */

    function render(container, article){

        if(!container || !article) return;

        const content =
            document.createElement("div");

        content.className =
            "shinbun-rich-content";

        let rendered = false;

        if(article.content_html){

            try{

                const fragment = sanitize(

                    article.content_html

                );

                if(

                    fragment &&

                    fragment.textContent.trim()

                ){

                    normalizeLists(fragment);

                    content.appendChild(fragment);

                    rendered = true;

                }

            }catch(error){

                console.warn(

                    "SHINBUN — Contenido enriquecido:",

                    error

                );

            }

        }


        /* COMPATIBILIDAD CON NOTICIAS ANTIGUAS */

        if(!rendered){

            renderPlainText(

                content,

                article.content

            );

        }

        container.appendChild(content);

    }


    /* ======================================
       API COMPARTIDA
       ====================================== */

    window.ShinbunRichContent = Object.freeze({

        render

    });

})();
