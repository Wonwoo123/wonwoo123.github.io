clean_html = """<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <script src="./theme.js"></script>
    <title>Research and Publications | Wonwoo Kang</title>
    <meta name="description" content="Browse Wonwoo Kang’s papers and preprints by research area, with abstracts, BibTeX citations, proceedings, and related talks.">
    <link rel="canonical" href="https://wonwoo123.github.io/research.html">
    <link rel="icon" type="image/png" href="./Images/favicon.png">
    <link href="./main.css" rel="stylesheet" type="text/css">
    <link href="./skein.css" rel="stylesheet">
    <link href="./snake.css" rel="stylesheet">
    <link href="./unimodality.css" rel="stylesheet">
    <script defer src="./share-links.js"></script>
    <script defer src="./research.js"></script>
    <script defer src="./skein.js"></script>
    <script defer src="./snake.js"></script>
    <script defer src="./unimodality.js"></script>
    <script defer src="./bibtex.js"></script>
    <script>
    function togglePanel(id) {
        const panel = document.getElementById(id);
        const control = document.querySelector('[aria-controls="' + id + '"]');
        panel.hidden = !panel.hidden;
        control.setAttribute('aria-expanded', String(!panel.hidden));
    }

    // Keep the existing abstract and citation link targets.
    function toggleAbstract(id) { togglePanel(id); }
    function toggleBibtex(id) { togglePanel(id); }
    </script>
    <script>
    window.MathJax = {
      tex: {
        inlineMath: [['$', '$'], ['\\\\(', '\\\\)']]
      }
    };
    </script>
    <script id="MathJax-script" async src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js"></script>
</head>

<body>
    <header class="site-header">
        <h1>Wonwoo Kang <span lang="ko">강원우</span></h1>
        <nav id="nav" aria-label="Main">
            <ul>
                <li><a href="index.html">Home</a></li>
                <li><a aria-current="page" href="research.html">Research</a></li>
                <li><a href="talks.html">Talks</a></li>
                <li><a href="teaching.html">Teaching</a></li>
                <li><a href="CV.pdf" aria-label="CV (PDF)">CV <small>PDF</small></a></li>
            </ul>
        </nav>
    </header>

    <div id="wrapper">
        <main id="main" class="papers">
            <section class="research-overview">
                <h2 class="page-title">Research</h2>
                <p>
                    My research primarily focuses on the combinatorial and geometric aspects of cluster algebras,
                    particularly those arising from surfaces and orbifolds. I am interested in how geometric
                    configurations of curves give rise to algebraic identities and combinatorial structures.
                </p>
                <p>
                    I also work on topological data analysis, network science, and quantitative finance,
                    exploring applications of mathematical methods to complex data and dynamical systems.
                </p>
                <div class="illustration-links"></div>
            </section>

            <h2>Published Papers</h2>
            <ol reversed>
                <!-- zotero-sync-published -->
            </ol>

            <h2>Preprints</h2>
            <ol reversed>
                <!-- zotero-sync-preprints -->
            </ol>
        </main>
    </div>
</body>
</html>"""

with open("research.html", "w", encoding="utf-8") as f:
    f.write(clean_html)
print("Created research page template.")
