
/* ═════════════════════════════════════
   YŌRŌ — PRIVATE RESERVATION SYSTEM
   夜楼 ・ 予約管理
═════════════════════════════════════ */

"use strict";

/* CONFIGURACIÓN DE SUPABASE */

const SUPABASE_URL =
    "https://wzhdxfzsgiyxhqshojtj.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_MfKVcVjF6cmiG-l46kAALg_1JVhJ2RT";

const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
        auth: {
            storageKey: "yoro-reservations-auth",
            persistSession: true,
            autoRefreshToken: true
        }
    }
);

/* VARIABLES */

const $ = id => document.getElementById(id);

let currentStaff = null;
let reservations = [];
let staffDirectory = {};
let refreshInterval = null;
let timerInterval = null;
let sessionVersion = 0;
let loading = false;
let busy = false;

const RESERVATION_DURATION = 24 * 60 * 60 * 1000;

/* UTILIDADES */

function escapeHTML(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]
    );
}

function showMessage(id, message, type = "") {
    const element = $(id);

    element.textContent = message;
    element.className =
        `form-message ${type}`;
}

function formatDate(value) {
    return new Date(value).toLocaleString(
        "es-AR",
        {
            dateStyle: "short",
            timeStyle: "short"
        }
    );
}

function formatTime(milliseconds) {
    const total = Math.max(
        0,
        Math.ceil(milliseconds / 1000)
    );

    const hours = Math.floor(total / 3600);
    const minutes = Math.floor(
        (total % 3600) / 60
    );
    const seconds = total % 60;

    return [hours, minutes, seconds]
        .map(value =>
            String(value).padStart(2, "0")
        )
        .join(":");
}

function getActiveReservations() {
    return reservations.filter(item =>
        item.status === "reservado" &&
        new Date(item.expires_at).getTime() >
            Date.now()
    );
}

/* AUTENTICACIÓN */

async function verifyStaff(user) {
    const { data, error } = await db
        .from("staff_web_access")
        .select("staff_id, enabled")
        .eq("user_id", user.id)
        .eq("enabled", true)
        .maybeSingle();

    if (error) throw error;
    if (!data) return null;

    const result = await db
        .from("staff_status")
        .select("id, name, role")
        .eq("id", data.staff_id)
        .maybeSingle();

    if (result.error) throw result.error;

    return result.data;
}

async function openStaffPanel(user) {
    const version = ++sessionVersion;

    const staff = await verifyStaff(user);

    if (version !== sessionVersion) return;

    if (!staff) {
        throw new Error(
            "No tenés autorización administrativa."
        );
    }

    currentStaff = staff;

    $("staff-name").textContent =
        `Bienvenido, ${staff.name}.`;

    $("staff-role").textContent = staff.role;

    $("login-section").hidden = true;
    $("staff-panel").hidden = false;

    $("login-password").value = "";

    stopIntervals();

    await refreshData();

    if (version !== sessionVersion) return;

    refreshInterval = setInterval(
        refreshData,
        15000
    );

    timerInterval = setInterval(
        updateTimers,
        1000
    );
}

function stopIntervals() {
    clearInterval(refreshInterval);
    clearInterval(timerInterval);

    refreshInterval = null;
    timerInterval = null;
}

function closeStaffPanel() {
    sessionVersion++;

    stopIntervals();

    currentStaff = null;
    reservations = [];
    staffDirectory = {};

    $("staff-panel").hidden = true;
    $("login-section").hidden = false;

    $("reservations-list").replaceChildren();
    $("history-list").replaceChildren();

    $("staff-name").textContent = "";
    $("staff-role").textContent = "";
    $("active-count").textContent = "00";

    $("login-password").value = "";
    $("reservation-form").reset();
    $("reservation-search").value = "";

    showMessage("panel-message", "");
    showMessage("reservation-message", "");

    switchPanel("reservations");
}

/* INICIAR SESIÓN */

$("login-form").addEventListener(
    "submit",
    async event => {
        event.preventDefault();

        const button = $("login-button");

        button.disabled = true;

        showMessage(
            "login-message",
            "Verificando credenciales..."
        );

        try {
            const email =
                $("login-email").value.trim();

            const password =
                $("login-password").value;

            const { data, error } =
                await db.auth.signInWithPassword({
                    email,
                    password
                });

            if (error) {
                throw new Error(
                    "Correo o contraseña incorrectos."
                );
            }

            await openStaffPanel(data.user);

            showMessage("login-message", "");

        } catch (error) {
            closeStaffPanel();

            await db.auth.signOut();

            showMessage(
                "login-message",
                error.message,
                "error"
            );

        } finally {
            button.disabled = false;
            $("login-password").value = "";
        }
    }
);

/* CERRAR SESIÓN */

$("logout-button").addEventListener(
    "click",
    async () => {
        closeStaffPanel();

        const { error } =
            await db.auth.signOut();

        showMessage(
            "login-message",
            error
                ? "No se pudo cerrar la sesión completamente."
                : "Sesión finalizada correctamente.",
            error ? "error" : "success"
        );
    }
);

db.auth.onAuthStateChange(event => {
    if (event === "SIGNED_OUT") {
        closeStaffPanel();
    }
});

/* DIRECTORIO ADMINISTRATIVO */

async function loadStaffDirectory() {
    const { data, error } = await db
        .from("staff_status")
        .select("id, name");

    if (error) throw error;

    return Object.fromEntries(
        (data || []).map(item =>
            [item.id, item.name]
        )
    );
}

/* ACTUALIZAR INFORMACIÓN */

async function refreshData() {
    if (!currentStaff || loading) return;

    loading = true;

    const version = sessionVersion;

    try {
        const authorization = await db.rpc(
            "is_yoro_staff"
        );

        if (version !== sessionVersion) return;

        if (authorization.error) {
            throw authorization.error;
        }

        if (authorization.data !== true) {
            closeStaffPanel();
            await db.auth.signOut();

            showMessage(
                "login-message",
                "Tu acceso administrativo fue revocado.",
                "error"
            );

            return;
        }

        const [reservationResult, historyResult,
            directory] = await Promise.all([

            db.from("role_reservations")
                .select(
                    "id, character_name, group_name, " +
                    "created_at, expires_at, status"
                )
                .eq("status", "reservado")
                .gt(
                    "expires_at",
                    new Date().toISOString()
                )
                .order("expires_at"),

            db.from("reservation_history")
                .select("*")
                .order("performed_at", {
                    ascending: false
                })
                .limit(100),

            loadStaffDirectory()
        ]);

        if (version !== sessionVersion) return;

        if (reservationResult.error) {
            throw reservationResult.error;
        }

        if (historyResult.error) {
            throw historyResult.error;
        }

        reservations =
            reservationResult.data || [];

        staffDirectory = directory;

        renderReservations();
        renderHistory(historyResult.data || []);

    } catch (error) {
        if (version !== sessionVersion) return;

        reservations = [];

        $("reservations-list").replaceChildren();
        $("history-list").replaceChildren();
        $("active-count").textContent = "—";

        showMessage(
            "panel-message",
            "No se pudo actualizar el registro. " +
            error.message,
            "error"
        );

    } finally {
        loading = false;
    }
}

/* MOSTRAR RESERVAS */

function renderReservations() {
    const search = $("reservation-search")
        .value.trim().toLowerCase();

    const active = getActiveReservations();

    $("active-count").textContent =
        String(active.length).padStart(2, "0");

    const filtered = active.filter(item =>
        (
            item.character_name + " " +
            item.group_name
        ).toLowerCase().includes(search)
    );

    const container = $("reservations-list");

    if (!filtered.length) {
        container.innerHTML = `
            <div class="empty-state">
                ${search
                    ? "No se encontraron coincidencias."
                    : "No hay personajes reservados."}
            </div>
        `;

        return;
    }

    container.innerHTML = filtered.map(item => `
        <article class="reservation-card"
                 data-id="${escapeHTML(item.id)}">

            <div class="reservation-header">

                <div>
                    <h3 class="reservation-name">
                        ${escapeHTML(item.character_name)}
                    </h3>

                    <p class="reservation-group">
                        ${escapeHTML(item.group_name)}
                    </p>
                </div>

                <span class="reservation-status">
                    ● RESERVADO
                </span>

            </div>

            <div class="reservation-meta">

                <span>
                    Registro:
                    ${escapeHTML(formatDate(item.created_at))}
                </span>

                <span>
                    Vencimiento:
                    ${escapeHTML(formatDate(item.expires_at))}
                </span>

                <span>TIEMPO RESTANTE</span>

                <strong class="reservation-timer"
                        data-expiry="${escapeHTML(item.expires_at)}">
                    ${formatTime(
                        new Date(item.expires_at).getTime()
                        - Date.now()
                    )}
                </strong>

            </div>

            <div class="progress-track">
                <div class="progress-fill"></div>
            </div>

            <div class="reservation-actions">

                <button
                    type="button"
                    class="renew-button"
                    data-action="renew"
                    ${busy ? "disabled" : ""}>
                    RENOVAR
                </button>

                <button
                    type="button"
                    class="release-button"
                    data-action="release"
                    ${busy ? "disabled" : ""}>
                    LIBERAR
                </button>

            </div>

        </article>
    `).join("");

    updateTimers();
}

/* CONTADORES REGRESIVOS */

function updateTimers() {
    let expired = false;

    document.querySelectorAll(
        ".reservation-card"
    ).forEach(card => {

        const timer = card.querySelector(
            ".reservation-timer"
        );

        const progress = card.querySelector(
            ".progress-fill"
        );

        const remaining =
            new Date(timer.dataset.expiry).getTime()
            - Date.now();

        timer.textContent = formatTime(remaining);

        const percentage = Math.max(
            0,
            Math.min(
                100,
                remaining /
                RESERVATION_DURATION * 100
            )
        );

        progress.style.width =
            `${percentage}%`;

        if (remaining <= 0) {
            expired = true;
        }
    });

    if (expired) {
        renderReservations();
    }

    $("active-count").textContent =
        String(
            getActiveReservations().length
        ).padStart(2, "0");
}

/* BUSCADOR */

$("reservation-search").addEventListener(
    "input",
    renderReservations
);

/* REGISTRAR RESERVA */

$("reservation-form").addEventListener(
    "submit",
    async event => {
        event.preventDefault();

        if (!currentStaff || busy) return;

        const version = sessionVersion;

        const name =
            $("character-name").value.trim();

        const group =
            $("group-name").value.trim();

        if (!name || !group) {
            showMessage(
                "reservation-message",
                "Completá todos los campos.",
                "error"
            );

            return;
        }

        busy = true;

        const button = $("reserve-button");

        button.disabled = true;

        showMessage(
            "reservation-message",
            "Registrando reserva..."
        );

        try {
            const { error } = await db.rpc(
                "reserve_role",
                {
                    p_character_name: name,
                    p_group_name: group
                }
            );

            if (version !== sessionVersion) return;
            if (error) throw error;

            $("reservation-form").reset();

            showMessage(
                "reservation-message",
                ""
            );

            switchPanel("reservations");

            showMessage(
                "panel-message",
                `${name}: reserva registrada por 24 horas.`,
                "success"
            );

            await refreshData();

        } catch (error) {
            if (version !== sessionVersion) return;

            showMessage(
                "reservation-message",
                error.message,
                "error"
            );

        } finally {
            busy = false;
            button.disabled = false;
        }
    }
);

/* RENOVAR Y LIBERAR */

$("reservations-list").addEventListener(
    "click",
    async event => {
        const button = event.target.closest(
            "button[data-action]"
        );

        if (!button || !currentStaff || busy) {
            return;
        }

        const card = button.closest(
            ".reservation-card"
        );

        const id = card.dataset.id;
        const action = button.dataset.action;

        const item = reservations.find(
            reservation =>
                String(reservation.id) === id
        );

        if (!item) return;

        const message = action === "release"
            ? `¿Liberar la reserva de ${item.character_name}?`
            : `¿Renovar la reserva de ${item.character_name} por 24 horas?`;

        if (!window.confirm(message)) return;

        const version = sessionVersion;

        busy = true;

        renderReservations();

        try {
            const functionName =
                action === "release"
                    ? "release_role"
                    : "renew_role";

            const { error } = await db.rpc(
                functionName,
                {
                    p_reservation_id: id
                }
            );

            if (version !== sessionVersion) return;
            if (error) throw error;

            showMessage(
                "panel-message",
                action === "release"
                    ? "Reserva liberada correctamente."
                    : "Reserva renovada por 24 horas.",
                "success"
            );

            await refreshData();

        } catch (error) {
            if (version !== sessionVersion) return;

            showMessage(
                "panel-message",
                error.message,
                "error"
            );

        } finally {
            busy = false;

            if (version === sessionVersion) {
                renderReservations();
            }
        }
    }
);

/* HISTORIAL ADMINISTRATIVO */

const ACTION_LABELS = {
    reserva_creada: "RESERVA CREADA",
    reserva_liberada: "RESERVA LIBERADA",
    reserva_renovada: "RESERVA RENOVADA",
    reserva_vencida: "RESERVA VENCIDA",
    reserva_confirmada: "RESERVA CONFIRMADA",
    estado_modificado: "ESTADO MODIFICADO"
};

function renderHistory(history) {
    const container = $("history-list");

    if (!history.length) {
        container.innerHTML = `
            <div class="empty-state">
                Todavía no hay movimientos registrados.
            </div>
        `;

        return;
    }

    container.innerHTML = history.map(item => {

        const responsible = item.staff_id
            ? staffDirectory[item.staff_id] ||
              item.staff_id
            : "Sistema / sin usuario asociado";

        return `
            <article class="history-item">

                <h3 class="history-name">
                    ${escapeHTML(item.character_name)}
                    · ${escapeHTML(item.group_name)}
                </h3>

                <span class="history-action">
                    ${escapeHTML(
                        ACTION_LABELS[item.action] ||
                        item.action
                    )}
                </span>

                <div class="history-meta">

                    Responsable:
                    ${escapeHTML(responsible)}

                    <br>

                    ${escapeHTML(
                        formatDate(item.performed_at)
                    )}

                </div>

            </article>
        `;
    }).join("");
}

/* NAVEGACIÓN */

function switchPanel(panel) {
    ["reservations", "new", "history"]
        .forEach(name => {

            $(`${name}-panel`).hidden =
                name !== panel;
        });

    document.querySelectorAll(
        ".nav-button"
    ).forEach(button => {

        const active =
            button.dataset.panel === panel;

        button.classList.toggle(
            "active",
            active
        );

        button.setAttribute(
            "aria-pressed",
            String(active)
        );
    });
}

document.querySelectorAll(
    ".nav-button"
).forEach(button => {

    button.addEventListener("click", () => {

        switchPanel(button.dataset.panel);

        if (button.dataset.panel === "history") {
            refreshData();
        }
    });
});

/* RECUPERAR SESIÓN EXISTENTE */

async function initialize() {
    try {
        const { data, error } =
            await db.auth.getSession();

        if (error) throw error;

        if (data.session) {
            await openStaffPanel(
                data.session.user
            );
        }

    } catch (error) {
        closeStaffPanel();

        await db.auth.signOut();

        showMessage(
            "login-message",
            error.message,
            "error"
        );
    }
}

document.addEventListener(
    "visibilitychange",
    () => {
        if (!document.hidden && currentStaff) {
            refreshData();
        }
    }
);

initialize();
