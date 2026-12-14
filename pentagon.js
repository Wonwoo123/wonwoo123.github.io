(() => {
    const puzzle = document.getElementById('pentagon-puzzle');
    if (typeof puzzle?.showModal !== 'function') return;

    const trigger = document.querySelector('.puzzle-trigger');
    const board = puzzle.querySelector('.puzzle-board svg');
    const graph = puzzle.querySelector('.flip-graph');
    const buttons = [...puzzle.querySelectorAll('.puzzle-diagonal')];
    const status = puzzle.querySelector('#puzzle-status');
    const undo = puzzle.querySelector('#puzzle-undo');
    const reset = puzzle.querySelector('#puzzle-reset');
    const example = puzzle.querySelector('.exchange-example');
    const coefficients = puzzle.querySelector('#puzzle-coefficients');
    const exchanges = puzzle.querySelector('#puzzle-exchanges');

    // Consecutive triangulations in the flip graph share exactly one diagonal.
    const cycle = [['AC', 'AD'], ['BD', 'AD'], ['BD', 'BE'], ['CE', 'BE'], ['CE', 'AC']];
    const labels = 'ABCDE';
    // Columns follow the two buttons, even when a circuit swaps their edges.
    // The bottom two rows give the exponents of y_AC and y_AD respectively.
    const history = [{
        node: 0, edges: cycle[0], weights: [1, 1],
        matrix: [[0, -1], [1, 0], [1, 0], [0, 1]]
    }];

    function mutate(matrix, k) {
        return matrix.map((row, i) => row.map((entry, j) => {
            if (i === k || j === k) return -entry;
            return entry + Math.sign(row[k]) * Math.max(0, row[k] * matrix[k][j]);
        }));
    }

    function move({ node, edges }, slot) {
        const kept = edges[1 - slot];
        const next = cycle.findIndex((pair, i) => i !== node && pair.includes(kept));
        const replacement = cycle[next].find(edge => edge !== kept);
        return { next, replacement };
    }

    function recordFlip(slot) {
        const state = history.at(-1);
        const { edges, weights, matrix } = state;
        const { next, replacement } = move(state, slot);
        // The Ptolemy exchange relation with all boundary weights set to one.
        const x = weights[slot];
        const y = weights[1 - slot];
        const newEdges = [...edges];
        const newWeights = [...weights];
        newEdges[slot] = replacement;
        newWeights[slot] = (1 + y) / x;
        history.push({
            slot, node: next, edges: newEdges, weights: newWeights, matrix: mutate(matrix, slot),
            calculation: `${edges[slot]} → ${replacement}    (1 + ${y}) / ${x} = ${newWeights[slot]}`
        });
    }

    function flip(slot) {
        if (history.length > cycle.length) return;
        recordFlip(slot);
        render();
    }

    function svg(parent, tag, attributes, text = '') {
        const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
        el.textContent = text;
        parent.append(el);
        return el;
    }

    function pentagon(x, y, radius) {
        return Array.from(labels, (_, i) => {
            const angle = 2 * Math.PI * i / labels.length;
            return [x + radius * Math.sin(angle), y - radius * Math.cos(angle)];
        });
    }

    function segment(parent, [x1, y1], [x2, y2]) {
        return svg(parent, 'line', { x1, y1, x2, y2 });
    }

    const corners = pentagon(160, 170, 136);
    const letters = pentagon(160, 170, 157);
    svg(board, 'polygon', { points: corners.join(' ') });
    const fan = svg(board, 'g', { class: 'initial-fan' });
    const initialEdges = cycle[0].map(([a, b]) =>
        segment(fan, corners[labels.indexOf(a)], corners[labels.indexOf(b)]));
    corners.forEach(([cx, cy], i) => {
        svg(board, 'circle', { cx, cy, r: 4 });
        svg(board, 'text', { x: letters[i][0], y: letters[i][1] }, labels[i]);
    });

    // Each button covers a diagonal. Keep its number upright as it moves.
    function placeButton(button, edge, weight) {
        const [[x1, y1], [x2, y2]] = [...edge].map(letter => corners[labels.indexOf(letter)]);
        button.style.left = (x1 + x2) / 2 / 320 * 100 + '%';
        button.style.top = (y1 + y2) / 2 / 320 * 100 + '%';
        button.style.width = Math.hypot(x2 - x1, y2 - y1) / 320 * 100 + '%';
        button.style.setProperty('--tilt', Math.atan2(y2 - y1, x2 - x1) + 'rad');
        button.dataset.edge = edge;
        button.setAttribute('aria-label', `Flip ${edge}, weight ${weight}`);
        button.querySelector('span').textContent = weight;
        if (puzzle.open && button.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            button.animate([{ clipPath: 'inset(0 50%)' }, { clipPath: 'inset(0)' }], 200);
        }
    }

    const positions = pentagon(110, 126, 78);
    svg(graph, 'text', { x: 110, y: 16 }, 'Start');
    const paths = positions.map((point, i) => segment(graph, point, positions[(i + 1) % cycle.length]));
    const nodes = positions.map(([cx, cy], i) => {
        const group = svg(graph, 'g', {});
        const points = pentagon(cx, cy, 18);
        svg(group, 'circle', { cx, cy, r: 24 });
        svg(group, 'polygon', { points: points.join(' ') });
        for (const [a, b] of cycle[i]) {
            segment(group, points[labels.indexOf(a)], points[labels.indexOf(b)]);
        }
        return group;
    });

    const rows = buttons.map((_, slot) => {
        const row = exchanges.tBodies[0].insertRow();
        row.innerHTML = `<th scope="row"><button type="button"></button></th>
            <td><span role="math"></span></td><td><span role="math"></span></td>`;
        const action = row.querySelector('button');
        action.addEventListener('click', () => flip(slot));
        const [coefficient, relation] = row.querySelectorAll('[role="math"]');
        return { action, coefficient, relation };
    });

    function showExchanges(state, finished) {
        const { edges, matrix } = state;
        const variable = (letter, edge) => `<var>${letter}<sub>${edge}</sub></var>`;
        rows.forEach(({ action, coefficient, relation }, slot) => {
            const { replacement } = move(state, slot);
            const old = edges[slot];
            const kept = edges[1 - slot];
            action.textContent = `${old} → ${replacement}`;
            action.setAttribute('aria-label', `Replace ${old} with ${replacement}`);
            action.setAttribute('aria-disabled', String(finished));

            // In type A₂ the nonzero exponents in a column are all +1 or all −1.
            const factors = cycle[0].filter((_, i) => matrix[i + 2][slot] !== 0);
            const sign = matrix[2][slot] || matrix[3][slot];
            const product = factors.map(edge => variable('y', edge)).join(' ');
            const spoken = factors.map(edge => 'y sub ' + edge).join(' times ');
            coefficient.innerHTML = sign < 0
                ? `<span class="puzzle-fraction"><span>1</span><span>${product}</span></span>` : product;
            coefficient.setAttribute('aria-label', sign < 0 ? `Reciprocal of ${spoken}` : spoken);

            // Group factors of the same sign in the exchange binomial.
            const together = matrix[1 - slot][slot] === sign;
            const x = variable('x', kept);
            const y = `<span class="puzzle-factor">${product}</span>`;
            relation.innerHTML = `${variable('x', old)} ${variable('x', replacement)} = ` +
                (together ? `1 + ${y} ${x}` : `${x} + ${y}`);
            relation.setAttribute('aria-label', `x sub ${old} times x sub ${replacement} equals ` +
                (together ? `1 plus ${spoken} times x sub ${kept}` : `x sub ${kept} plus ${spoken}`));
        });
    }

    function render() {
        const state = history.at(-1);
        const { node, edges, weights, calculation } = state;
        const route = history.map(move => move.node);
        const visited = new Set(route);
        const flips = route.length - 1;
        const finished = flips === cycle.length;
        const solved = finished && node === 0 && visited.size === cycle.length;

        exchanges.hidden = !coefficients.checked;
        puzzle.querySelectorAll('.puzzle-principal-note').forEach(p => p.hidden = exchanges.hidden);
        if (coefficients.checked) showExchanges(state, finished);
        initialEdges.forEach((line, i) => {
            line.style.display = edges.includes(cycle[0][i]) ? 'none' : '';
        });
        buttons.forEach((button, i) => {
            if (button.dataset.edge !== edges[i]) placeButton(button, edges[i], weights[i]);
            button.setAttribute('aria-disabled', String(finished));
        });
        nodes.forEach((group, i) => {
            group.classList.toggle('visited', visited.has(i));
            group.classList.toggle('current', i === node);
            const next = (i + 1) % cycle.length;
            const used = route.some((from, step) => {
                const to = route[step + 1];
                return (from === i && to === next) || (from === next && to === i);
            });
            paths[i].classList.toggle('visited', used);
        });
        graph.setAttribute('aria-label', `Flip graph. Current diagonals ${edges.join(' and ')}. ${visited.size} of 5 visited.`);
        undo.disabled = reset.disabled = flips === 0;
        example.textContent = calculation || 'Flip a diagonal to see the calculation here.';
        status.classList.toggle('solved', solved);
        if (solved) status.textContent = 'Solved in 5 flips!';
        else if (finished) status.textContent = 'Out of flips. Undo or reset.';
        else status.textContent = `${flips} of 5 flips · ${visited.size} of 5 visited`;
    }

    coefficients.addEventListener('change', () => {
        render();
        if (coefficients.checked) exchanges.scrollIntoView({ block: 'nearest' });
    });
    buttons.forEach((button, i) => button.addEventListener('click', () => flip(i)));
    undo.addEventListener('click', () => {
        history.pop();
        render();
        if (undo.disabled) buttons[0].focus();
    });
    reset.addEventListener('click', () => {
        history.length = 1;
        render();
        buttons[0].focus();
    });
    render();
    trigger.disabled = false;
    trigger.title = 'Open the pentagon puzzle';
    trigger.addEventListener('click', () => puzzle.showModal());
    shareLinks.illustration(puzzle, trigger, {
        state() {
            return { flips: history.slice(1).map(step => step.slot).join(''), principal: coefficients.checked };
        },
        restore(params) {
            // Replay the two button choices so Undo and the exchange matrix agree.
            const flips = params.get('flips') || '';
            history.length = 1;
            if (flips.length <= cycle.length && !/[^01]/.test(flips)) {
                for (const slot of flips) recordFlip(Number(slot));
            }
            coefficients.checked = params.get('principal') === '1';
            render();
        }
    });
})();
