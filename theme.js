// Apply the saved preference before the stylesheet loads to avoid a flash.
(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    let preference = 'system';
    try {
        const saved = localStorage.getItem('theme');
        if (saved === 'light' || saved === 'dark') preference = saved;
    } catch { /* Storage can be disabled. */ }

    function applyTheme() {
        const automatic = system.matches ? 'dark' : 'light';
        document.documentElement.dataset.theme = preference === 'system' ? automatic : preference;
    }

    applyTheme();
    system.addEventListener('change', applyTheme);

    document.addEventListener('DOMContentLoaded', () => {
        const picker = document.createElement('fieldset');
        picker.className = 'theme-picker';
        picker.setAttribute('aria-label', 'Color theme');
        const icons = {
            light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
            system: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4m-4 0h8"/>',
            dark: '<path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>',
        };
        for (const [value, icon] of Object.entries(icons)) {
            const label = document.createElement('label');
            label.title = value === 'system' ? 'Use system theme' : value === 'light' ? 'Light mode' : 'Dark mode';
            label.innerHTML = `
                <input type="radio" name="theme" value="${value}" aria-label="${label.title}">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>`;
            label.querySelector('input').checked = preference === value;
            picker.append(label);
        }
        picker.addEventListener('change', event => {
            preference = event.target.value;
            applyTheme();
            try {
                localStorage.setItem('theme', preference);
            } catch { /* The theme still works on this page. */ }
        });
        document.querySelector('.site-header').append(picker);
    });
})();
