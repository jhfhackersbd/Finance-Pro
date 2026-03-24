// Common Frontend Logic for FinancePro

document.addEventListener('DOMContentLoaded', () => {
    // Sidebar Toggle
    const sidebar = document.getElementById('sidebar');
    const toggleBtn = document.getElementById('toggleSidebar');
    if (sidebar && toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            sidebar.classList.toggle('collapsed');
            document.querySelectorAll('.sidebar-text').forEach(el => el.classList.toggle('hidden'));
            localStorage.setItem('sidebarCollapsed', sidebar.classList.contains('collapsed'));
        });
        
        // Restore state
        if (localStorage.getItem('sidebarCollapsed') === 'true') {
            sidebar.classList.add('collapsed');
            document.querySelectorAll('.sidebar-text').forEach(el => el.classList.add('hidden'));
        }
    }

    // Theme Management
    const themeSelect = document.getElementById('themeSelect');
    if (themeSelect) {
        themeSelect.addEventListener('change', (e) => {
            applyTheme(e.target.value);
            saveSettings();
        });
    }

    // Notifications
    const notifBtn = document.getElementById('notifBtn');
    const notifDropdown = document.getElementById('notifDropdown');
    if (notifBtn && notifDropdown) {
        notifBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            notifDropdown.classList.toggle('hidden');
            if (!notifDropdown.classList.contains('hidden')) {
                markNotifsRead();
            }
        });
        document.addEventListener('click', () => notifDropdown.classList.add('hidden'));
    }

    // Fetch Initial Data
    fetchUserProfile();
    fetchNotifications();
    fetchSettings();
});

async function fetchUserProfile() {
    try {
        const res = await fetch('/api/user/profile');
        if (!res.ok) throw new Error('Unauthorized');
        const user = await res.json();
        
        const nameEls = ['userName', 'welcomeName'];
        nameEls.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.innerText = user.full_name || user.username;
        });

        const roleEl = document.getElementById('userRole');
        if (roleEl) roleEl.innerText = user.role;

        const avatarEl = document.getElementById('userAvatar');
        if (avatarEl && user.profile_photo) avatarEl.src = '/' + user.profile_photo;

        const adminLink = document.getElementById('adminLink');
        if (adminLink && user.role === 'admin') adminLink.style.display = 'flex';
    } catch (err) {
        console.error(err);
        if (window.location.pathname !== '/login') window.location.href = '/login';
    }
}

async function fetchNotifications() {
    try {
        const res = await fetch('/api/notifications');
        const notifs = await res.json();
        const list = document.getElementById('notifList');
        const badge = document.getElementById('notifBadge');
        
        if (list) {
            if (notifs.length > 0) {
                list.innerHTML = notifs.map(n => `
                    <div class="p-3 rounded-xl ${n.is_read ? 'bg-white/5' : 'bg-primary/10 border-l-4 border-primary'}">
                        <p class="text-sm">${n.message}</p>
                        <p class="text-[10px] text-gray-500 mt-1">${new Date(n.created_at).toLocaleString()}</p>
                    </div>
                `).join('');
                
                const unread = notifs.some(n => !n.is_read);
                if (badge && unread) badge.classList.remove('hidden');
            }
        }
    } catch (err) { console.error(err); }
}

async function markNotifsRead() {
    await fetch('/api/notifications/read', { method: 'POST' });
    const badge = document.getElementById('notifBadge');
    if (badge) badge.classList.add('hidden');
}

async function fetchSettings() {
    try {
        const res = await fetch('/api/settings');
        const settings = await res.json();
        if (settings.theme) {
            applyTheme(settings.theme);
            const select = document.getElementById('themeSelect');
            if (select) select.value = settings.theme;
        }
        if (settings.background_image) {
            document.body.style.backgroundImage = `url('/${settings.background_image}')`;
            document.body.style.backgroundSize = 'cover';
            document.body.style.backgroundAttachment = 'fixed';
        }
    } catch (err) { console.error(err); }
}

function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const colors = {
        dark: { primary: '#00ff9d', bg: '#0a0a0a' },
        light: { primary: '#0088ff', bg: '#f5f5f5' },
        cyber: { primary: '#ff00ff', bg: '#050505' },
        ocean: { primary: '#00d2ff', bg: '#001524' }
    };
    const c = colors[theme] || colors.dark;
    document.documentElement.style.setProperty('--primary', c.primary);
    document.documentElement.style.setProperty('--bg', c.bg);
    if (theme === 'light') {
        document.body.style.color = '#333';
        document.documentElement.style.setProperty('--card-bg', 'rgba(0,0,0,0.05)');
    } else {
        document.body.style.color = 'white';
        document.documentElement.style.setProperty('--card-bg', 'rgba(255,255,255,0.05)');
    }
}

async function saveSettings() {
    const theme = document.getElementById('themeSelect')?.value || 'dark';
    await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme })
    });
}

async function logout() {
    if (confirm('Are you sure you want to logout?')) {
        await fetch('/api/logout', { method: 'POST' });
        window.location.href = '/login';
    }
}

// Utility: Format Currency
function formatCurrency(amt) {
    return new Intl.NumberFormat('en-BD', { style: 'currency', currency: 'BDT' }).format(amt);
}
