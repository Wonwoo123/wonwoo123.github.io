(() => {
    const overview = document.querySelector('.illustration-links');
    const dialog = document.createElement('dialog');
    if (!overview || !dialog.showModal || typeof snakeGraphs === 'undefined') return;

    dialog.id = 'unimodality-demo';
    dialog.setAttribute('aria-labelledby', 'rank-title');
    dialog.setAttribute('aria-describedby', 'rank-hint');
    dialog.setAttribute('closedby', 'any');
    dialog.innerHTML = `
        <form method="dialog" class="rank-head">
            <h2 id="rank-title">Unimodality</h2>
            <button type="submit" aria-label="Close unimodality" autofocus>×</button>
        </form>
        <div class="rank-cases" role="group" aria-label="Choose a fence">
            <button type="button">Plain</button>
            <button type="button">Singly notched</button>
            <button type="button">Doubly notched</button>
        </div>
        <div class="rank-overview">
            <div class="rank-context">
                <select id="rank-example" aria-label="Polygon and arc"></select>
                <p id="rank-hint" aria-live="polite"></p>
            </div>
            <section class="rank-source">
                <h3>Triangulation</h3>
                <svg class="snake-polygon" viewBox="-136 -136 272 272" role="img"></svg>
            </section>
            <div class="rank-figures">
                <section>
                    <h3>Order ideal</h3>
                    <div class="rank-poset" role="group" aria-label="Toggle vertices of the order ideal"></div>
                </section>
                <section>
                    <h3 id="rank-matching"></h3>
                    <svg class="rank-graph" role="img"></svg>
                </section>
            </div>
        </div>
        <p class="rank-legend" aria-live="polite"></p>
        <div class="rank-tools">
            <div>
                <button type="button" aria-label="Previous ideal of this size">‹</button>
                <span id="rank-status" role="status" aria-atomic="true"></span>
                <button type="button" aria-label="Next ideal of this size">›</button>
            </div>
            <button type="button" id="rank-clear">Clear ideal</button>
        </div>
        <div class="rank-options">
            <h3>Rank polynomial</h3>
            <label><input id="rank-principal" type="checkbox" autocomplete="off"> Show principal coefficients</label>
        </div>
        <div class="rank-equation" role="group" aria-label="Select a term of the rank polynomial"></div>
        <div class="rank-weights" hidden></div>
        <div class="rank-chart" role="group" aria-label="Number of order ideals by size"></div>
        <p class="rank-caption"></p>
        <details>
            <summary>Why is this unimodal?</summary>
            <p class="rank-plain">Each crossing of the orange arc with a blue diagonal gives one vertex in the fence and one tile in the snake graph. Both carry the name of the crossed diagonal.</p>
            <p>Select lower neighbors first and remove vertices from the top down. The blue vertices form an order ideal, so they include everything below them along the connecting lines. The shaded tiles show that ideal in the matching.</p>
            <p class="rank-cut" hidden>Each dashed line in the fence adds an order relation at a notch. The loop graph is shown cut open. For a good matching, at least one edge in each pair joined by a dashed curve must be blue. See <a href="https://arxiv.org/pdf/2006.13218#page=10" target="_blank" rel="noopener noreferrer">Wilson, §3.2</a>.</p>
            <p>Set the initial cluster variables to 1. Each selected vertex contributes a factor <var>y<sub>i</sub></var>. Setting every <var>y<sub>i</sub></var> to <var>q</var> gives <var>q</var><sup>k</sup> for an ideal of size <var>k</var>. Its coefficient <var>r</var><sub>k</sub> counts those ideals.</p>
            <p class="rank-sum" hidden></p>
            <p>The coefficients are unimodal if they rise to a peak and then fall, with ties allowed.</p>
            <p class="rank-sequence"></p>
            <h3>Almost interlacing</h3>
            <p>A unimodal sequence is almost interlacing if it also satisfies the comparisons below. Select an inequality to mark the two bars.</p>
            <div class="rank-pairs" role="group" aria-label="Compare ranks"></div>
            <p>See <a href="https://arxiv.org/pdf/2508.04396#page=9" target="_blank" rel="noopener noreferrer">Kang, Lee and Lim, §§3–4</a> for the definitions and proofs.</p>
        </details>`;

    const get = selector => dialog.querySelector(selector);
    const cases = [...dialog.querySelectorAll('.rank-cases button')];
    const select = get('#rank-example');
    const polygon = get('.rank-source .snake-polygon');
    const poset = get('.rank-poset');
    const graph = get('.rank-graph');
    const equation = get('.rank-equation');
    const chart = get('.rank-chart');
    const weights = get('.rank-weights');
    const principal = get('#rank-principal');
    const legend = get('.rank-legend');
    const arrows = dialog.querySelectorAll('.rank-tools div button');
    const clear = get('#rank-clear');
    const pairs = get('.rank-pairs');
    const polygons = ['Pentagon', 'Hexagon', 'Heptagon'];
    const examples = snakeGraphs.examples.flatMap((example, i) =>
        snakeGraphs.availableArcs(example).map(arc => ({ example, arc, name: polygons[i] + ' · ' + arc })));
    select.replaceChildren(...examples.map(({ name }, i) => new Option(name, i)));
    const defaultExample = examples.findIndex(item => item.name === 'Hexagon · BE');
    select.value = defaultExample;

    // Each bit records one selected vertex. A cover [lo, hi] requires lo
    // whenever hi is selected. Equal labels in different examples stay local.
    const has = (mask, i) => !!(mask & (1 << i));
    const valid = (mask, covers) => covers.every(([lo, hi]) => !has(mask, hi) || has(mask, lo));
    const members = (items, mask) => items.filter((_, i) => has(mask, i));
    const list = items => new Intl.ListFormat('en').format(items);

    function plainFence({ example, arc }) {
        const net = snakeGraphs.graphFor(example, arc);
        const matchings = snakeGraphs.findMatchings(net);
        const masks = matchings.map(m => m.height.reduce((mask, t) => mask | (1 << t.step), 0));
        const covers = [];
        const points = [[0, 0]];
        // Neighboring tiles are comparable. The lower one occurs in every
        // height set containing the upper one, including the smallest such set.
        for (let i = 1; i < net.tiles.length; i++) {
            const rising = masks.every(mask => !has(mask, i) || has(mask, i - 1));
            covers.push(rising ? [i - 1, i] : [i, i - 1]);
            points.push([i, points[i - 1][1] + (rising ? 1 : -1)]);
        }
        const labels = net.tiles.map(tile => tile.name);
        const cells = net.tiles.map(t => [t.x, t.y]);
        const key = ({ a, b }) => (a.x + b.x) + ',' + (a.y + b.y);
        return { labels, covers, points, cells, masks, tiles: net.tiles, cuts: [],
            matching: mask => new Set(matchings[masks.indexOf(mask)].chosen.map(key)) };
    }

    // Definition 19 in Kang–Lee–Lim. The compositions (2,2,1) and
    // (2,2,2,2) add one or two three-spoke ends to τ₁ > τ₂ < τ₃.
    // These are abstract loop fences, independent of the polygon selector.
    function loopFence(double) {
        const n = double ? 9 : 6;
        const labels = ['σ₁', 'σ₂', 'σ₃', 'τ₁', 'τ₂', 'τ₃', 'η₃', 'η₂', 'η₁'].slice(0, n);
        const points = [[1,0],[0,1],[1,2],[2,1],[3,0],[4,1],[5,2],[6,1],[5,0]].slice(0, n);
        const covers = [[0,1],[1,2],[3,2],[4,3],[4,5]];
        if (double) covers.push([5,6],[7,6],[8,7]);
        covers.push([0,3]);
        if (double) covers.push([8,5]);
        const masks = Array.from({ length: 1 << n }, (_, mask) => mask).filter(mask => valid(mask, covers));

        // Cut open at the west edges of 1 and 4 and the east edges of 6 and 9.
        // On the strip, the symmetric difference from the minimum matching
        // is the boundary of the selected tiles. Interior edges cancel twice.
        const cells = [[0,4],[1,4],[1,3],[1,2],[2,2],[3,2],[3,1],[3,0],[4,0]]
            .slice(0, n).map(([x, y]) => [x, double ? y : y - 2]);
        const cuts = [[0, 3, -1]];
        const minimum = [[0,0],[0,2],[1,1],[3,3],[4,2],[4,0],[5,1]];
        if (double) {
            cuts.push([8, 5, 1]);
            minimum.push([7,3],[8,2],[8,0]);
        }
        function matching(mask) {
            const chosen = new Set(minimum.map(([tile, side]) => sides(cells[tile])[side]));
            for (const cell of members(cells, mask)) {
                for (const key of sides(cell)) {
                    if (!chosen.delete(key)) chosen.add(key);
                }
            }
            return chosen;
        }
        return { labels, covers, points, cells, masks, cuts, matching };
    }

    // Doubled midpoints are unique keys for the top, right, bottom and left edges.
    function sides([x, y]) {
        return [[1,0],[2,1],[1,2],[0,1]].map(([u, v]) => (2 * x + u) + ',' + (2 * y + v));
    }

    let fence, ranks, current;
    const rankOf = mask => members(fence.labels, mask).length;
    const power = k => k === 0 ? '1' : '<var>q</var>' + (k === 1 ? '' : `<sup>${k}</sup>`);
    const term = k => (ranks[k].length > 1 ? ranks[k].length : '') + power(k);
    const monomial = mask => members(fence.labels, mask)
        .map(name => `<var>y<sub>${name}</sub></var>`).join(' ') || '1';

    function drawContext() {
        const notches = fence.cuts.length;
        const hint = get('#rank-hint');
        select.hidden = get('.rank-source').hidden = get('.rank-plain').hidden = !!notches;
        get('.rank-cut').hidden = !notches;
        if (notches) {
            hint.textContent = notches === 1
                ? 'τ labels crossed arcs. σ labels the spokes at the puncture.'
                : 'τ labels crossed arcs. σ and η label the spokes at the two punctures.';
            return;
        }
        const { example, arc } = examples[select.value];
        const crossed = snakeGraphs.drawPolygon(polygon, example, arc, fence.tiles);
        hint.innerHTML = `Arc <strong>${arc}</strong> joins vertices ${arc[0]} and ${arc[1]}. It crosses <b>${crossed}</b>.`;
    }

    function drawPoset() {
        const { points, labels, covers } = fence;
        const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
        const top = Math.max(...ys), height = top - Math.min(...ys);
        const width = Math.max(...xs);
        const coords = points.map(([x, y]) => [width ? 100 * x / width : 50, height ? 100 * (top - y) / height : 50]);
        poset.style.setProperty('--steps', width);
        poset.style.setProperty('--levels', Math.max(1, height));
        poset.innerHTML = `<svg aria-hidden="true">${covers.map(([lo, hi], i) => {
            const [x, y] = coords[lo], [u, v] = coords[hi];
            return `<line x1="${x}%" y1="${y}%" x2="${u}%" y2="${v}%" class="${i >= labels.length - 1 ? 'extra' : ''}"/>`;
        }).join('')}</svg>`;
        coords.forEach(([x, y], i) => {
            const button = document.createElement('button');
            button.style.left = x + '%';
            button.style.top = y + '%';
            button.textContent = labels[i];
            if (!fence.cuts.length) {
                const diagonal = polygon.querySelectorAll('.crossed')[i];
                const highlight = () => diagonal.classList.add('highlight');
                const unhighlight = () => diagonal.classList.remove('highlight');
                button.addEventListener('pointerenter', highlight);
                button.addEventListener('pointerleave', unhighlight);
                button.addEventListener('focus', highlight);
                button.addEventListener('blur', unhighlight);
            }
            button.addEventListener('click', () => {
                const next = current ^ (1 << i);
                if (valid(next, covers)) return showIdeal(next);
                const adding = !has(current, i);
                const needed = covers.filter(([lo, hi]) => has(next, hi) && !has(next, lo))
                    .map(([lo, hi]) => labels[adding ? lo : hi]);
                legend.textContent = (adding ? 'Add ' : 'Remove ') + list(needed) + ' before ' + labels[i] + '.';
            });
            poset.append(button);
        });
    }

    function drawMatching() {
        const { cells, labels, cuts, masks, matching } = fence;
        const chosen = matching(current);
        const w = 1 + Math.max(...cells.map(p => p[0]));
        const h = 1 + Math.max(...cells.map(p => p[1]));
        const number = masks.indexOf(current) + 1;
        const title = `${cuts.length ? 'Good matching' : 'Matching'} ${number} of ${masks.length}`;
        get('#rank-matching').textContent = title;
        graph.setAttribute('aria-label', title + '. Shaded tiles: ' + (list(members(labels, current)) || 'none'));
        const pad = cuts.length ? 0.62 : 0.14;
        graph.setAttribute('viewBox', `-${pad} -0.15 ${w + pad * 2} ${h + 0.3}`);
        graph.style.setProperty('--width', w + 2 * pad);
        const faces = cells.map(([x, y], i) =>
            `<rect x="${x}" y="${y}" width="1" height="1" class="${has(current, i) ? 'shaded' : ''}"/>
             <text x="${x + 0.5}" y="${y + 0.5}">${labels[i]}</text>`);
        const dots = new Set();
        const lines = [...new Set(cells.flatMap(sides))].map(key => {
            const [x, y] = key.split(',').map(Number);
            const dx = x % 2, dy = y % 2;
            const a = [(x - dx) / 2, (y - dy) / 2], b = [(x + dx) / 2, (y + dy) / 2];
            dots.add(a.join(',')).add(b.join(','));
            return `<path class="${chosen.has(key) ? 'matched' : ''}" d="M${a}L${b}"/>`;
        });
        const joins = cuts.map(([a, b, side]) => {
            const endpoint = i => [cells[i][0] + (side > 0 ? 1 : 0), cells[i][1] + 0.5];
            const [x, y] = endpoint(a), [u, v] = endpoint(b);
            const outer = (side > 0 ? w : 0) + side * 0.75;
            return `<path class="cut" d="M${x},${y} C${outer},${y} ${outer},${v} ${u},${v}"/>`;
        });
        const corners = [...dots].map(point => {
            const [x, y] = point.split(',');
            return `<circle cx="${x}" cy="${y}" r="0.07"/>`;
        });
        graph.innerHTML = [...faces, ...joins, ...lines, ...corners].join('');
    }

    function chooseRank(k) {
        const group = ranks[k];
        showIdeal(group[(group.indexOf(current) + 1) % group.length]);
    }

    function drawRanks() {
        const counts = ranks.map(group => group.length);
        const peak = Math.max(...counts);
        const peaks = counts.flatMap((count, i) => count === peak ? [i] : []);
        equation.innerHTML = '<span><var>R</var>(<var>q</var>) =</span>';
        chart.replaceChildren();
        const total = fence.masks.length;
        ranks.forEach((group, k) => {
            const count = counts[k];
            const label = `Rank ${k}, ${count} ${count === 1 ? 'ideal' : 'ideals'}`;
            const part = document.createElement('span');
            part.innerHTML = (k ? '+ ' : '') + `<button type="button" aria-label="${label}">${term(k)}</button>`;
            const bar = document.createElement('button');
            bar.setAttribute('aria-label', label);
            bar.style.setProperty('--height', count / peak);
            bar.innerHTML = `<span>${count}</span><i></i><span>${k}</span>`;
            bar.title = part.title = label;
            part.querySelector('button').addEventListener('click', () => chooseRank(k));
            bar.addEventListener('click', () => chooseRank(k));
            equation.append(part);
            chart.append(bar);
        });
        const peakText = peaks.length === counts.length ? 'One ideal at every rank'
            : `Peak at ${peaks.length === 1 ? 'rank' : 'ranks'} ${list(peaks.map(String))}`;
        get('.rank-caption').innerHTML = `<strong>${total} ideals</strong> · ${peakText}. Tap a bar to cycle through its ideals.`;
        get('.rank-sequence').innerHTML = counts.map((count, i) => {
            const sign = !i ? '' : counts[i - 1] === count ? ' = ' : counts[i - 1] < count ? ' ≤ ' : ' ≥ ';
            return sign + (count === peak ? `<strong>${count}</strong>` : count);
        }).join('');

        // Ineq A in §4 uses degree n+1. Our N is the degree itself.
        const N = counts.length - 1;
        pairs.replaceChildren();
        for (let i = 0; i < Math.floor(N / 2); i++) {
            for (const [a, b] of [[i, N - 1 - i], [N - i, i + 1]]) {
                const button = document.createElement('button');
                button.setAttribute('aria-pressed', 'false');
                button.innerHTML = `<var>r</var><sub>${a}</sub> ≤ <var>r</var><sub>${b}</sub> &nbsp; (${counts[a]} ≤ ${counts[b]})`;
                button.addEventListener('click', () => {
                    const active = button.getAttribute('aria-pressed') !== 'true';
                    clearComparison();
                    if (active) {
                        button.setAttribute('aria-pressed', 'true');
                        chart.children[a].classList.add('compare');
                        chart.children[b].classList.add('compare');
                        chart.scrollIntoView({ block: 'nearest' });
                    }
                });
                pairs.append(button);
            }
        }
        if (N === 1) pairs.textContent = 'There are no extra comparisons for a single vertex.';
        return ranks[peaks[Math.floor(peaks.length / 2)]][0];
    }

    function clearComparison() {
        for (const bar of chart.children) bar.classList.remove('compare');
        for (const button of pairs.children) button.setAttribute('aria-pressed', 'false');
    }

    function showIdeal(mask) {
        current = mask;
        clearComparison();
        const k = rankOf(mask);
        const group = ranks[k];
        poset.querySelectorAll('button').forEach((button, i) => {
            const selected = has(mask, i);
            const canToggle = valid(mask ^ (1 << i), fence.covers);
            button.setAttribute('aria-pressed', String(selected));
            button.setAttribute('aria-disabled', String(!canToggle));
            button.title = (selected ? 'Remove ' : 'Add ') + fence.labels[i];
            button.setAttribute('aria-label', button.title);
        });
        drawMatching();
        legend.innerHTML = '<span>+</span> Add &nbsp; <span>−</span> Remove &nbsp; · &nbsp; ' +
            (fence.cuts.length ? 'Dashed lines mark notches.' : 'Shaded tiles form the ideal.');
        get('#rank-status').textContent = `Rank ${k} · Ideal ${group.indexOf(mask) + 1} of ${group.length}`;
        clear.disabled = mask === 0;
        for (const arrow of arrows) arrow.disabled = group.length === 1;
        equation.querySelectorAll('button').forEach((button, i) => {
            button.setAttribute('aria-pressed', String(i === k));
            chart.children[i].setAttribute('aria-pressed', String(i === k));
        });
        weights.hidden = !principal.checked;
        const sum = get('.rank-sum');
        sum.hidden = !principal.checked || group.length === 1;
        if (principal.checked) {
            weights.innerHTML = `<span>${monomial(mask)}</span> <span>→ ${power(k)} when <var>y<sub>i</sub></var> = <var>q</var></span>`;
            if (!sum.hidden) {
                const terms = group.map(m => `<span class="${mask === m ? 'selected' : ''}">${monomial(m)}</span>`);
                sum.innerHTML = `At rank ${k}, the ${group.length} ideals contribute<br>${terms.join(' + ')} → ${term(k)}.`;
            }
        }
    }

    function chooseFence(kind, index = -1) {
        cases.forEach((button, i) => button.setAttribute('aria-pressed', String(i === kind)));
        get('details').open = false;
        dialog.classList.toggle('notched', !!kind);
        fence = kind ? loopFence(kind === 2) : plainFence(examples[select.value]);
        ranks = Array.from({ length: fence.labels.length + 1 }, () => []);
        for (const mask of fence.masks) ranks[rankOf(mask)].push(mask);
        fence.masks = ranks.flat();
        drawContext();
        drawPoset();
        const peakIdeal = drawRanks();
        showIdeal(fence.masks[index] ?? peakIdeal);
        dialog.scrollTop = 0;
    }

    cases.forEach((button, i) => button.addEventListener('click', () => chooseFence(i)));
    select.addEventListener('change', () => chooseFence(0));
    principal.addEventListener('change', () => showIdeal(current));
    clear.addEventListener('click', () => {
        showIdeal(0);
        poset.querySelector('[aria-disabled="false"]').focus({ preventScroll: true });
    });
    arrows.forEach((button, i) => button.addEventListener('click', () => {
        const group = ranks[rankOf(current)];
        showIdeal(group[(group.indexOf(current) + (i ? 1 : -1) + group.length) % group.length]);
    }));
    get('details').addEventListener('toggle', event => {
        if (!event.currentTarget.open) clearComparison();
    });

    function open(linked = false) {
        if (linked) {
            const { example, arc, index } = snakeGraphs.selection();
            select.value = examples.findIndex(item => item.example === example && item.arc === arc);
            principal.checked = document.querySelector('#snake-coefficients').checked;
            chooseFence(0, index);
        } else if (!fence) chooseFence(0);
        dialog.showModal();
        dialog.scrollTop = 0;
    }

    function addTrigger(parent, label) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'rank-trigger';
        button.setAttribute('aria-controls', dialog.id);
        button.setAttribute('aria-haspopup', 'dialog');
        button.innerHTML = `<svg width="20" height="18" viewBox="0 0 20 18" aria-hidden="true">
            <path d="M3 16V10 M10 16V2 M17 16V6" fill="none" stroke="currentColor" stroke-width="4"/>
        </svg>${label}`;
        button.addEventListener('click', () => open(false));
        parent.append(button);
        return button;
    }

    document.body.append(dialog);
    const trigger = addTrigger(overview, 'Explore unimodality');
    const paper = document.querySelector('#unimodality .paper-actions');
    if (paper) addTrigger(paper, 'Explore unimodality');
    const link = document.createElement('button');
    link.type = 'button';
    link.id = 'snake-to-ranks';
    link.setAttribute('aria-controls', dialog.id);
    link.setAttribute('aria-haspopup', 'dialog');
    link.textContent = 'Explore the rank polynomial →';
    link.addEventListener('click', () => open(true));
    document.querySelector('.snake-count').after(link);

    shareLinks.illustration(dialog, trigger, {
        state() {
            const { example, arc } = examples[select.value];
            const comparison = [...pairs.children].findIndex(b => b.getAttribute('aria-pressed') === 'true');
            return {
                ...(fence.cuts.length ? { notches: fence.cuts.length } : { sides: example.vertices.length, arc }),
                matching: fence.masks.indexOf(current) + 1,
                principal: principal.checked,
                comparison: comparison < 0 ? null : comparison + 1
            };
        },
        restore(params) {
            const index = examples.findIndex(({ example, arc }) =>
                String(example.vertices.length) === params.get('sides') && arc === params.get('arc'));
            select.value = index < 0 ? defaultExample : index;
            principal.checked = params.get('principal') === '1';
            const notches = params.get('notches');
            const kind = notches === '2' ? 2 : notches === '1' ? 1 : 0;
            chooseFence(kind, Number(params.get('matching')) - 1);
            if (params.get('details') === '1') {
                pairs.children[Number(params.get('comparison')) - 1]?.click();
            }
        }
    });
})();
