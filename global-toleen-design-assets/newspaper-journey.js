/* Stage full-screen black questions before scroll-driven newspaper article expansions. */
(function initializeNewspaperJourney() {
    const overview = document.querySelector('#newspaper-overview');
    if (!overview) return;
    const closingCredits = document.querySelector('#closing-credits');
    const conclusionPanel = document.querySelector('#conclusion .conclusion-reading');
    let conclusionHeight = 0;
    let conclusionReadingEnd = 0;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stories = [];
    const previews = new Map();
    const bypassed = new Set();
    const selectors = { toleen: '.map-svg', brian: '#arrest-sankey svg', faith: '#lc-plot svg',
        megan: '#arrest-calendar .calendar-svg', shelby: '#nc-svg' };
    let frame = null;
    let captureFrame = null;
    let active = null;
    let dwellTimer = null;
    let firstConsumed = false;
    let autoStarted = null;
    let firstAutomatic = false;
    let navigationHeld = false;
    let pendingNavigation = null;
    let overviewResume = null;
    const overviewBookmarks = new Map();
    const layer = document.createElement('div');
    layer.className = 'paper-zoom-layer';
    layer.hidden = true;
    layer.inert = true;
    layer.setAttribute('aria-hidden', 'true');
    const miniature = overview.cloneNode(true);
    miniature.removeAttribute('id');
    miniature.removeAttribute('aria-labelledby');
    miniature.classList.add('journey-miniature');
    for (const node of miniature.querySelectorAll('[id]')) node.removeAttribute('id');
    for (const node of miniature.querySelectorAll('[data-story-copy]')) {
        node.dataset.copyStory = node.dataset.storyCopy;
        node.removeAttribute('data-story-copy');
    }
    for (const node of miniature.querySelectorAll('a, button')) {
        node.removeAttribute('href');
        node.removeAttribute('tabindex');
    }
    const ghost = document.createElement('article');
    ghost.className = 'zoom-article';
    ghost.innerHTML = '<p class="ghost-masthead">The Enforcement Record</p><h2 class="ghost-headline"></h2><div class="ghost-body"><div class="ghost-editorial"><p></p><p></p></div><figure><h3></h3><img alt=""><p class="ghost-fallback"></p></figure></div>';
    const ghostImage = ghost.querySelector('img');
    const black = document.createElement('div');
    black.className = 'journey-black';
    const question = document.createElement('p');
    question.className = 'zoom-question';
    const creditMirror = document.createElement('div');
    creditMirror.className = 'credits-stage credits-mirror';
    creditMirror.hidden = true;
    creditMirror.append(closingCredits.querySelector('.credits-copy').cloneNode(true));
    for (const node of creditMirror.querySelectorAll('[id]')) node.removeAttribute('id');
    const conclusionCopy = conclusionPanel.cloneNode(true);
    conclusionCopy.classList.add('conclusion-zoom-copy');
    conclusionCopy.hidden = true;
    layer.append(miniature, ghost, conclusionCopy, black, question, creditMirror);
    document.body.append(layer);
    const topButton = document.createElement('a');
    topButton.className = 'credits-top-button';
    topButton.href = '#top';
    topButton.textContent = 'Return to front page ↑';
    topButton.hidden = true;
    document.body.append(topButton);
    for (const card of overview.querySelectorAll('[data-overview-story]')) {
        const key = card.dataset.overviewStory;
        const chapter = document.getElementById(key);
        stories.push({ key, card, chapter, readingPanel: chapter.querySelector(':scope > .article-reading'),
            entry: document.getElementById('open-' + key), exit: document.getElementById('return-' + key),
            selector: selectors[key] });
    }
    stories.push({ key: 'conclusion', card: overview.querySelector('[data-conclusion-preview]'), chapter: document.getElementById('conclusion'),
        entry: document.getElementById('open-conclusion'), exit: null });

    /* Bound fractions after rapid scrolling, viewport resizing, or browser restoration. */
    function clamp(value) { return Math.max(0, Math.min(1, value)); }

    /* Ease a scroll-derived phase without intercepting native input. */
    function ease(value) { const t = clamp(value); return t * t * (3 - 2 * t); }

    /* Anchor the first handoff before the overview summary, adapting to loaded previews and font changes. */
    function firstOverviewTiming() {
        const paper = overview.getBoundingClientRect();
        const summary = overview.querySelector('[data-conclusion-copy] > p') || overview.querySelector('[data-conclusion-preview]');
        const summaryTop = summary.getBoundingClientRect().top;
        const distance = Math.max(innerHeight, paper.bottom - summaryTop + innerHeight * 1.2);
        return { paper, summaryTop, progress: clamp((innerHeight * 1.2 - summaryTop) / distance) };
    }

    /* Reserve one viewport of fully interactive reading travel at the end of each non-scrolling article. */
    function measureArticleBuffers() {
        for (const story of stories) {
            if (!story.readingPanel) continue;
            const panelHeight = story.readingPanel.getBoundingClientRect().height;
            const style = getComputedStyle(story.chapter);
            const paddingTop = Number.parseFloat(style.paddingTop) || 0;
            const paddingBottom = Number.parseFloat(style.paddingBottom) || 0;
            const stickyTop = Math.min(16, innerHeight - panelHeight - 16);
            const baseHeight = panelHeight + paddingTop + paddingBottom;
            const values = { '--article-base-height': baseHeight + 'px', '--article-reading-top': stickyTop + 'px' };
            for (const [property, value] of Object.entries(values)) {
                if (story.chapter.style.getPropertyValue(property) !== value) story.chapter.style.setProperty(property, value);
            }
            story.readingEndTop = stickyTop - paddingTop - innerHeight;
            story.exitStartTop = Math.min(innerHeight, panelHeight + stickyTop + paddingBottom);
        }
    }
    /* Freeze the actual SVG's resolved colors and typography inside an isolated image document. */
    function captureChart(story) {
        if (!story.selector) return false;
        const source = document.querySelector(story.selector);
        const minimum = story.key === 'toleen' ? 40 : 3;
        const chartRoot = story.chapter.querySelector('[data-chart-status]');
        if (chartRoot && chartRoot.dataset.chartStatus !== 'ready') return false;
        const marks = story.key === 'megan' ? '.month-cell .cell-fill'
            : story.key === 'shelby' ? '.nc-colhead' : 'path';
        if (!source || source.querySelectorAll(marks).length < minimum || source.closest('[hidden]')) return false;
        const copy = source.cloneNode(true);
        const originals = [source, ...source.querySelectorAll('*')];
        const copies = [copy, ...copy.querySelectorAll('*')];
        const properties = ['fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity',
            'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline',
            'letter-spacing', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'visibility', 'display'];
        for (let index = 0; index < copies.length; index++) {
            const style = getComputedStyle(originals[index]);
            copies[index].removeAttribute('tabindex');
            for (const property of properties) copies[index].style.setProperty(property, style.getPropertyValue(property));
        }
        copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        copy.setAttribute('width', source.viewBox.baseVal.width || source.getBoundingClientRect().width);
        copy.setAttribute('height', source.viewBox.baseVal.height || source.getBoundingClientRect().height);
        const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
        previews.set(story.key, url);
        for (const image of document.querySelectorAll('[data-chart-preview="' + story.key + '"]')) {
            image.src = url;
            image.hidden = false;
            image.nextElementSibling.hidden = true;
        }
        return true;
    }

    /* Capture each initial preview once; disconnect observers before animated dots create ongoing work. */
    function captureInitialPreviews() {
        captureFrame = null;
        for (const story of stories) {
            if (story.selector && !previews.has(story.key) && captureChart(story)) story.observer?.disconnect();
            if (story.selector && story.chapter.querySelector('[role="alert"]:not([hidden])')) {
                story.failed = true;
                story.observer?.disconnect();
                for (const fallback of document.querySelectorAll('[data-chart-preview="' + story.key + '"] + .preview-fallback')) {
                    fallback.textContent = 'Chart unavailable. Open this story for its loading message and source.';
                }
            }
        }
        restoreNavigationTarget();
        schedule();
    }

    /* Coalesce asynchronous chart rendering into one preview pass per frame. */
    function scheduleCapture() {
        if (captureFrame === null) captureFrame = requestAnimationFrame(captureInitialPreviews);
    }

    /* Refresh a changed calendar or citizenship snapshot after its original transition has settled. */
    function refreshChartPreview(event) {
        for (const story of stories) {
            if (story.key !== event.detail.key) continue;
            if (event.detail.status === 'ready') {
                story.failed = false;
                captureChart(story);
                if (active?.story === story) prepareArticle(story);
            }
        }
        scheduleCapture();
    }

    /* Select the existing marked question for the article that will open next. */
    function storyQuestion(story) { return story.entry.querySelector('.scene-question').textContent; }

    /* Copy marked article text into a decorative preview; no live chart or control is duplicated. */
    function prepareArticle(story) {
        const closing = story.key === 'conclusion';
        ghost.classList.toggle('is-conclusion', closing);
        ghost.querySelector('figure').hidden = closing;
        if (closing) {
            // #PLACEHOLDER_TEXT — mirror the one live conclusion, including its exact marked passages and layout.
            conclusionCopy.replaceChildren();
            for (const node of conclusionPanel.childNodes) conclusionCopy.append(node.cloneNode(true));
            for (const node of conclusionCopy.querySelectorAll('[id]')) node.removeAttribute('id');
            return;
        }
        // #PLACEHOLDER_TEXT — these preview passages mirror the editable marked source passages.
        ghost.querySelector('.ghost-headline').textContent = story.chapter.querySelector('.chapter-heading h2, h2').textContent;
        const source = story.selector
            ? story.chapter.querySelector(story.key === 'toleen' ? '.map-intro' : '.chapter-heading')
            : story.chapter.querySelector('[data-story-copy]') || story.chapter.querySelector('.closing-columns');
        const paragraphs = source ? source.querySelectorAll(':scope > p:not(.eyebrow)') : [];
        const copies = ghost.querySelector('.ghost-editorial');
        copies.replaceChildren();
        for (const paragraph of paragraphs) {
            // #PLACEHOLDER_TEXT — completed charts repeat only their brief reminder, not the overview explanation.
            copies.append(document.createComment('#PLACEHOLDER_TEXT — mirrored introductory reminder'), paragraph.cloneNode(true));
        }
        const title = story.chapter.querySelector('#map-title, .chart-title, #lc-title, #arrest-calendar-title, #nc-title');
        ghost.querySelector('figure h3').textContent = title?.textContent || '';
        const url = previews.get(story.key);
        ghostImage.hidden = !url;
        if (url) ghostImage.src = url;
        const fallback = ghost.querySelector('.ghost-fallback');
        fallback.hidden = !!url;
        fallback.textContent = story.key === 'conclusion' ? '' : story.card.querySelector('.preview-fallback, .pending-preview')?.textContent || 'Interactive data story';
    }

    /* Highlight the current story and freeze its article presentation at a scene boundary. */
    function activate(story, kind, scene, range) {
        layer.classList.toggle('is-ending', kind === 'ending');
        creditMirror.hidden = kind !== 'ending';
        if (active?.scene !== scene || active.kind !== kind) {
            active?.scene.classList.remove('is-journey-active');
            if (kind === 'exit') captureChart(story);
            prepareArticle(story);
            active = { story, kind, scene, range };
            scene.classList.add('is-journey-active');
            for (const card of miniature.querySelectorAll('[data-overview-story]')) card.classList.toggle('is-featured', card.dataset.overviewStory === story.key);
        }
        const closingZoom = story.key === 'conclusion' && kind !== 'ending';
        layer.classList.toggle('is-conclusion-zoom', closingZoom);
        ghost.hidden = closingZoom;
        conclusionCopy.hidden = !closingZoom;
        layer.hidden = false;
    }

    /* Match the visible paper before darkening; a full-size copy avoids any fit-to-screen shrink. */
    function alignPaperCopy(followVisiblePaper) {
        const bounds = overview.getBoundingClientRect();
        const style = getComputedStyle(overview);
        miniature.style.left = bounds.left + 'px';
        miniature.style.right = 'auto';
        miniature.style.width = bounds.width + 'px';
        miniature.style.top = followVisiblePaper ? bounds.top + 'px' : '0px';
        miniature.style.minHeight = followVisiblePaper ? bounds.height + 'px' : '0px';
        miniature.style.paddingTop = style.paddingTop;
        miniature.style.paddingRight = style.paddingRight;
        miniature.style.paddingBottom = style.paddingBottom;
        miniature.style.paddingLeft = style.paddingLeft;
        miniature.style.transform = 'none';
        layer.classList.toggle('is-live-paper', followVisiblePaper);
    }

    /* Zoom only the selected article; the newspaper itself retains its actual width and scale. */
    function paintArticle(story, zoom, followVisiblePaper = false) {
        alignPaperCopy(followVisiblePaper);
        const card = story.key === 'conclusion'
            ? miniature.querySelector('[data-conclusion-preview]')
            : miniature.querySelector('[data-overview-story="' + story.key + '"]');
        // Center the closing paragraph under black before expanding it, rather than zooming
        // toward a preview positioned below the visible part of a long newspaper overview.
        if (story.key === 'conclusion') {
            const paragraph = card.getBoundingClientRect();
            miniature.style.top = (innerHeight / 2 - paragraph.top - paragraph.height / 2) + 'px';
        }
        const small = card.getBoundingClientRect();
        const closing = story.key === 'conclusion';
        const destination = closing ? conclusionPanel.getBoundingClientRect() : null;
        const fullWidth = closing ? destination.width : innerWidth - 16;
        const fullHeight = closing ? destination.height : innerHeight - 16;
        const targetLeft = closing ? destination.left : 8;
        const article = closing ? conclusionCopy : ghost;
        const startScale = Math.min(small.width / fullWidth, small.height / fullHeight);
        const scale = startScale + (1 - startScale) * zoom;
        article.style.width = fullWidth + 'px';
        article.style.height = fullHeight + 'px';
        article.style.left = (small.left + (targetLeft - small.left) * zoom) + 'px';
        article.style.top = (small.top + (8 - small.top) * zoom) + 'px';
        article.style.transform = 'scale(' + scale + ')';
        article.style.opacity = zoom > 0 ? '1' : '0';
        miniature.style.opacity = 1 - zoom;
    }

    /* Paint the black plane independently so a visible question never sits over paper or charts. */
    function paintBlack(darkness, questionOpacity, text) {
        black.style.opacity = questionOpacity > 0 ? '1' : String(darkness);
        question.textContent = text;
        question.style.opacity = String(questionOpacity);
        question.style.transform = 'translate(-50%, -50%) scale(' + (0.97 + questionOpacity * 0.03) + ')';
        layer.dataset.phase = questionOpacity > 0 ? 'black-question' : darkness >= 1 ? 'black' : 'zoom';
    }

    /* Reveal an article from a fully black question, using only scrolling after the question appears. */
    function paintEntry(story, progress, firstManual = false) {
        const range = firstManual || story === stories[0] ? overview : story.entry;
        activate(story, 'entry', story.entry, range);
        let zoom, darkness, opacity;
        if (firstManual) {
            const beforeSummary = ease((innerHeight * 1.2 - firstOverviewTiming().summaryTop) / (innerHeight * 0.2));
            darkness = Math.max(ease(progress / 0.15), beforeSummary) * (1 - ease((progress - 0.48) / 0.4));
            opacity = ease((progress - 0.17) / 0.1) * (1 - ease((progress - 0.33) / 0.12));
            zoom = ease((progress - 0.42) / 0.48);
        } else {
            opacity = 1 - ease(progress / 0.18);
            zoom = ease((progress - 0.14) / 0.76);
            darkness = 1 - ease((progress - 0.23) / 0.63);
        }
        paintArticle(story, zoom, (firstManual || story === stories[0]) && zoom === 0);
        paintBlack(darkness, opacity, storyQuestion(story));
        // Keep the identical closing frame opaque until it meets the live conclusion at the entry boundary.
        layer.style.opacity = story.key === 'conclusion' ? '1' : String(1 - ease((progress - 0.9) / 0.1));
    }

    /* Fold the current article into the paper, then cover it completely before revealing the next question. */
    function paintExit(story, next, progress) {
        activate(story, 'exit', story.exit, story.exit);
        const zoom = 1 - ease((progress - 0.1) / 0.45);
        paintArticle(story, zoom);
        paintBlack(ease((progress - 0.55) / 0.2), ease((progress - 0.78) / 0.2), storyQuestion(next));
        layer.style.opacity = String(ease(progress / 0.1));
    }

    /* Measure the live conclusion so longer edited paragraphs finish reading before the closing fade. */
    function measureConclusion() {
        const panel = conclusionPanel.getBoundingClientRect();
        const height = Math.ceil(panel.height);
        if (height !== conclusionHeight) {
            conclusionHeight = height;
            conclusionPanel.parentElement.style.setProperty('--conclusion-panel-height', height + 'px');
        }
        const lastParagraph = conclusionPanel.querySelector('.closing-columns > p:last-child');
        const contentBottom = lastParagraph.getBoundingClientRect().bottom - panel.top;
        const lastParagraphVisible = Math.max(0, contentBottom + 8 - innerHeight);
        const readingEnd = lastParagraphVisible + innerHeight * 1.5;
        if (readingEnd !== conclusionReadingEnd) {
            conclusionReadingEnd = readingEnd;
            conclusionPanel.parentElement.style.setProperty('--conclusion-reading-travel', readingEnd + 'px');
        }
    }

    /* Cover the held conclusion, then reveal names only on solid black, using reversible native scroll. */
    function paintCredits(story, travel) {
        activate(story, 'ending', closingCredits, story.chapter);
        const readingEnd = conclusionReadingEnd;
        const fade = ease((travel - readingEnd) / (innerHeight * 0.5));
        const names = ease((travel - readingEnd - innerHeight * 0.5) / (innerHeight * 0.3));
        paintBlack(fade, 0, '');
        creditMirror.style.opacity = String(names);
        layer.style.opacity = '1';
        topButton.hidden = names < 0.5;
    }

    /* Remove every presentation layer before readers interact with the actual article. */
    function clearPresentation() {
        active?.scene.classList.remove('is-journey-active');
        active = null;
        layer.hidden = true;
        topButton.hidden = true;
        layer.classList.remove('is-live-paper', 'is-ending', 'is-conclusion-zoom');
        creditMirror.hidden = true;
        conclusionCopy.hidden = true;
    }

    /* Stop a pending first-overview dwell when the reader leaves, navigates, or hides the tab. */
    function cancelDwell() {
        if (dwellTimer !== null) clearTimeout(dwellTimer);
        dwellTimer = null;
    }

    /* Begin the only automatic fade after four seconds at the boundary before the overview summary. */
    function beginAutomaticFade() {
        dwellTimer = null;
        if (motion.matches || document.hidden) return;
        firstConsumed = true;
        firstAutomatic = true;
        autoStarted = performance.now();
        schedule();
    }

    /* Offer the first black question immediately when readers choose Continue or its overview article. */
    function showFirstQuestion() {
        overviewResume = null;
        cancelDwell();
        firstConsumed = true;
        firstAutomatic = true;
        navigationHeld = false;
        autoStarted = performance.now() - 700;
        bypassed.delete(overview);
        const top = firstOverviewTiming().summaryTop + scrollY - innerHeight * 1.2;
        window.scrollTo({ top, behavior: 'instant' });
        schedule();
    }

    /* Open the saved next question under solid black, skipping earlier articles without resetting chart state. */
    function openResumedStory() {
        const story = overviewResume;
        if (!story) { showFirstQuestion(); return; }
        overviewResume = null;
        cancelDwell();
        pendingNavigation = null;
        firstConsumed = true;
        firstAutomatic = false;
        autoStarted = null;
        bypassCurrentScene();
        bypassed.delete(story.entry);
        navigationHeld = false;
        history.pushState(null, '', '#open-' + story.key);
        story.entry.scrollIntoView({ block: 'start', behavior: 'instant' });
        story.entry.setAttribute('tabindex', '-1');
        story.entry.focus({ preventScroll: true });
        if (!motion.matches) paintEntry(story, 0);
        schedule();
    }

    /* Remember the visible newspaper position before an overview link opens its one live article. */
    function rememberOverviewPosition(link, target) {
        if (!link.closest('#newspaper-overview')) return;
        const story = stories.find(/* Match the existing question or live article without changing chapter IDs. */ item => target === item.entry || target === item.chapter);
        if (!story) return;
        overviewBookmarks.set(story.key, { top: link.getBoundingClientRect().top, link });
    }

    /* Restore the newspaper reading spot and advance its next scroll handoff to the following story. */
    function returnToOverview(link) {
        const index = stories.findIndex(/* Identify the article being left while keeping the current chart order. */ story => story.key === link.getAttribute('data-return-story'));
        const bookmark = overviewBookmarks.get(stories[index]?.key);
        pendingNavigation = null;
        keepReading();
        overviewResume = stories[index + 1] || stories[0];
        navigationHeld = true;
        const label = overviewResume.key === 'conclusion' ? 'the conclusion' : overviewResume.card.querySelector('h3').textContent;
        document.querySelector('#overview-continue').textContent = 'Continue to ' + label;
        history.pushState(null, '', '#newspaper-overview');
        if (bookmark) {
            window.scrollTo({ top: bookmark.link.getBoundingClientRect().top + scrollY - bookmark.top, behavior: 'instant' });
            bookmark.link.focus({ preventScroll: true });
        } else {
            overview.scrollIntoView({ block: 'start', behavior: 'instant' });
            document.getElementById('overview-title').focus({ preventScroll: true });
        }
        schedule();
    }

    /* Keep unfinished map reading at its saved year when its entry handoff completes. */
    function resumeMapReading() {
        const mapRoot = document.querySelector('#detainer-story');
        if (mapRoot.dataset.readingPaused !== 'true') return;
        const bounds = mapRoot.getBoundingClientRect();
        if (bounds.top >= innerHeight || bounds.bottom <= 0) return;
        mapRoot.removeAttribute('data-reading-paused');
        if (stories[0].resumeYear) {
            const year = stories[0].resumeYear;
            stories[0].resumeYear = null;
            location.hash = 'fy-' + year;
        }
        window.dispatchEvent(new Event('resize'));
    }

    /* Advance timed fading only for its 700ms duration; all subsequent progress comes from native scroll. */
    function update() {
        frame = null;
        measureConclusion();
        measureArticleBuffers();
        if (overviewResume && !navigationHeld && !document.hidden) {
            const timing = firstOverviewTiming();
            if (timing.paper.bottom <= 1) { openResumedStory(); return; }
            if (timing.paper.bottom > 1) {
                if (motion.matches && timing.paper.bottom <= innerHeight) { openResumedStory(); return; }
                if (!motion.matches && timing.progress >= 0.27) { openResumedStory(); return; }
                if (!motion.matches && timing.progress > 0) {
                    paintEntry(overviewResume, timing.progress, true);
                    return;
                }
            }
        }
        if (motion.matches || document.hidden) { cancelDwell(); clearPresentation(); return; }
        if (navigationHeld) { cancelDwell(); clearPresentation(); return; }
        const height = innerHeight;
        for (const range of bypassed) {
            const rect = range.getBoundingClientRect();
            if (rect.bottom <= 0 || rect.top >= height) bypassed.delete(range);
        }
        const { paper, summaryTop, progress: firstProgress } = firstOverviewTiming();
        const onPaper = summaryTop <= height * 1.25 && summaryTop >= height * 1.2 && paper.bottom > 1;
        if (!overviewResume && !firstConsumed && onPaper && !bypassed.has(overview) && dwellTimer === null) dwellTimer = setTimeout(beginAutomaticFade, 4000);
        if (!onPaper) cancelDwell();
        if (!overviewResume && summaryTop <= height * 1.25 && paper.bottom > 1 && !bypassed.has(overview)) {
            if (firstProgress > 0) {
                cancelDwell();
                firstConsumed = true;
                paintEntry(stories[0], firstProgress, !firstAutomatic);
                return;
            }
            if (autoStarted !== null) {
                activate(stories[0], 'entry', stories[0].entry, overview);
                paintArticle(stories[0], 0, true);
                const elapsed = performance.now() - autoStarted;
                paintBlack(ease(elapsed / 450), ease((elapsed - 450) / 250), storyQuestion(stories[0]));
                layer.style.opacity = '1';
                if (elapsed < 700) schedule();
                return;
            }
        }
        for (let index = 1; index < stories.length; index++) {
            const story = stories[index];
            const entry = story.entry.getBoundingClientRect();
            if (entry.top <= 24 && entry.bottom > 1 && !bypassed.has(story.entry)) {
                paintEntry(story, clamp(-entry.top / entry.height));
                return;
            }
        }
        for (let index = 0; index < stories.length - 1; index++) {
            const story = stories[index];
            const exit = story.exit.getBoundingClientRect();
            if (exit.top < height && exit.bottom > 0 && !bypassed.has(story.exit)) {
                if (story.readingPanel && (story.chapter.getBoundingClientRect().top > story.readingEndTop || exit.top >= story.exitStartTop)) {
                    clearPresentation();
                    return;
                }
                const startTop = story.readingPanel ? story.exitStartTop : height;
                paintExit(story, stories[index + 1], clamp((startTop - exit.top) / startTop));
                return;
            }
        }
        const closing = stories[stories.length - 1];
        const ending = closing.chapter.getBoundingClientRect();
        if (ending.top <= 0 && ending.bottom > 0 && !bypassed.has(closing.chapter)) {
            const travel = -ending.top;
            if (travel > conclusionReadingEnd) paintCredits(closing, travel);
            else clearPresentation();
            return;
        }
        resumeMapReading();
        clearPresentation();
    }

    /* Coalesce scroll, resize, load, and short timed fade work into one frame. */
    function schedule() { if (frame === null) frame = requestAnimationFrame(update); }

    /* Bypass decorative presentation for direct navigation or keyboard focus in a real article. */
    function bypassCurrentScene() {
        cancelDwell();
        if (active) bypassed.add(active.range);
        clearPresentation();
    }

    /* Preserve map state before an explicit early return or chapter jump. */
    function saveMapReading(link, target) {
        if (!link.closest('#toleen') || target.closest('#toleen')) return;
        stories[0].resumeYear = document.querySelector('.title-year').textContent;
        document.querySelector('#detainer-story').dataset.readingPaused = 'true';
        captureChart(stories[0]);
    }

    /* Route ordinary anchors natively and keep the first question independent of an empty entry spacer. */
    function navigate(event) {
        const link = event.target.closest('a[href^="#"]');
        if (!link) return;
        const target = document.getElementById(link.hash.slice(1));
        if (!target) return;
        saveMapReading(link, target);
        rememberOverviewPosition(link, target);
        navigationHeld = false;
        if (link.hasAttribute('data-return-story')) {
            event.preventDefault();
            returnToOverview(link);
            return;
        }
        if (target !== overview && !overview.contains(target)) overviewResume = null;
        if (target === stories[0].entry && !motion.matches) {
            event.preventDefault();
            history.pushState(null, '', link.hash);
            showFirstQuestion();
            return;
        }
        bypassCurrentScene();
        schedule();
    }

    /* Re-anchor initial chapter links after asynchronous chart rendering establishes the final article positions. */
    function restoreNavigationTarget() {
        if (!pendingNavigation) return;
        for (const story of stories) {
            if (story.selector && !previews.has(story.key) && !story.failed) return;
        }
        measureArticleBuffers();
        const target = pendingNavigation;
        pendingNavigation = null;
        target.scrollIntoView({ block: 'start', behavior: 'instant' });
        schedule();
    }

    /* Honor initial hashes, restored pages, and later address-bar changes without leaving an entry overlay behind. */
    function revealHash() {
        const target = document.getElementById(location.hash.slice(1));
        if (!target) return;
        if (target !== overview && !overview.contains(target)) overviewResume = null;
        if (target === stories[0].entry && !motion.matches) { showFirstQuestion(); return; }
        bypassCurrentScene();
        navigationHeld = false;
        pendingNavigation = null;
        if (target.matches('.paper-scene')) bypassed.delete(target);
        for (const story of stories) {
            if (story.chapter === target || story.chapter.contains(target)) {
                bypassed.add(story === stories[0] ? overview : story.entry);
                firstConsumed = true;
                navigationHeld = true;
                if (target === story.chapter) pendingNavigation = target;
            }
        }
        if (target.closest('#toleen')) {
            document.querySelector('#detainer-story').removeAttribute('data-reading-paused');
            stories[0].resumeYear = null;
        }
        restoreNavigationTarget();
        schedule();
    }

    /* Keep real article controls visible when reached by keyboard; question skip links remain independent. */
    function revealFocusedContent(event) {
        if (event.target === topButton) return;
        if (!event.target.closest('.paper-scene')) bypassCurrentScene();
    }

    /* Leave the overview readable until the reader deliberately continues or scrolls forward. */
    function keepReading() {
        firstConsumed = true;
        firstAutomatic = false;
        autoStarted = null;
        navigationHeld = false;
        cancelDwell();
        bypassed.add(overview);
        clearPresentation();
    }

    /* Refresh shared article copy after source editing without changing any black-screen or zoom phase. */
    function refreshArticleCopy() {
        if (active) prepareArticle(active.story);
        schedule();
    }

    /* Use static black questions and ordinary articles when motion is reduced. */
    function configureMotion() {
        cancelDwell();
        document.body.classList.toggle('newspaper-journey', !motion.matches);
        bypassed.clear();
        clearPresentation();
        window.dispatchEvent(new Event('resize'));
        revealHash();
        schedule();
    }

    /* Release direct-link protection only when the reader deliberately resumes native scrolling. */
    function resumeScrollJourney(event) {
        if (event.type === 'keydown' && !['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) return;
        navigationHeld = false;
        pendingNavigation = null;
        schedule();
    }

    /* Retain a useful source-linked fallback if a preview or editorial photograph fails. */
    function imageFailed(event) {
        const image = event.target;
        if (image.matches('[data-chart-preview]')) {
            image.hidden = true;
            image.nextElementSibling.hidden = false;
        } else if (image.matches('.editorial-photo img')) {
            image.hidden = true;
            const fallback = image.closest('figure').querySelector('.photo-unavailable');
            if (fallback) fallback.hidden = false;
        }
    }

    for (const story of stories) {
        if (!story.selector) continue;
        const parent = story.chapter.querySelector('.visual-column');
        story.observer = new MutationObserver(scheduleCapture);
        story.observer.observe(parent, { childList: true, subtree: true, characterData: true,
            attributes: true, attributeFilter: ['hidden', 'role', 'data-chart-status'] });
    }
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('wheel', resumeScrollJourney, { passive: true });
    window.addEventListener('touchmove', resumeScrollJourney, { passive: true });
    window.addEventListener('keydown', resumeScrollJourney);
    window.addEventListener('resize', schedule);
    window.addEventListener('hashchange', revealHash);
    window.addEventListener('pageshow', revealHash);
    window.addEventListener('newspaper:editorial-update', refreshArticleCopy);
    window.addEventListener('newspaper:chart-update', refreshChartPreview);
    window.addEventListener('load', scheduleCapture, { once: true });
    window.addEventListener('load', revealHash, { once: true });
    window.addEventListener('load', restoreNavigationTarget, { once: true });
    document.addEventListener('click', navigate);
    document.addEventListener('focusin', revealFocusedContent);
    document.addEventListener('error', imageFailed, true);
    document.addEventListener('visibilitychange', schedule);
    document.querySelector('#overview-stay').addEventListener('click', keepReading);
    document.querySelector('#overview-continue').addEventListener('click', openResumedStory);
    motion.addEventListener('change', configureMotion);
    scheduleCapture();
    configureMotion();
})();
