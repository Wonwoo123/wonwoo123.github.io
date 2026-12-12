// Enhance the citation blocks created by the Zotero sync.
for (const code of document.querySelectorAll('pre[id^="bibtex_"] > code')) {
    const tools = document.createElement('span');
    tools.className = 'bibtex-tools';
    tools.innerHTML = `
        <button type="button" class="copy-bibtex">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                 stroke="currentColor" stroke-width="2" aria-hidden="true">
                <rect x="8" y="8" width="13" height="13" rx="2"/>
                <path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2"/>
            </svg>
            Copy BibTeX
        </button>
        <span class="copy-status" role="status"></span>`;
    code.before(tools);

    const status = tools.querySelector('.copy-status');
    let reset;
    function clearStatus() {
        clearTimeout(reset);
        status.textContent = '';
    }
    const toggle = document.querySelector(`[aria-controls="${code.parentElement.id}"]`);
    toggle.addEventListener('click', clearStatus);
    tools.querySelector('button').addEventListener('click', async () => {
        clearStatus();
        try {
            await navigator.clipboard.writeText(code.textContent);
            status.textContent = 'Copied!';
        } catch {
            // Some browsers restrict clipboard access. Select only the citation.
            const selection = window.getSelection();
            const range = document.createRange();
            range.selectNodeContents(code);
            selection.removeAllRanges();
            selection.addRange(range);
            status.textContent = 'Text selected. Use your device’s Copy command.';
        }
        reset = setTimeout(() => { status.textContent = ''; }, 4000);
    });
}
