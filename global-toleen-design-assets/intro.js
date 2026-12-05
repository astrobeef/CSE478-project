(/* Assemble the documentary introduction using native scroll distance and static fallbacks. */ function initializeReportIntroduction() {
    const root = document.querySelector('.report-introduction');
    if (!root) return;
    const montage = root.querySelector('.photo-montage');
    const assembly = root.querySelector('.newspaper-scene');
    const frames = Array.from(root.querySelectorAll('.montage-frame'));
    const sheets = Array.from(root.querySelectorAll('.paper-sheet'));
    const credit = root.querySelector('.montage-credit');
    const counter = root.querySelector('.assembly-count');
    const mainPaper = document.querySelector('.front-page-reveal');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let pendingFrame = null;
    let lastMontage = -1;
    let lastAssembly = -1;
    let userInteracted = false;
    let suppressReveal = false;

    /* Bound each phase while leaving native scrolling and input devices untouched. */
    function clamp(value) {
        return Math.max(0, Math.min(1, value));
    }

    /* Measure progress over the pinned scene's real scroll travel. */
    function sceneProgress(scene) {
        const stage = scene.querySelector('.intro-stage');
        return clamp(-scene.getBoundingClientRect().top / Math.max(1, scene.offsetHeight - stage.offsetHeight));
    }

    /* Keep one opaque photo under its incoming neighbor to avoid black flashes between frames. */
    function paintMontage(progress) {
        const position = progress * (frames.length - 1);
        const current = Math.min(frames.length - 1, Math.floor(position));
        // Hold the photograph for 70% of its interval, then perform one quick dissolve.
        const blend = clamp(((position - current) - 0.7) / 0.3);
        for (let index = 0; index < frames.length; index++) {
            const opacity = index === current ? 1 : index === current + 1 ? blend : 0;
            frames[index].style.setProperty('--frame-opacity', opacity.toFixed(4));
            frames[index].setAttribute('aria-hidden', String(opacity === 0));
            frames[index].inert = opacity === 0;
        }
        credit.textContent = frames[Math.min(frames.length - 1, current + (blend >= 0.5 ? 1 : 0))].dataset.credit;
    }

    /* Straighten the real front page while the completed collage recedes beneath it. */
    function paintMainReveal(progress) {
        const eased = progress * progress * (3 - 2 * progress);
        mainPaper.style.setProperty('--front-transform', progress >= 1 ? 'none' : `rotate(${((1 - eased) * 1.5).toFixed(4)}deg) scale(${(0.94 + eased * 0.06).toFixed(4)})`);
        assembly.style.setProperty('--collage-scale', (1 - eased * 0.06).toFixed(4));
        assembly.style.setProperty('--collage-opacity', (1 - eased).toFixed(4));
        assembly.style.setProperty('--assembly-ui-opacity', (1 - eased).toFixed(4));
        if (progress >= 1 && !reducedMotion.matches) {
            for (const sheet of sheets) {
                sheet.inert = true;
                sheet.setAttribute('aria-hidden', 'true');
            }
        }
    }

    /* Bring in three sheets, reserving the fourth viewport of travel for the main report. */
    function paintAssembly(progress) {
        const stage = progress * 4;
        const mobile = window.matchMedia('(max-width: 760px)').matches;
        const positions = mobile
            ? [{ x: 0, y: 0, angle: -2 }, { x: 0, y: 0, angle: 2 }, { x: 0, y: 0, angle: -1 }]
            : [{ x: -2, y: 0, angle: -3 }, { x: 2, y: 0, angle: 3 }, { x: 0, y: 0, angle: -1 }];
        for (let index = 0; index < sheets.length; index++) {
            const arrival = clamp(stage - index);
            const eased = arrival * arrival * (3 - 2 * arrival);
            const offset = positions[index];
            const translateY = offset.y + (1 - eased) * 115;
            const rotation = offset.angle + (1 - eased) * (index % 2 ? -8 : 8);
            const scale = 0.96 + eased * 0.04;
            sheets[index].style.setProperty('--sheet-transform', `translate(-50%, -50%) translate3d(${offset.x}vw, ${translateY.toFixed(4)}svh, 0) rotate(${rotation.toFixed(4)}deg) scale(${scale.toFixed(4)})`);
            sheets[index].style.setProperty('--sheet-opacity', clamp(arrival * 4).toFixed(4));
            sheets[index].setAttribute('aria-hidden', String(arrival < 0.01));
            sheets[index].inert = arrival < 0.01;
        }
        counter.textContent = String(Math.min(3, Math.floor(stage + 0.01)));
        assembly.style.setProperty('--invitation-opacity', (1 - clamp(stage / 0.35)).toFixed(4));
        assembly.style.setProperty('--assembly-paper-opacity', clamp((stage - 2.6) / 0.4).toFixed(4));
        paintMainReveal(suppressReveal ? 1 : clamp(stage - 3));
    }

    /* Update only changed phases, avoiding animation work when the reader reaches the charts. */
    function updateIntroduction() {
        pendingFrame = null;
        if (reducedMotion.matches || document.hidden) return;
        const photoProgress = sceneProgress(montage);
        const paperProgress = sceneProgress(assembly);
        // Re-enable the cinematic handoff when a reader deliberately scrolls back before it.
        if (suppressReveal && userInteracted && paperProgress <= 0.75) {
            suppressReveal = false;
            lastAssembly = -1;
        }
        if (Math.abs(photoProgress - lastMontage) > 0.0001) {
            paintMontage(photoProgress);
            lastMontage = photoProgress;
        }
        if (Math.abs(paperProgress - lastAssembly) > 0.0001) {
            paintAssembly(paperProgress);
            lastAssembly = paperProgress;
        }
    }

    /* Coalesce scroll, resize, and restored-page updates into a single animation frame. */
    function scheduleIntroduction() {
        if (!reducedMotion.matches && pendingFrame === null) pendingFrame = requestAnimationFrame(updateIntroduction);
    }

    /* Repaint responsive sheet positions even when resizing preserves the same scroll fraction. */
    function refreshIntroductionLayout() {
        lastMontage = -1;
        lastAssembly = -1;
        scheduleIntroduction();
    }

    /* Restore the contact sheet and completed collage when motion is reduced. */
    function configureIntroduction() {
        root.classList.toggle('intro-enhanced', !reducedMotion.matches);
        lastMontage = -1;
        lastAssembly = -1;
        if (reducedMotion.matches) {
            for (const frame of frames) {
                frame.removeAttribute('aria-hidden');
                frame.inert = false;
            }
            for (const sheet of sheets) {
                sheet.removeAttribute('aria-hidden');
                sheet.inert = false;
            }
            assembly.style.setProperty('--assembly-paper-opacity', '1');
            counter.textContent = '3';
            paintMainReveal(1);
        } else updateIntroduction();
        // Inform the map and chart-transition controllers after the introduction changes height.
        window.dispatchEvent(new Event('resize'));
    }

    /* Respect deliberate movement if an initial hash target is waiting for image loading. */
    function markUserInteraction() {
        userInteracted = true;
    }

    /* Immediately reveal destinations reached by skip links, chapter links, or direct hashes. */
    function revealNavigationTarget(target) {
        if (!target) return;
        suppressReveal = !root.contains(target);
        if (suppressReveal) paintMainReveal(1);
        lastAssembly = -1;
        scheduleIntroduction();
    }

    /* Clear decorative transforms before native in-page link navigation occurs. */
    function handleIntroductionLink(event) {
        const anchor = event.target.closest('a[href^="#"]');
        if (anchor) revealNavigationTarget(document.getElementById(anchor.getAttribute('href').slice(1)));
    }

    /* Honor browser history and address-bar hash changes without retaining a partial reveal. */
    function handleIntroductionHash() {
        revealNavigationTarget(document.getElementById(window.location.hash.slice(1)));
    }

    /* Keep any keyboard-focused front-page link at its final readable size. */
    function handleMainPaperFocus(event) {
        if (mainPaper.contains(event.target)) revealNavigationTarget(event.target);
    }

    /* Replace a failed selected photo with a readable message without changing scene geometry. */
    function showPhotoFailure(event) {
        const image = event.target;
        image.hidden = true;
        image.closest('figure').querySelector('.photo-failure').hidden = false;
    }

    /* Preserve direct chapter links after the introductory scenes establish their final height. */
    function restoreInitialHash() {
        const navigation = performance.getEntriesByType('navigation')[0];
        if (!userInteracted && navigation?.type !== 'back_forward' && window.location.hash) {
            const target = document.getElementById(window.location.hash.slice(1));
            if (target) {
                revealNavigationTarget(target);
                target.scrollIntoView({ block: 'start', behavior: 'instant' });
            }
        }
        window.dispatchEvent(new Event('resize'));
        scheduleIntroduction();
    }

    window.addEventListener('scroll', scheduleIntroduction, { passive: true });
    window.addEventListener('resize', refreshIntroductionLayout);
    window.addEventListener('pageshow', scheduleIntroduction);
    window.addEventListener('hashchange', handleIntroductionHash);
    window.addEventListener('load', restoreInitialHash, { once: true });
    window.addEventListener('wheel', markUserInteraction, { passive: true });
    window.addEventListener('touchstart', markUserInteraction, { passive: true });
    window.addEventListener('pointerdown', markUserInteraction, { passive: true });
    window.addEventListener('keydown', markUserInteraction);
    document.addEventListener('visibilitychange', scheduleIntroduction);
    document.addEventListener('click', handleIntroductionLink);
    document.addEventListener('focusin', handleMainPaperFocus);
    reducedMotion.addEventListener('change', configureIntroduction);
    for (const image of root.querySelectorAll('[data-report-photo]')) {
        image.addEventListener('error', showPhotoFailure);
        if (image.complete && !image.naturalWidth) showPhotoFailure({ target: image });
    }
    handleIntroductionHash();
    configureIntroduction();
})();
