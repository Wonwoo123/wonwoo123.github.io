const email = document.querySelector('.email a');
const copyButton = document.querySelector('.email button');
const copyStatus = document.querySelector('.email [role="status"]');
let resetStatus;

copyButton.hidden = false;
copyButton.addEventListener('click', async () => {
    clearTimeout(resetStatus);
    try {
        await navigator.clipboard.writeText(email.textContent);
        copyStatus.textContent = 'Copied!';
    } catch {
        // Keep the address easy to copy if the browser blocks clipboard access.
        window.getSelection().selectAllChildren(email);
        copyStatus.textContent = 'Email selected. Use your device’s Copy command.';
    }
    resetStatus = setTimeout(() => {
        copyStatus.textContent = '';
    }, 4000);
});
