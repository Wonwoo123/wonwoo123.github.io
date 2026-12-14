// Paper links point to ordinary HTML anchors. Illustration settings stay in
// the fragment so they never affect the page's area filter or server request.
const shareLinks = (() => {
    const illustrations = new Map();

    function linkTo(id, settings = {}) {
        const url = new URL(location.pathname, location.href);
        const params = new URLSearchParams();
        for (const [key, value] of Object.entries(settings)) {
            if (value == null || value === false || value === '') continue;
            params.set(key, value === true ? '1' : value);
        }
        const query = params.toString();
        url.hash = id + (query ? '?' + query : '');
        return url.href;
    }

    function manualCopy(url) {
        // A separate dialog keeps the selected URL usable even inside a modal.
        const prompt = document.createElement('dialog');
        prompt.className = 'manual-copy';
        prompt.setAttribute('aria-label', 'Copy link');
        prompt.innerHTML = `
            <form method="dialog">
                <label>Copy this link<input readonly autofocus></label>
                <button type="submit">Done</button>
            </form>`;
        const input = prompt.querySelector('input');
        input.value = url;
        input.addEventListener('click', () => input.select());
        prompt.addEventListener('close', () => prompt.remove(), { once: true });
        document.body.append(prompt);
        prompt.showModal();
        input.select();
    }

    function copyButton(name, getURL) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'share-link';
        button.title = 'Copy link to ' + name;
        button.setAttribute('aria-label', button.title);
        button.innerHTML = `
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                <path d="M10 13.8a5 5 0 0 0 7.3.2l3-3a5 5 0 0 0-7.1-7.1l-1.6 1.6M14 10.2a5 5 0 0 0-7.3-.2l-3 3a5 5 0 0 0 7.1 7.1l1.6-1.6"/>
            </svg>
            <span role="status">Copy link</span>`;
        const label = button.querySelector('span');
        const icon = button.querySelector('path');
        const chain = icon.getAttribute('d');
        let reset;
        button.addEventListener('click', async () => {
            const url = getURL();
            try {
                await navigator.clipboard.writeText(url);
            } catch {
                manualCopy(url);
                return;
            }
            clearTimeout(reset);
            label.textContent = 'Copied!';
            icon.setAttribute('d', 'M4 13l5 5L20 6');
            reset = setTimeout(() => {
                label.textContent = 'Copy link';
                icon.setAttribute('d', chain);
            }, 2000);
        });
        return button;
    }

    function paper(row) {
        const button = copyButton(row.querySelector('h3').textContent, () => linkTo(row.id));
        const links = row.querySelector('.paper-files') || row.querySelector('.paper-actions');
        if (links) links.append(button);
        else row.querySelector('h3').after(button);
    }

    function openLink() {
        const [id, settings] = location.hash.slice(1).split('?', 2);
        const target = illustrations.get(id);
        // Also handle a link followed in an already open tab.
        for (const dialog of document.querySelectorAll('dialog[open]')) {
            if (illustrations.has(dialog.id) && dialog !== target?.dialog) dialog.close();
        }
        if (!target) return;
        const { dialog, trigger, restore } = target;
        const params = new URLSearchParams(settings);
        restore(params, id);
        dialog.querySelector('details').open = params.get('details') === '1';
        if (!dialog.open) {
            trigger.focus({ preventScroll: true });
            target.open();
        }
        dialog.scrollTop = 0;
    }

    function illustration(dialog, trigger, { state, restore, aliases = [], open = () => dialog.showModal() }) {
        const button = copyButton(dialog.querySelector('h2').textContent, () =>
            linkTo(dialog.id, { ...state(), details: dialog.querySelector('details').open }));
        dialog.querySelector('button[type="submit"]').before(button);

        for (const id of [dialog.id, ...aliases]) {
            illustrations.set(id, { dialog, trigger, restore, open });
        }
        const linked = () => illustrations.get(location.hash.slice(1).split('?')[0])?.dialog === dialog;
        dialog.addEventListener('close', () => {
            if (!dialog.open && linked()) {
                history.replaceState(history.state, '', location.pathname + location.search);
            }
        });
        if (linked()) openLink();
    }

    window.addEventListener('hashchange', openLink);
    return { paper, illustration };
})();
