/**
 * LastMile — API Utility
 * Centralised fetch wrapper that always sends credentials (cookies)
 * and handles common error shapes.
 */

const API_BASE = '/api';

/**
 * Core fetch wrapper
 * @param {string} endpoint - path after /api (e.g. '/auth/login')
 * @param {object} options  - standard fetch options
 * @returns {Promise<{ok: boolean, data: object}>}
 */
async function apiFetch(endpoint, options = {}) {
    const defaults = {
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
    };
    const config = { ...defaults, ...options, headers: { ...defaults.headers, ...(options.headers || {}) } };
    if (config.body && typeof config.body === 'object') {
        config.body = JSON.stringify(config.body);
    }

    try {
        const res = await fetch(API_BASE + endpoint, config);
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok, status: res.status, data };
    } catch (err) {
        return { ok: false, status: 0, data: { message: 'Network error — please check your connection.' } };
    }
}

// ── Auth ────────────────────────────────────────────────────
const Auth = {
    register: (body) => apiFetch('/auth/register', { method: 'POST', body }),
    login:    (body) => apiFetch('/auth/login',    { method: 'POST', body }),
    logout:   ()     => apiFetch('/auth/logout',   { method: 'GET'        }),
    getMe:    ()     => apiFetch('/auth/get-me',   { method: 'GET'        }),
    getUsers: (role) => apiFetch(`/auth/users${role ? '?role=' + role : ''}`, { method: 'GET' }),
    assignZone: (body) => apiFetch('/auth/assign-zone', { method: 'PATCH', body })
};

// ── Orders ──────────────────────────────────────────────────
const Orders = {
    estimate:   (body)              => apiFetch('/orders/estimate',           { method: 'POST',  body }),
    create:     (body)              => apiFetch('/orders/create',             { method: 'POST',  body }),
    myOrders:   ()                  => apiFetch('/orders/my-orders',          { method: 'GET'        }),
    agentOrders:()                  => apiFetch('/orders/agent-orders',       { method: 'GET'        }),
    allOrders:  (params = {})       => apiFetch('/orders/all?' + new URLSearchParams(params), { method: 'GET' }),
    timeline:   (id)                => apiFetch(`/orders/${id}/timeline`,     { method: 'GET'        }),
    updateStatus:(id, body)         => apiFetch(`/orders/${id}/status`,       { method: 'PATCH', body }),
    assign:     (id, body)          => apiFetch(`/orders/${id}/assign`,       { method: 'POST',  body }),
    reschedule: (id, body)          => apiFetch(`/orders/${id}/reschedule`,   { method: 'POST',  body })
};

// ── Zones ───────────────────────────────────────────────────
const Zones = {
    getAll:  ()        => apiFetch('/zones',          { method: 'GET'        }),
    create:  (body)    => apiFetch('/zones/create',   { method: 'POST', body }),
    update:  (id,body) => apiFetch(`/zones/${id}`,    { method: 'PATCH', body })
};

// ── Rate Cards ──────────────────────────────────────────────
const RateCards = {
    getAll:  ()        => apiFetch('/ratecards',         { method: 'GET'        }),
    create:  (body)    => apiFetch('/ratecards/create',  { method: 'POST', body }),
    update:  (id,body) => apiFetch(`/ratecards/${id}`,   { method: 'PATCH', body })
};

// ── Helpers ─────────────────────────────────────────────────

/** Show an alert element with a message */
function showAlert(el, message, type = 'error') {
    el.className = `alert alert-${type} show`;
    el.textContent = message;
    if (type === 'success') {
        setTimeout(() => { el.classList.remove('show'); }, 4000);
    }
}

/** Map status string to badge CSS class */
function statusBadge(status) {
    const map = {
        'Placed': 'badge-placed',
        'Assigned': 'badge-assigned',
        'Picked Up': 'badge-picked',
        'In Transit': 'badge-transit',
        'Out for Delivery': 'badge-out',
        'Delivered': 'badge-delivered',
        'Failed': 'badge-failed',
        'Rescheduled': 'badge-rescheduled'
    };
    return `<span class="badge ${map[status] || ''}">${status}</span>`;
}

/** Format ISO date string */
function fmtDate(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Truncate MongoDB ObjectId for display */
function shortId(id) {
    return id ? id.toString().slice(-8).toUpperCase() : '—';
}

/** Get current user from sessionStorage */
function getCurrentUser() {
    try { return JSON.parse(sessionStorage.getItem('lm_user')); } catch { return null; }
}

/** Redirect if not authenticated */
async function requireAuth(allowedRoles = []) {
    const { ok, data } = await Auth.getMe();
    if (!ok) { window.location.href = '/index.html'; return null; }
    if (allowedRoles.length && !allowedRoles.includes(data.user.role)) {
        window.location.href = '/index.html';
        return null;
    }
    sessionStorage.setItem('lm_user', JSON.stringify(data.user));
    return data.user;
}

/** Populate sidebar user info */
function populateSidebar(user) {
    const avatarEl = document.getElementById('sidebarAvatar');
    const nameEl   = document.getElementById('sidebarName');
    const roleEl   = document.getElementById('sidebarRole');
    if (avatarEl) avatarEl.textContent = user.username.charAt(0).toUpperCase();
    if (nameEl)   nameEl.textContent   = user.username;
    if (roleEl)   roleEl.textContent   = user.role;
}

/** Logout handler */
async function handleLogout() {
    await Auth.logout();
    sessionStorage.removeItem('lm_user');
    window.location.href = '/index.html';
}
