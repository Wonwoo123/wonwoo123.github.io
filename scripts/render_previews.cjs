// Optional design tool. The site and its workflows use the committed PNG files.
// Run with Node, Playwright and Google Chrome when the site branding changes.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const home = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const disk = home.match(/<svg class="triangulation"[\s\S]*?<\/svg>/)[0];
const cards = [
    ['home', '강원우', 'Wonwoo Kang', 'Mathematics at ICMS–Sofia', '#fbf9f2', '#142c46', '#115a99', '#dfedfa'],
    ['research', 'Wonwoo Kang', 'Research', 'Papers and preprints', '#102b47', '#fffdf5', '#97d4ff', '#1d4870'],
    ['talks', 'Wonwoo Kang', 'Talks', 'Conferences and seminars', '#e7f2ef', '#123431', '#006960', '#c4e3db'],
    ['teaching', 'Wonwoo Kang', 'Teaching', 'Courses and recognition', '#e8f1fb', '#142c46', '#145c9c', '#c9def6'],
];

async function render() {
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
        const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
        for (const [slug, byline, title, subtitle, paper, ink, accent, tint] of cards) {
            await page.setContent(`<!doctype html><meta charset="utf-8">
                <style>
                    body { margin: 0; background: ${paper}; color: ${ink}; font-family: system-ui, sans-serif; }
                    main { position: absolute; top: 50%; left: 76px; transform: translateY(-50%); }
                    header { display: flex; align-items: center; gap: 20px; font-size: 34px;
                             font-weight: 600; color: ${accent}; letter-spacing: -0.02em; }
                    header::before { content: ''; width: 58px; height: 4px; background: currentColor; }
                    h1 { font: bold ${slug === 'home' ? 76 : 108}px/1.1 Georgia, serif;
                         letter-spacing: -0.045em; margin: 24px 0; }
                    p { font-size: 34px; margin: 0; letter-spacing: -0.025em; }
                    svg { position: absolute; top: 71px; right: 44px; width: 488px; height: 488px;
                          stroke: ${accent}; fill: none; stroke-width: 1.15; }
                    .disk { fill: ${paper}; stroke-width: 1.6; }
                    .fine-arcs { opacity: 0.75; }
                    .inner-arc { stroke-width: 1.6; }
                    .triangle { fill: ${tint}; stroke-width: 2.4; }
                    .vertex { stroke: ${paper}; fill: ${ink}; stroke-width: 1.6; }
                </style>
                <main>
                    <header lang="${slug === 'home' ? 'ko' : 'en'}">${byline}</header>
                    <h1>${title}</h1>
                    <p>${subtitle}</p>
                </main>
                ${disk}`);
            await page.evaluate(() => document.fonts.ready);
            const gap = await page.evaluate(() =>
                document.querySelector('svg').getBoundingClientRect().left -
                document.querySelector('main').getBoundingClientRect().right);
            if (gap < 32) throw new Error(`Insufficient text clearance on ${slug} (${gap}px)`);
            await page.screenshot({ path: path.join(root, 'Images', 'preview-' + slug + '.png') });
        }
    } finally {
        await browser.close();
    }
}

render().catch(error => { console.error(error); process.exitCode = 1; });
