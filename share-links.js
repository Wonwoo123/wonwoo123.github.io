// Restore illustrations opened from existing links without changing the research filter.
const shareLinks = (() => {
    const illustrations = new Map();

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

    function illustration(dialog, trigger, { restore, aliases = [], open = () => dialog.showModal() }) {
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
    return { illustration };
})();
