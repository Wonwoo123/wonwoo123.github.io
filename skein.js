(() => {
    const overview = document.querySelector('.illustration-links');
    const dialog = document.createElement('dialog');
    if (!overview || typeof dialog.showModal !== 'function') return;

    // The sign selects the direction in which the two strands separate.
    const crossing = [
        { position: 0, arcs: ['AC', 'BD'], title: 'Crossing',
            principal: 'AC is the initial diagonal inside the dashed quadrilateral. Flipping AC replaces it with BD.',
            description: 'In this disk, AC and BD cross once. The product of their weights equals the sum of the two smoothing terms.' },
        { position: 1, arcs: ['AB', 'CD'], title: 'First smoothing',
            principal: 'AB and CD are the clockwise neighbors of AC. Their product has coefficient 1.',
            description: 'Connect A to B and C to D. The two arc weights multiply to give the first term on the right.' },
        { position: -1, arcs: ['AD', 'BC'], title: 'Second smoothing',
            principal: 'AD and BC are the counterclockwise neighbors of AC. Their product carries the coefficient for AC.',
            description: 'Connect A to D and B to C. The two arc weights multiply to give the second term on the right.' }
    ];
    // Section 4.1, Proposition 3(2). From A to C the lower route is CCW.
    const puncture = [
        { position: 0, title: 'Incompatible at p',
            description: 'The bow tie marks pA as notched. The arc pC is plain. Their tags disagree at p.' },
        { position: 1, title: 'Counterclockwise',
            description: 'Join the two radii below p. This gives a single arc, γ₃, from A to C.' },
        { position: -1, title: 'Clockwise',
            description: 'Go from A to C above p. This arc, γ₄, cannot slide onto γ₃ without crossing p.' }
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

    // Additional boundary marks make all four sides of ABCD internal arcs.
    // In the two triangles incident to AC, the CCW neighbors are BC and AD (§3.3).
    const crossingTriangulation = `
        <g class="skein-triangulation">
            <circle cy="-113.14" r="3"/><circle cx="113.14" r="3"/>
            <circle cy="113.14" r="3"/><circle cx="-113.14" r="3"/>
            <polygon points="${Object.values(points).join(' ')}"/>
            <line x1="-80" y1="-80" x2="80" y2="80"/>
        </g>`;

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
            ${disk}${large ? crossingTriangulation : ''}${curves}${ends}
        </svg>`;
    }

    // A once-punctured quadrilateral. The bow tie belongs to the p end of pA.
    function radii(small) {
        return `<path d="M-104 0H0"/><path d="M0 0H104"/>
            <polygon class="skein-notch" transform="${small ? 'translate(-46 0) scale(2.6)' : 'translate(-22 0)'}"
                     points="0,0 -7,-7 7,-7 0,0 7,7 -7,7"/>`;
    }

    function route(y) {
        return `M-104 0 C-54 0 -43 ${y} 0 ${y} S54 0 104 0`;
    }

    function punctureDisk() {
        return `<svg viewBox="-132 -132 264 264" aria-hidden="true">
            <circle class="skein-disk" r="104"/>
            <g class="skein-triangulation">
                <path d="M0 -104 Q-134 0 0 104 Q134 0 0 -104 M0 -104 V0"/>
                <line y2="104"/>
            </g>
            <g class="skein-radii">
                ${radii(false)}
                <text x="-42" y="-17">γ₁<tspan dy="-6" font-size="12">(p)</tspan></text>
                <text x="42" y="-17">γ₂</text>
            </g>
            <g class="skein-resolution">
                <path/>
                <polygon points="-6,-6 6,0 -6,6"/>
                <text x="-24"></text>
            </g>
            <circle r="4.5"/><text x="13" y="-14">p</text>
            <circle cx="-104" r="4"/><text x="-120" y="0">A</text>
            <circle cy="-104" r="4"/><text x="0" y="-120">B</text>
            <circle cx="104" r="4"/><text x="120" y="0">C</text>
            <circle cy="104" r="4"/><text x="0" y="120">D</text>
        </svg>`;
    }

    function punctureIcon(position) {
        const curve = position ? `<path class="${position < 0 ? 'skein-upper' : ''}" d="${route(position * 62)}"/>` : radii(true);
        return `<svg viewBox="-120 -120 240 240" aria-hidden="true">
            <circle r="104" fill="none" stroke="var(--muted)" stroke-width="8"/>
            ${curve}<circle r="13"/>
        </svg>`;
    }

    function equationTerm(term, i) {
        const tagged = terms === puncture;
        const icon = tagged ? punctureIcon(term.position) : diagram(term);
        const expression = tagged ? [
            '<var>x<sub>γ₁<sup>(p)</sup></sub></var> <var>x<sub>γ₂</sub></var>',
            '<var>x<sub>γ₃</sub></var>',
            '<var>x<sub>γ₄</sub></var>'
        ][i] : term.arcs.map(arc => `<var>x<sub>${arc}</sub></var>`).join(' ');
        const factor = i === 2 ? `<var class="skein-coefficient">y<sub>${tagged ? 'pD' : 'AC'}</sub></var> ` : '';
        return `${['', '=', '+'][i]}
            <button type="button">${icon}<span>${factor}${expression}</span></button>`;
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
        <div class="skein-cases" role="group" aria-label="Choose a skein relation">
            <button type="button">Interior crossing</button>
            <button type="button">At a puncture</button>
        </div>
        <p id="skein-hint"></p>
        <div class="skein-figure">
            <button type="button" class="skein-board"></button>
            <div>
                <div class="skein-caption" role="status" aria-atomic="true">
                    <h3></h3>
                    <p></p>
                </div>
                <label class="skein-option">
                    <input type="checkbox"> Show principal coefficients
                </label>
            </div>
        </div>
        <div class="skein-equation" role="group"></div>
        <details></details>`;

    const crossingNote = `
        <summary></summary>
        <p class="skein-principal-note">The four extra marked points make AB, BC, CD and AD internal arcs.
        In each triangle, move counterclockwise from AC to the next side. This picks out BC and AD,
        so <var class="skein-spoke">y<sub>AC</sub></var> multiplies their product.</p>
        <p>To get the numerical weights in the <a href="index.html#pentagon-puzzle">pentagon puzzle</a>, set all coefficients to 1.
        AB, BC and CD also have weight 1. If AD has weight <var>w</var>, the two smoothings contribute
        1 and <var>w</var>. Flipping AC of weight <var>x</var> to BD gives a new weight of
        <span>(1 + <var>w</var>) / <var>x</var></span>.</p>`;
    const punctureNote = `
        <summary>Which coefficient appears?</summary>
        <p>With all coefficients set to 1, the product of the two tagged arc variables is the sum of the two resolved arc variables.</p>
        <p>The dashed lines show the initial triangulation for principal coefficients.
        Going counterclockwise from pA to pC passes just one spoke, pD.
        Its coefficient <var class="skein-spoke">y<sub>pD</sub></var> multiplies the clockwise term.</p>
        <p>See <a href="https://arxiv.org/pdf/2409.04957#page=18" target="_blank" rel="noopener noreferrer">§4.1, Proposition 3(2)</a>
        of <cite>Skein relations for punctured surfaces</cite>.</p>`;

    const board = dialog.querySelector('.skein-board');
    const caption = dialog.querySelector('.skein-caption');
    const equation = dialog.querySelector('.skein-equation');
    const cases = dialog.querySelectorAll('.skein-cases button');
    const coefficients = dialog.querySelector('.skein-option input');
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let terms;
    let active;
    let buttons;
    let position = 0;
    let frame;

    function drawPuncture(value) {
        const joined = board.querySelector('.skein-resolution');
        board.querySelector('.skein-radii').style.display = value ? 'none' : '';
        joined.style.display = value ? '' : 'none';
        if (!value) return;
        const y = 44 * value;
        joined.classList.toggle('skein-upper', value < 0);
        joined.querySelector('path').setAttribute('d', route(y));
        joined.querySelector('polygon').setAttribute('transform', `translate(0 ${y})`);
        const label = joined.querySelector('text');
        label.setAttribute('y', y + 14 * Math.sign(y));
        label.textContent = Math.abs(value) < 0.6 ? '' : value > 0 ? 'γ₃' : 'γ₄';
    }

    function draw(value) {
        position = value;
        if (terms === puncture) return drawPuncture(value);
        const { arcs } = terms.find(term => term.position === Math.sign(value));
        board.querySelectorAll('path').forEach((curve, i) => curve.setAttribute('d', path(arcs[i], Math.abs(value))));
    }

    function highlight(term) {
        buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(terms[i] === term)));
        caption.querySelector('h3').textContent = term.title;
        caption.querySelector('p').textContent = coefficients.checked && term.principal ? term.principal : term.description;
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

    function setCoefficients() {
        const enabled = coefficients.checked;
        dialog.classList.toggle('with-coefficients', enabled);
        const tagged = terms === puncture;
        const labels = tagged ? [
            'x for gamma one notched at p times x for plain gamma two',
            'x for gamma three',
            'x for gamma four'
        ] : crossing.map(({ arcs }) => arcs.map(arc => 'x sub ' + arc).join(' times '));
        if (enabled) labels[2] = `y sub ${tagged ? 'p D' : 'A C'} times ${labels[2]}`;
        equation.setAttribute('aria-label', `${labels[0]} equals ${labels[1]} plus ${labels[2]}`);
        buttons.forEach((button, i) => button.setAttribute('aria-label', `${terms[i].title}, ${labels[i]}`));
        if (!tagged) {
            dialog.querySelector('summary').textContent = enabled
                ? 'Which smoothing gets the coefficient?' : 'Why does the pentagon flip work?';
        }
    }

    let drag;
    function showCase(next, initial) {
        if (terms === next && !initial) return;
        terms = next;
        drag = null;
        const selected = initial || terms[0];
        position = selected.position;
        const tagged = terms === puncture;
        cases[0].setAttribute('aria-pressed', String(!tagged));
        cases[1].setAttribute('aria-pressed', String(tagged));
        dialog.querySelector('#skein-hint').textContent = tagged
            ? 'Drag up or down, tap the disk, or select a term below.'
            : 'Drag up or sideways, tap the disk, or select a term below.';
        board.setAttribute('aria-label', tagged
            ? 'Cycle through the tagged arcs and the two resolutions around p'
            : 'Cycle through the crossing and both smoothings');
        board.innerHTML = tagged ? punctureDisk() : diagram(terms[0], true);
        equation.innerHTML = terms.map(equationTerm).join('');
        buttons = equation.querySelectorAll('button');
        buttons.forEach((button, i) => button.addEventListener('click', () => select(terms[i])));
        const details = dialog.querySelector('details');
        details.open = false;
        details.innerHTML = tagged ? punctureNote : crossingNote;
        setCoefficients();
        select(selected);
    }

    cases[0].addEventListener('click', () => showCase(crossing));
    cases[1].addEventListener('click', () => showCase(puncture));
    coefficients.addEventListener('change', () => {
        setCoefficients();
        highlight(drag?.id != null && drag.preview ? drag.preview : active);
    });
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
        const offset = terms === puncture ? event.clientY - drag.y : dy - dx;
        draw(Math.max(-1, Math.min(1, offset * 5 / board.clientWidth)));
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
    dialog.addEventListener('close', () => {
        drag = null;
        cancelAnimationFrame(frame);
        draw(active.position);
        highlight(active);
    });

    showCase(crossing);
    document.body.append(dialog);
    function addTrigger(parent, label, example) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'skein-trigger';
        button.setAttribute('aria-haspopup', 'dialog');
        button.setAttribute('aria-controls', dialog.id);
        button.innerHTML = (example === puncture ? punctureIcon(0) : diagram(crossing[0])) + label;
        button.addEventListener('click', () => {
            showCase(example);
            dialog.showModal();
        });
        parent.append(button);
        return button;
    }

    const trigger = addTrigger(overview, 'Explore a skein relation', crossing);
    const paper = document.querySelector('#punctured-surfaces .paper-actions');
    if (paper) addTrigger(paper, 'Interactive example', puncture);
    shareLinks.illustration(dialog, trigger, {
        aliases: ['skein-puncture'],
        state() {
            return {
                case: terms === puncture ? 'puncture' : '',
                term: terms.indexOf(active) || null,
                principal: coefficients.checked
            };
        },
        restore(params, id) {
            const next = id === 'skein-puncture' || params.get('case') === 'puncture' ? puncture : crossing;
            const term = params.get('term');
            coefficients.checked = params.get('principal') === '1';
            showCase(next, next.find((_, i) => String(i) === term) || next[0]);
        }
    });
})();
