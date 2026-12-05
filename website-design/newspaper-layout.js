/* Populate printed article mirrors and internal related reads without changing the story transitions. */
(function initializeNewspaperLayout() {
    const template = document.querySelector('#edition-related-stories');
    if (!template) return;
    const keys = ['toleen', 'megan', 'shelby', 'brian', 'faith'];
    let copyFrame = null;
    let measureFrame = null;
    const sizes = new WeakMap();

    /* Clone only the canonical explanation paragraphs, never captions, credits, or chart instructions. */
    function copyExplanation(key) {
        const source = document.querySelector('[data-story-copy="' + key + '"]');
        if (!source) return;
        const paragraphs = source.querySelectorAll(':scope > p:not(.eyebrow)');
        for (const mirror of document.querySelectorAll('[data-copy-story="' + key + '"]')) {
            if (mirror === source) continue;
            const fragment = document.createDocumentFragment();
            for (const paragraph of paragraphs) {
                // #PLACEHOLDER_TEXT — edit the marked canonical article passage; this is its exact mirror.
                fragment.append(document.createComment('#PLACEHOLDER_TEXT — mirrored from the full article'), paragraph.cloneNode(true));
            }
            mirror.replaceChildren(fragment);
        }
    }

    /* Mirror each chapter headline into its related-story links while preserving one editable source. */
    function copyHeadlines() {
        for (const key of keys) {
            const headline = document.querySelector('#' + key + ' .chapter-heading h2');
            if (!headline) continue;
            for (const target of document.querySelectorAll('.related-story[data-related-story="' + key + '"] h4')) {
                // #PLACEHOLDER_TEXT — this headline mirrors its marked chapter heading.
                target.textContent = headline.textContent;
            }
        }
    }

    /* Keep the compact closing article and its decorative copy tied to the single final conclusion. */
    function copyConclusion() {
        const conclusion = document.querySelector('#conclusion');
        for (const preview of document.querySelectorAll('[data-conclusion-preview]')) {
            // #PLACEHOLDER_TEXT — edit the marked final headline and paragraphs; these are their mirrors.
            preview.querySelector('[data-conclusion-headline]').textContent = conclusion.querySelector('h2').textContent;
            const copy = preview.querySelector('[data-conclusion-copy]');
            copy.replaceChildren();
            for (const paragraph of conclusion.querySelectorAll('.closing-columns > p')) {
                copy.append(document.createComment('#PLACEHOLDER_TEXT — mirrored conclusion'), paragraph.cloneNode(true));
            }
        }
    }

    /* Keep every related link inside this report and exclude the article already being read. */
    function buildRelatedStories() {
        for (const rail of document.querySelectorAll('.related-stories')) {
            const content = template.content.cloneNode(true);
            const current = rail.dataset.currentStory;
            for (const story of content.querySelectorAll('[data-related-story]')) {
                if (story.dataset.relatedStory === current) story.remove();
            }
            rail.querySelector('.related-grid').replaceChildren(content);
        }
    }

    /* Refresh mirrors together so a source edit cannot leave the overview and related headlines inconsistent. */
    function refreshEditorialContent() {
        copyFrame = null;
        for (const key of keys) copyExplanation(key);
        copyHeadlines();
        copyConclusion();
        window.dispatchEvent(new Event('newspaper:editorial-update'));
        scheduleMeasurements();
    }

    /* Coalesce source mutations, including future live authoring, into one editorial refresh. */
    function scheduleEditorialRefresh() {
        if (copyFrame === null) copyFrame = requestAnimationFrame(refreshEditorialContent);
    }

    /* Pin only rails that fit completely; taller rails remain ordinary readable document content. */
    function refreshMeasurements() {
        measureFrame = null;
        for (const rail of document.querySelectorAll('.related-stories')) {
            if (rail.closest('.paper-zoom-layer')) continue;
            const fits = innerWidth >= 1200 && rail.getBoundingClientRect().height <= innerHeight - 40;
            rail.classList.toggle('is-pinnable', fits);
        }
        // Refresh the map's cached fiscal-year positions after editorial columns or fonts change size.
        window.dispatchEvent(new Event('resize'));
    }

    /* Batch geometry notifications without adding a continuous rendering loop. */
    function scheduleMeasurements() {
        if (measureFrame === null) measureFrame = requestAnimationFrame(refreshMeasurements);
    }

    /* React only to meaningful size changes, avoiding resize feedback from stable pinned layouts. */
    function observeLayoutSizes(entries) {
        let changed = false;
        for (const entry of entries) {
            const previous = sizes.get(entry.target);
            const current = entry.contentRect;
            if (!previous || Math.abs(previous.width - current.width) > 1 || Math.abs(previous.height - current.height) > 1) {
                sizes.set(entry.target, { width: current.width, height: current.height });
                changed = true;
            }
        }
        if (changed) scheduleMeasurements();
    }

    /* Preserve the internal story link and credit when its decorative context photograph is unavailable. */
    function showRelatedPhotoFailure(event) {
        const image = event.target;
        if (!image.matches('.related-photo')) return;
        image.hidden = true;
        const link = image.closest('.related-story-link');
        if (!link.querySelector('.related-photo-fallback')) {
            const message = document.createElement('span');
            message.className = 'related-photo-fallback';
            message.textContent = 'Context photograph unavailable';
            link.prepend(message);
        }
    }

    buildRelatedStories();
    refreshEditorialContent();
    const copyObserver = new MutationObserver(scheduleEditorialRefresh);
    copyObserver.observe(document.querySelector('#conclusion'), { subtree: true, childList: true, characterData: true });
    for (const key of keys) {
        const source = document.querySelector('[data-story-copy="' + key + '"]');
        const headline = document.querySelector('#' + key + ' .chapter-heading h2');
        if (source) copyObserver.observe(source, { subtree: true, childList: true, characterData: true });
        if (headline) copyObserver.observe(headline, { subtree: true, childList: true, characterData: true });
    }
    const sizeObserver = new ResizeObserver(observeLayoutSizes);
    for (const node of document.querySelectorAll('#newspaper-overview, .edition-article, .related-stories')) sizeObserver.observe(node);
    // Real browser resize events also change rail fit; synthetic map notifications need no extra pass.
    /* Refresh rail fit for native viewport changes while leaving synthetic geometry notifications settled. */
    function handleViewportResize(event) { if (event.isTrusted) scheduleMeasurements(); }
    window.addEventListener('resize', handleViewportResize);
    document.addEventListener('error', showRelatedPhotoFailure, true);
    if (document.fonts) document.fonts.ready.then(scheduleMeasurements);
})();
