// Keep the direct image link for browsers without modal dialogs and for new tabs.
const viewer = document.getElementById('photo-viewer');
if (typeof viewer.showModal === 'function') {
    const link = document.querySelector('.photo-link');
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (!viewer.querySelector('img')) {
            const photo = new Image(1280, 719);
            photo.alt = 'A collage of wine and whisky bottles, glasses, and a wine tasting.';
            photo.src = link.href;
            viewer.append(photo);
        }
        viewer.showModal();
    });
}
