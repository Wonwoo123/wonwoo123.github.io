// Build filters from the rendered papers. Without JavaScript the entire list stays visible.
const papers = [...document.querySelectorAll('.papers li[data-area]')];
const lists = document.querySelectorAll('.papers ol');
for (const paper of papers) {
    if (paper.id) shareLinks.paper(paper);
}
const areas = ['All', 'Cluster Algebras', 'TDA', 'Network Science', 'Finance', 'Other'];
const availableAreas = new Map();
const filters = document.createElement('div');
filters.className = 'area-filters';
filters.setAttribute('role', 'group');
filters.setAttribute('aria-label', 'Filter by research area');

function selectArea(area) {
    for (const button of filters.children) {
        button.setAttribute('aria-pressed', String(button.value === area));
    }
    for (const paper of papers) {
        paper.hidden = area !== 'All' && paper.dataset.area !== area;
    }
    for (const list of lists) {
        const empty = !list.querySelector('li:not([hidden])');
        list.hidden = empty;
        list.previousElementSibling.hidden = empty; // Section heading
    }
}

function selectAreaFromURL() {
    const slug = new URLSearchParams(location.search).get('area');
    const area = availableAreas.get(slug) || 'All';
    // Keep a paper linked from Talks visible even if a filter would hide it.
    const target = location.hash && document.getElementById(location.hash.slice(1))?.closest('li[data-area]');
    selectArea(target && target.dataset.area !== area ? 'All' : area);
}

for (const area of areas) {
    const count = area === 'All' ? papers.length : papers.filter(p => p.dataset.area === area).length;
    if (!count) continue;
    const slug = area.toLowerCase().replaceAll(' ', '-');
    availableAreas.set(slug, area);
    const button = document.createElement('button');
    button.type = 'button';
    button.value = area;
    button.textContent = area;
    const label = area === 'TDA' ? 'TDA (Topological Data Analysis)' : area;
    button.setAttribute('aria-label', `${label}, ${count} ${count === 1 ? 'paper' : 'papers'}`);
    if (area === 'TDA') button.title = 'Topological Data Analysis';
    button.addEventListener('click', () => {
        selectArea(area);
        const url = new URL(location.href);
        url.hash = '';
        if (area === 'All') url.searchParams.delete('area');
        else url.searchParams.set('area', slug);
        if (url.href !== location.href) history.pushState(null, '', url);
    });
    filters.append(button);
}

if (filters.childElementCount > 2) {
    document.querySelector('.research-overview').after(filters);
    selectAreaFromURL();
    window.addEventListener('popstate', selectAreaFromURL);
}
