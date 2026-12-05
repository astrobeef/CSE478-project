// Load the independent Sankey controls after the copied chart renderer is available.
(/* Compute initializeShowcase for the current chart data. */ async function initializeShowcase() {
    const selector = document.querySelector('#preview-state');
    const status = document.querySelector('#brian-load');
    try {
        if (!window.d3 || !d3.sankey) throw new Error('The bundled D3 libraries could not be loaded.');
        for (const state of window.arrestSankeyStates) selector.add(new Option(state, state));
        const rows = await d3.csv('data/brian-data/arrest-episodes-2026-04.csv');
        // Render only the arrest chapter when its location filter changes.
        /* Compute renderArrests for the current chart data. */ function renderArrests() {
            window.updateArrestSankey(rows, selector.value, '2026-04');
        }
        selector.addEventListener('change', renderArrests);
        selector.disabled = false;
        renderArrests();
        status.hidden = true;
    } catch (error) {
        status.setAttribute('role', 'alert');
        status.textContent = 'Could not load arrest episodes. Open global-toleen-design.html with Live Server. ' + error.message;
    }
})();
