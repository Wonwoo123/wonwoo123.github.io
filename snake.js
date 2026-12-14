const snakeGraphs = (() => {
    const overview = document.querySelector('.illustration-links');
    const dialog = document.createElement('dialog');
    if (!overview || typeof dialog.showModal !== 'function') return;

    dialog.id = 'snake-graphs';
    dialog.setAttribute('aria-labelledby', 'snake-title');
    dialog.setAttribute('aria-describedby', 'snake-instructions');
    dialog.setAttribute('closedby', 'any');
    dialog.innerHTML = `
        <form method="dialog" class="snake-header">
            <h2 id="snake-title">Snake graphs</h2>
            <button type="submit" aria-label="Close snake graphs" autofocus>×</button>
        </form>
        <div class="snake-choices">
            <div role="group" aria-label="Choose a triangulation">
                <button type="button">Pentagon</button>
                <button type="button">Hexagon</button>
                <button type="button">Heptagon</button>
            </div>
            <label><span>Arc</span> <select id="snake-arc" aria-label="Arc"></select></label>
        </div>
        <div class="snake-intro">
            <p id="snake-crossings"></p>
            <button type="button" id="snake-replay" aria-label="Replay tile construction">▷ Replay</button>
        </div>
        <div class="snake-figures">
            <svg class="snake-polygon" viewBox="-132 -132 264 264" role="img"></svg>
            <div class="snake-graph" role="group" aria-label="Select edges or flip a tile"></div>
        </div>
        <p id="snake-instructions">A perfect matching covers each dot once. Select edges or tap ↻ to flip a pair.</p>
        <div class="snake-tools">
            <div class="snake-nav">
                <button type="button" aria-label="Previous matching">‹</button>
                <span id="snake-status" role="status" aria-atomic="true"></span>
                <button type="button" aria-label="Next matching">›</button>
            </div>
            <button type="button" id="snake-clear">Clear edges</button>
        </div>
        <div class="snake-options">
            <h3><span>Cluster </span>expansion</h3>
            <label><input id="snake-coefficients" type="checkbox" autocomplete="off"> Show principal coefficients</label>
        </div>
        <div class="snake-equation" role="group" aria-label="Select a numerator term to see its matching">
            <span class="snake-variable"></span>
            <div>
                <div class="snake-terms"></div>
                <div class="snake-denominator"></div>
            </div>
        </div>
        <p class="snake-count"></p>
        <details>
            <summary>How does a matching give a term?</summary>
            <p>Each tile comes from the two triangles beside a crossed diagonal. Its center names the diagonal. The corner letters come from the polygon, and repeated letters mark separate dots.</p>
            <p>Multiply the weights of the blue edges. Each side of the polygon has weight 1. Each diagonal has its own variable. Choose a term in the numerator to see its matching.</p>
            <p class="snake-product"></p>
            <p class="snake-height" hidden>Compare the blue edges with matching 1, the minimal matching. The edges that differ form loops. Each tile inside these loops is shaded green and contributes its own <var>y</var> factor.</p>
            <p>Divide the sum of all the terms by the product of the weights of the diagonals crossed by the arc.</p>
            <p>These examples use unpunctured polygons. See <a href="https://arxiv.org/pdf/0906.0748#page=17" target="_blank" rel="noopener noreferrer">Musiker, Schiffler and Williams, §4</a> for the expansion formula.</p>
        </details>`;

    // In each polygon the dual tree is a path. Store the strip for the longest
    // arc. Every other noninitial diagonal crosses a consecutive slice of it.
    // Tile data: crossed diagonal, corners clockwise from top left, column, row.
    // Successive squares have opposite orientations and share a labeled side.
    const examples = [
        { vertices: 'ABCDE', tiles: [
            ['AC', 'BCDA', 0, 0], ['AD', 'CAED', 1, 0]
        ] },
        { vertices: 'ABCDEF', tiles: [
            ['AC', 'BCDA', 0, 0], ['AD', 'CAFD', 1, 0], ['DF', 'ADEF', 2, 0]
        ] },
        { vertices: 'ABCDEFG', tiles: [
            ['AC', 'BADC', 0, 0], ['AD', 'CDEA', 0, 1],
            ['AE', 'DAGE', 1, 1], ['EG', 'AEFG', 2, 1]
        ] }
    ];

    function crosses([a, b], [c, d]) {
        return (a < c && c < b && b < d) || (c < a && a < d && d < b);
    }

    function edgeName(a, b) {
        return a < b ? a + b : b + a;
    }

    function graphFor(example, arc) {
        const strip = example.tiles.filter(([name]) => crosses(name, arc));
        const [, , left, top] = strip[0];
        const vertices = new Map();
        const edges = new Map();
        const tiles = strip.map(([name, corners, col, row], step) => {
            const x = col - left;
            const y = row - top;
            const positions = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
            const points = positions.map(([u, v], i) => {
                const key = u + ',' + v;
                if (!vertices.has(key)) vertices.set(key, { x: u, y: v, label: corners[i], step });
                return vertices.get(key);
            });
            const sides = points.map((a, i) => {
                const b = points[(i + 1) % 4];
                const key = (a.x + b.x) + ',' + (a.y + b.y);
                if (edges.has(key)) {
                    edges.get(key).shared = true;
                } else {
                    edges.set(key, { a, b, step, name: edgeName(a.label, b.label),
                        location: ['top', 'right', 'bottom', 'left'][i] + ' of ' + name });
                }
                return edges.get(key);
            });
            return { name, x, y, sides, corners, step };
        });
        return { tiles, vertices: [...vertices.values()], edges: [...edges.values()] };
    }

    // Pair the first uncovered vertex in every possible way. Two corners with
    // the same polygon label can be different vertices in the snake graph.
    function findMatchings({ vertices, edges, tiles }) {
        const matchings = [];
        function pair(free, chosen) {
            if (!free.length) {
                matchings.push({ chosen });
                return;
            }
            for (const edge of edges) {
                const { a, b } = edge;
                if (a !== free[0] && b !== free[0]) continue;
                if (!free.includes(a) || !free.includes(b)) continue;
                pair(free.filter(v => v !== a && v !== b), [...chosen, edge]);
            }
        }
        pair(vertices, []);

        // The minimal boundary matching uses the clockwise neighbors of
        // the first diagonal in the original polygon (MSW, Definition 4.6).
        const first = tiles[0];
        const order = [...first.corners].sort();
        const clockwise = [...first.name].map(a => edgeName(a, order[(order.indexOf(a) + 1) % 4]));
        const seed = first.sides.find(edge => !edge.shared && clockwise.includes(edge.name));
        const minimal = matchings.find(m => m.chosen.includes(seed) && m.chosen.every(e => !e.shared));

        // Each tile has an exterior edge. It belongs to the symmetric
        // difference precisely when the tile lies inside a difference cycle.
        for (const matching of matchings) {
            matching.height = tiles.filter(tile => {
                const outer = tile.sides.find(edge => !edge.shared);
                return minimal.chosen.includes(outer) !== matching.chosen.includes(outer);
            });
        }
        return matchings.sort((a, b) => a.height.length - b.height.length);
    }

    const shapes = [...dialog.querySelectorAll('.snake-choices button')];
    const arc = dialog.querySelector('#snake-arc');
    const polygon = dialog.querySelector('.snake-polygon');
    const graph = dialog.querySelector('.snake-graph');
    const replay = dialog.querySelector('#snake-replay');
    const status = dialog.querySelector('#snake-status');
    const clear = dialog.querySelector('#snake-clear');
    const option = dialog.querySelector('#snake-coefficients');
    const terms = dialog.querySelector('.snake-terms');
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let example, net, matchings;
    let chosen = new Set();

    // Both illustrations use the same triangulation and crossing order.
    function drawPolygon(svg, shape, target, tiles) {
        const letters = [...shape.vertices];
        const names = tiles.map(t => t.name);
        const description = new Intl.ListFormat('en').format(names);
        svg.setAttribute('aria-label',
            `${shape.vertices} triangulated by ${shape.tiles.map(t => t[0]).join(', ')}. Arc ${target} joins ${target[0]} and ${target[1]} and crosses ${description}.`);
        const points = {};
        const labels = letters.map((letter, i) => {
            const angle = 2 * Math.PI * i / letters.length;
            const x = 104 * Math.sin(angle), y = -104 * Math.cos(angle);
            points[letter] = [x, y];
            const endpoint = target.includes(letter) ? ' class="arc-end"' : '';
            return `<circle${endpoint} cx="${x}" cy="${y}" r="4.3"/>
                <text${endpoint} x="${1.16 * x}" y="${1.16 * y}">${letter}</text>`;
        });
        const line = ([a, b], cls) =>
            `<line class="${cls}" x1="${points[a][0]}" y1="${points[a][1]}" x2="${points[b][0]}" y2="${points[b][1]}"/>`;
        const regions = tiles.map(({ corners }) =>
            `<polygon class="snake-quad" points="${[...corners].map(letter => points[letter]).join(' ')}"/>`);
        const diagonals = shape.tiles.map(([name]) =>
            line(name, names.includes(name) ? 'crossed' : ''));
        const [p, q] = [...target].map(v => points[v]);
        const crossings = tiles.map(({ name }) => {
            const [[x, y], [u, v]] = [...name].map(l => points[l]);
            const side = ([a, b]) => (u - x) * (b - y) - (v - y) * (a - x);
            const t = side(p) / (side(p) - side(q));
            return `<circle class="snake-crossing" cx="${p[0] + t * (q[0] - p[0])}" cy="${p[1] + t * (q[1] - p[1])}" r="5"/>`;
        });
        svg.innerHTML = `<polygon points="${Object.values(points).join(' ')}"/>
            ${regions.join('')}${diagonals.join('')}${line(target, 'snake-target')}${crossings.join('')}${labels.join('')}`;
        return description;
    }

    function place(tag, cls, x, y, step) {
        const el = document.createElement(tag);
        el.className = cls;
        el.style.left = `calc(${x} * var(--unit))`;
        el.style.top = `calc(${y} * var(--unit))`;
        el.dataset.step = step;
        graph.append(el);
        return el;
    }

    function drawGraph() {
        graph.replaceChildren();
        const last = net.tiles.at(-1);
        graph.style.setProperty('--cols', last.x + 1);
        graph.style.setProperty('--rows', last.y + 1);
        for (const tile of net.tiles) {
            const { name, x, y, sides, step } = tile;
            tile.face = place('span', 'snake-face', x, y, step);
            const button = place('button', 'snake-flip', x + 0.5, y + 0.5, step);
            button.innerHTML = `${name}<span aria-hidden="true">↻</span>`;
            button.setAttribute('aria-label', 'Flip tile ' + name);
            button.addEventListener('click', () => {
                if (button.disabled) return;
                for (const side of sides) {
                    if (!chosen.delete(side)) chosen.add(side);
                }
                updateMatching();
            });
            tile.region = polygon.querySelectorAll('.snake-quad')[step];
            tile.diagonal = polygon.querySelectorAll('.crossed')[step];
            const mark = on => {
                tile.region.classList.toggle('highlight', on);
                tile.diagonal.classList.toggle('highlight', on);
            };
            const highlight = () => mark(true);
            const unhighlight = () => mark(false);
            button.addEventListener('pointerenter', highlight);
            button.addEventListener('pointerleave', unhighlight);
            button.addEventListener('focus', highlight);
            button.addEventListener('blur', unhighlight);
            tile.control = button;
        }
        for (const edge of net.edges) {
            const { a, b, name, location, step } = edge;
            const direction = a.x === b.x ? 'vertical' : 'horizontal';
            const button = place('button', 'snake-edge ' + direction, (a.x + b.x) / 2, (a.y + b.y) / 2, step);
            button.title = `Edge ${name}, ${location}`;
            button.setAttribute('aria-label', button.title);
            button.addEventListener('click', () => {
                // A new edge replaces any choices at its two endpoints.
                if (!chosen.delete(edge)) {
                    for (const other of chosen) {
                        if ([other.a, other.b].some(v => v === a || v === b)) chosen.delete(other);
                    }
                    chosen.add(edge);
                }
                updateMatching();
            });
            edge.control = button;
        }
        for (const vertex of net.vertices) {
            const { x, y, step, label } = vertex;
            const dot = place('span', 'snake-dot', x, y, step);
            dot.setAttribute('aria-hidden', 'true');
            // Keep each letter outside the strip, including at a bend.
            const occupied = (u, v) => net.tiles.some(t => t.x === u && t.y === v);
            let cls = 'inside-bend';
            if (!occupied(x - 1, y - 1) && !occupied(x, y - 1)) cls = 'above';
            else if (!occupied(x - 1, y) && !occupied(x, y)) cls = 'below';
            else if (!occupied(x - 1, y - 1) && !occupied(x - 1, y)) cls = 'before';
            dot.innerHTML = `<span class="${cls}">${label}</span>`;
            vertex.dot = dot;
        }
    }

    function variable(symbol, name, power = 1) {
        const exponent = power > 1 ? `<sup>${power}</sup>` : '';
        return `<var>${symbol}<sub>${name}</sub>${exponent}</var>`;
    }

    function drawExpansion() {
        dialog.querySelector('.snake-height').hidden = !option.checked;
        dialog.querySelector('.snake-variable').innerHTML = variable('x', arc.value) + ' =';
        dialog.querySelector('.snake-denominator').innerHTML =
            net.tiles.map(tile => variable('x', tile.name)).join(' ');
        terms.replaceChildren();
        matchings.forEach((matching, i) => {
            const factors = [];
            for (const [name] of example.tiles) {
                const count = matching.chosen.filter(e => e.name === name).length;
                if (count) factors.push(variable('x', name, count));
            }
            if (option.checked && matching.height.length) {
                const ys = matching.height.map(t => variable('y', t.name)).join(' ');
                factors.push(`<span class="snake-y">${ys}</span>`);
            }
            // Even equal monomials represent distinct perfect matchings.
            const term = document.createElement('span');
            term.innerHTML = (i ? '+ ' : '') + `<button type="button">${factors.join(' ') || '1'}</button>`;
            const button = term.querySelector('button');
            button.title = `Show matching ${i + 1}`;
            button.setAttribute('aria-label', button.title + ', ' + button.textContent);
            button.addEventListener('click', () => showMatching(i));
            matching.control = button;
            terms.append(term);
        });
        dialog.querySelector('.snake-count').innerHTML =
            `With all initial weights and coefficients set to 1, <span>${variable('x', arc.value)} =
            ${matchings.map(() => '1').join(' + ')} = <strong>${matchings.length}</strong>.</span>`;
    }

    function explain(matching) {
        const product = dialog.querySelector('.snake-product');
        if (!matching) {
            product.textContent = 'Pair the remaining dots to see how the weights multiply.';
            return;
        }
        const names = matching.chosen.map(e => e.name);
        const factors = names.map(name => example.tiles.some(([diag]) => diag === name)
            ? variable('x', name) : '1');
        const extra = option.checked && matching.height.length
            ? ' · ' + matching.height.map(t => `<span class="snake-y">${variable('y', t.name)}</span>`).join(' · ')
            : '';
        product.innerHTML = `Matching ${matchings.indexOf(matching) + 1} uses ${new Intl.ListFormat('en').format(names)}.
            Its term is ${factors.join(' · ')}${extra}.`;
    }

    function matchingIndex() {
        return matchings.findIndex(m => m.chosen.every(edge => chosen.has(edge)));
    }

    function updateMatching() {
        stopReplay();
        const current = matchings[matchingIndex()];
        const covered = new Set();
        for (const edge of net.edges) {
            edge.control.setAttribute('aria-pressed', String(chosen.has(edge)));
            if (chosen.has(edge)) covered.add(edge.a).add(edge.b);
        }
        for (const v of net.vertices) v.dot.classList.toggle('covered', covered.has(v));
        for (const tile of net.tiles) {
            const flippable = tile.sides.filter(edge => chosen.has(edge)).length === 2;
            tile.control.disabled = !flippable;
            tile.control.title = flippable ? 'Flip the opposite edges of ' + tile.name : 'Select two opposite edges to flip';
            tile.face.classList.toggle('enclosed', option.checked && !!current?.height.includes(tile));
        }
        for (const m of matchings) m.control.setAttribute('aria-pressed', String(m === current));
        explain(current);
        clear.disabled = !chosen.size;
        status.textContent = current
            ? `Matching ${matchings.indexOf(current) + 1} of ${matchings.length}`
            : `${covered.size} of ${net.vertices.length} dots paired`;
    }

    function showMatching(index) {
        chosen = new Set(matchings[index].chosen);
        updateMatching();
    }

    function stopReplay() {
        for (const effect of dialog.querySelector('.snake-figures').getAnimations({ subtree: true })) {
            if (effect.id === 'unfold') effect.cancel();
        }
    }

    function unfold(replayRequested = false) {
        stopReplay();
        if (reducedMotion.matches && !replayRequested) return;
        const crossings = polygon.querySelectorAll('.snake-crossing');
        for (const { step, region, diagonal, face, y } of net.tiles) {
            const duration = replayRequested ? 850 : 500;
            const timing = { id: 'unfold', delay: step * duration, duration };
            region.animate({ opacity: [0, 0.18, 0.18, 0] }, timing);
            if (reducedMotion.matches) {
                face.animate({ backgroundColor: ['var(--panel)', 'var(--accent-bg)', 'var(--panel)'] }, timing);
                continue;
            }
            diagonal.animate([{ strokeWidth: 3 }, { strokeWidth: 7 }, { strokeWidth: 3 }], timing);
            crossings[step].animate([{ opacity: 0, r: '10px' }, { opacity: 1, r: '5px' }], { ...timing, fill: 'backwards' });
            const from = step && net.tiles[step - 1].y !== y ? '0 -16px' : '-16px 0';
            for (const el of graph.querySelectorAll(`[data-step="${step}"]`)) {
                el.animate([{ opacity: 0, translate: from }, { opacity: 1, translate: '0 0' }],
                    { ...timing, fill: 'backwards', easing: 'ease-out' });
            }
        }
    }

    function selectArc() {
        net = graphFor(example, arc.value);
        matchings = findMatchings(net);
        const description = drawPolygon(polygon, example, arc.value, net.tiles);
        dialog.querySelector('#snake-crossings').innerHTML =
            `<strong>${arc.value}</strong> crosses ${description}. Each crossing gives one tile.`;
        drawGraph();
        drawExpansion();
        showMatching(0);
        if (dialog.open) {
            dialog.scrollTop = 0;
            unfold();
        }
    }

    function availableArcs(example) {
        const arcs = [];
        for (const a of example.vertices) {
            for (const b of example.vertices) {
                if (a >= b) continue;
                const count = example.tiles.filter(([diag]) => crosses(diag, a + b)).length;
                if (count) arcs.push({ name: a + b, count });
            }
        }
        return arcs.sort((a, b) => b.count - a.count).map(a => a.name);
    }

    function selectShape(index, selectedArc) {
        shapes.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
        example = examples[index];
        const arcs = availableArcs(example);
        arc.replaceChildren(...arcs.map(name => new Option(name, name)));
        if (arcs.includes(selectedArc)) arc.value = selectedArc;
        selectArc();
    }

    shapes.forEach((button, i) => button.addEventListener('click', () => selectShape(i)));
    arc.addEventListener('change', selectArc);
    replay.addEventListener('click', () => unfold(true));
    dialog.addEventListener('close', stopReplay);
    option.addEventListener('change', () => {
        drawExpansion();
        updateMatching();
    });
    clear.addEventListener('click', () => {
        chosen.clear();
        updateMatching();
        net.edges[0].control.focus({ preventScroll: true });
    });
    dialog.querySelectorAll('.snake-nav button').forEach((button, i) => {
        button.addEventListener('click', () => {
            const index = matchingIndex();
            const total = matchings.length;
            showMatching(index < 0 ? (i ? 0 : total - 1) : (index + (i ? 1 : -1) + total) % total);
        });
    });

    function open() {
        if (!example) selectShape(0);
        dialog.showModal();
        unfold();
    }

    function addTrigger(parent, label) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'snake-trigger';
        button.setAttribute('aria-haspopup', 'dialog');
        button.setAttribute('aria-controls', dialog.id);
        button.innerHTML = `<svg width="20" height="18" viewBox="0 0 20 18" aria-hidden="true">
            <path d="M2 1H10V9H18V17H2Z M2 9H10V17" fill="none" stroke="currentColor" stroke-width="1.7"/>
        </svg>${label}`;
        button.addEventListener('click', open);
        parent.append(button);
        return button;
    }

    document.body.append(dialog);
    const trigger = addTrigger(overview, 'Explore snake graphs');
    const paper = document.querySelector('#punctured-orbifolds .paper-actions');
    if (paper) addTrigger(paper, 'Snake graphs');
    shareLinks.illustration(dialog, trigger, {
        open,
        state() {
            const index = matchingIndex();
            return {
                sides: example.vertices.length, arc: arc.value, principal: option.checked,
                matching: index < 0 ? null : index + 1,
                // A partial pairing, including an empty one, has no matching number.
                edges: index < 0 ? net.edges.map(edge => Number(chosen.has(edge))).join('') : ''
            };
        },
        restore(params) {
            const shape = examples.findIndex(e => String(e.vertices.length) === params.get('sides'));
            option.checked = params.get('principal') === '1';
            selectShape(Math.max(0, shape), params.get('arc'));
            const index = Number(params.get('matching')) - 1;
            if (matchings[index]) return showMatching(index);
            const bits = params.get('edges');
            if (bits?.length !== net.edges.length || /[^01]/.test(bits)) return;
            const edges = net.edges.filter((_, i) => bits[i] === '1');
            const endpoints = new Set(edges.flatMap(edge => [edge.a, edge.b]));
            if (endpoints.size !== 2 * edges.length) return;
            chosen = new Set(edges);
            updateMatching();
        }
    });

    // Share the same graph and matching order with the rank polynomial view.
    return {
        examples, availableArcs, graphFor, findMatchings, drawPolygon,
        selection: () => ({ example, arc: arc.value, index: matchingIndex() })
    };
})();
