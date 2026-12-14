(() => {
    const overview = document.querySelector('.research-overview p');
    const dialog = document.createElement('dialog');
    if (!overview || typeof dialog.showModal !== 'function') return;

    // The sign selects the direction in which the two strands separate.
    const terms = [
        { position: 0, arcs: ['AC', 'BD'], title: 'Crossing',
            description: 'In this disk, AC and BD cross once. The product of their weights equals the sum of the two smoothing terms.' },
        { position: 1, arcs: ['AB', 'CD'], title: 'First smoothing',
            description: 'Connect A to B and C to D. The two arc weights multiply to give the first term on the right.' },
        { position: -1, arcs: ['AD', 'BC'], title: 'Second smoothing',
            description: 'Connect A to D and B to C. The two arc weights multiply to give the second term on the right.' }
    ];
    const points = { A: [-80, -80], B: [80, -80], C: [80, 80], D: [-80, 80] };

    // The four outer strands stay fixed. Round the two corners at the crossing
    // with quadratic Béziers tangent to the strands at both ends.
    function path([from, to], amount) {
        const start = points[from];
        const end = points[to];
        const inner = point => point.map(v => v * amount * 0.8);
        return `M${start} L${inner(start)} Q0,0 ${inner(end)} L${end}`;
    }

    function diagram(term, large = false) {
        const size = large ? 120 : 100;
        const disk = large ? '<circle class="skein-disk" r="113.14"/>' : '';
        const curves = term.arcs.map(arc =>
            `<path d="${path(arc, Math.abs(term.position))}"/>`).join('');
        const ends = Object.entries(points).map(([name, [x, y]]) => {
            const label = large ? `<text x="${x * 1.2}" y="${y * 1.2}">${name}</text>` : '';
            return `<circle cx="${x}" cy="${y}" r="${large ? 4 : 11}"/>${label}`;
        }).join('');
        return `<svg viewBox="-${size} -${size} ${2 * size} ${2 * size}" aria-hidden="true">
            ${disk}${curves}${ends}
        </svg>`;
    }

    function product(term, i) {
        const [a, b] = term.arcs;
        return `${['', '=', '+'][i]}
            <button type="button" aria-label="${term.title}, x sub ${a} times x sub ${b}">
                ${diagram(term)}
                <span><var>x<sub>${a}</sub></var> <var>x<sub>${b}</sub></var></span>
            </button>`;
    }

    dialog.id = 'skein-demo';
    dialog.setAttribute('aria-labelledby', 'skein-title');
    dialog.setAttribute('aria-describedby', 'skein-hint');
    dialog.setAttribute('closedby', 'any');
    dialog.innerHTML = `
        <form method="dialog">
            <h2 id="skein-title">Skein relations</h2>
            <button type="submit" aria-label="Close illustration" autofocus>×</button>
        </form>
        <p id="skein-hint">Tap the diagram, drag the crossing up or sideways, or select a term below.</p>
        <div class="skein-figure">
            <button type="button" class="skein-board" aria-label="Cycle through the crossing and both smoothings">
                ${diagram(terms[0], true)}
            </button>
            <div class="skein-caption" role="status" aria-atomic="true">
                <h3></h3>
                <p></p>
            </div>
        </div>
        <div class="skein-equation" role="group" aria-label="The product for the crossing equals the sum of the products for the two smoothings">
            ${terms.map(product).join('')}
        </div>
        <details>
            <summary>Why does the pentagon flip work?</summary>
            <p>Write <var>x<sub>AC</sub></var> for the weight of arc AC. In the
            <a href="index.html#pentagon-puzzle">pentagon puzzle</a>, AB, BC and CD have weight 1.
            If AD has weight <var>y</var>, the first smoothing contributes 1 and the second contributes <var>y</var>.
            So if AC has weight <var>x</var>, flipping it to BD gives a new weight of
            <span>(1 + <var>y</var>) / <var>x</var></span>.</p>
        </details>`;

    const board = dialog.querySelector('.skein-board');
    const curves = board.querySelectorAll('path');
    const caption = dialog.querySelector('.skein-caption');
    const buttons = [...dialog.querySelectorAll('.skein-equation button')];
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let active = terms[0];
    let position = 0;
    let frame;

    function draw(value) {
        position = value;
        const { arcs } = terms.find(term => term.position === Math.sign(value));
        curves.forEach((curve, i) => curve.setAttribute('d', path(arcs[i], Math.abs(value))));
    }

    function highlight(term) {
        buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(terms[i] === term)));
        caption.querySelector('h3').textContent = term.title;
        caption.querySelector('p').textContent = term.description;
    }

    function select(term) {
        active = term;
        highlight(term);
        cancelAnimationFrame(frame);
        const start = position;
        const distance = term.position - start;
        if (!distance || reducedMotion.matches) return draw(term.position);
        const begin = performance.now();
        function animate(now) {
            const t = Math.min(1, Math.max(0, now - begin) / (180 + 130 * Math.abs(distance)));
            if (t === 1) return draw(term.position);
            draw(start + distance * t * t * (3 - 2 * t));
            frame = requestAnimationFrame(animate);
        }
        frame = requestAnimationFrame(animate);
    }

    let drag;
    board.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0) return;
        board.setPointerCapture(event.pointerId);
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    board.addEventListener('pointermove', event => {
        if (!dialog.open || event.pointerId !== drag?.id) return;
        const dx = Math.abs(event.clientX - drag.x);
        const dy = Math.abs(event.clientY - drag.y);
        if (!drag.preview && Math.max(dx, dy) < 5) return;
        cancelAnimationFrame(frame);
        draw(Math.max(-1, Math.min(1, (dy - dx) * 5 / board.clientWidth)));
        const nearest = terms.find(term => term.position === Math.round(position));
        if (nearest !== drag.preview) highlight(nearest);
        drag.preview = nearest;
    });
    board.addEventListener('pointerup', event => {
        if (!dialog.open || event.pointerId !== drag?.id) return;
        if (drag.preview) select(drag.preview);
        drag.id = null;
    });
    board.addEventListener('pointercancel', event => {
        if (event.pointerId !== drag?.id) return;
        drag = null;
        select(active);
    });
    board.addEventListener('click', event => {
        if (!dialog.open || (event.detail && drag?.preview)) return;
        select(terms[(terms.indexOf(active) + 1) % terms.length]);
    });
    buttons.forEach((button, i) => button.addEventListener('click', () => select(terms[i])));
    dialog.addEventListener('close', () => {
        drag = null;
        cancelAnimationFrame(frame);
        draw(active.position);
        highlight(active);
        if (location.hash === '#skein-demo') history.replaceState(history.state, '', location.pathname + location.search);
    });

    select(terms[0]);
    document.body.append(dialog);
    function addTrigger(parent, label) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'skein-trigger';
        button.setAttribute('aria-haspopup', 'dialog');
        button.setAttribute('aria-controls', dialog.id);
        button.innerHTML = diagram(terms[0]) + label;
        button.addEventListener('click', () => dialog.showModal());
        parent.append(button);
        return button;
    }

    const trigger = addTrigger(overview, 'Explore a skein relation');
    const paper = document.querySelector('#punctured-surfaces .paper-actions');
    if (paper) addTrigger(paper, 'Interactive example');
    if (location.hash === '#skein-demo') {
        trigger.focus({ preventScroll: true });
        dialog.showModal();
    }
})();
