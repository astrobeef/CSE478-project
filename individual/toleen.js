/* Local D3 chapter: settings, data, drawing, page scrolling, then tooltips. */
(() => {
    const dataDir = new URL("../data/toleen-data/", document.currentScript.src);
    const SETTINGS = {
        firstYear: 2003,
        lastYear: 2025,
        mapWidth: 820,
        mapHeight: 450,
        transitionMs: 180,
        activationFraction: 0.4,
        thresholds: [50, 250, 1000, 2500, 5000, 10000, 20000],
        colors: [
            "#f6d8df", "#ebb3c2", "#dc8ca5", "#c85f83",
            "#ab3c67", "#89244f", "#651338", "#430b24"
        ],
        rangeLabels: [
            "0–49", "50–249", "250–999", "1,000–2,499",
            "2,500–4,999", "5,000–9,999", "10,000–19,999", "20,000+"
        ]
    };

    // Map recorded counts to the same eight color bands in every fiscal year.
    function createColorScale(d3Library) {
        return d3Library.scaleThreshold().domain(SETTINGS.thresholds).range(SETTINGS.colors);
    }

    const root = d3.select("#detainer-story");
    const layout = root.select(".story-layout");
    const loading = root.select(".load-status");
    const timeline = root.select(".timeline");
    const mapPanel = root.select(".map-panel");
    const map = root.select(".map-svg");
    const legend = root.select(".legend-bands");
    const overview = root.select(".year-overview svg");
    const titleYear = root.select(".title-year");
    const fiscalPeriod = root.select(".fiscal-period");
    const nationalTotal = root.select(".national-summary strong");
    const coverage = root.select(".coverage-note");
    const earlyCoverage = root.select(".early-coverage-note");
    const tooltip = root.select(".state-tooltip");
    const liveStatus = root.select(".live-status");

    const years = d3.range(SETTINGS.firstYear, SETTINGS.lastYear + 1);
    const formatCount = d3.format(",d");
    const colors = createColorScale(d3);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const overviewY = d3.scaleLinear().domain([SETTINGS.firstYear, SETTINGS.lastYear]).range([8, 432]);

    let annualByYear;
    let countsByYear;
    let annotationsByYear;
    let features;
    let sections;
    let states;
    let currentDot;
    let sectionPositions = [];
    let mapHeight = 0;
    let selectedState = null;
    const sharedMap = root.select("[data-shared-state]").size() > 0;
    document.addEventListener("stateSelected", event => {
        selectedState = event.detail;
        if (activeYear !== null) {
            updateYear(activeYear, true);
            measureLayout();
        }
    });
    let activeYear = null;
    let pendingFrame = null;

    // Load the two CSV tables and map boundaries, then connect native page scrolling.
    async function initialize() {
        try {
            const files = await Promise.all([
                d3.csv(new URL("detainers.csv", dataDir)),
                d3.csv(new URL("timeline.csv", dataDir)),
                d3.json(new URL("states.geojson", dataDir))
            ]);
            prepareData(...files);
            drawMap();
            drawLegend();
            drawTimeline();
            updateYear(SETTINGS.firstYear, true);
            layout.property("hidden", false);
            loading.property("hidden", true);

            d3.select(window)
                .on("scroll.detainers", scheduleUpdate, { passive: true })
                .on("resize.detainers", measureLayout);
            measureLayout();
            if (document.fonts) document.fonts.ready.then(measureLayout);
        } catch (error) {
            layout.property("hidden", true);
            loading.property("hidden", false).attr("role", "alert")
                .text("Could not load or validate the local data. Open index.html with Live Server. " + error.message);
            console.error("Detainer visualization:", error);
        }
    }

    // Preserve FIPS codes, check annual totals, and index counts and paragraphs by year.
    function prepareData(sourceRows, timelineRows, geography) {
        const totalFields = ["national_total", "mapped_total", "territory_total",
            "unknown_total", "all_request_total", "notice_only_total"];
        const rows = sourceRows.map(row => ({
            ...row,
            fiscal_year: Number(row.fiscal_year),
            count: Number(row.count)
        }));
        annualByYear = new Map();
        for (const row of rows) {
            const totals = {};
            for (const field of totalFields) {
                totals[field] = Number(row[field]);
                if (!Number.isSafeInteger(totals[field]) || totals[field] < 0) {
                    throw new Error("Invalid annual total for FY " + row.fiscal_year);
                }
            }
            const previous = annualByYear.get(row.fiscal_year);
            if (previous && totalFields.some(field => previous[field] !== totals[field])) {
                throw new Error("Repeated annual totals disagree for FY " + row.fiscal_year);
            }
            // Annual totals repeat on location rows; store once, never sum them.
            annualByYear.set(row.fiscal_year, totals);
        }
        const rowsByYear = d3.group(rows, row => row.fiscal_year);

        for (const year of years) {
            const total = annualByYear.get(year);
            const locations = rowsByYear.get(year);
            if (!total || !locations || locations.some(row => !Number.isSafeInteger(row.count) || row.count < 0)) {
                throw new Error("Invalid count data for FY " + year);
            }
            if (d3.sum(locations, row => row.count) !== total.national_total ||
                total.mapped_total + total.territory_total + total.unknown_total !== total.national_total ||
                total.all_request_total - total.notice_only_total !== total.national_total) {
                throw new Error("Geographic totals do not reconcile for FY " + year);
            }
        }

        const timelineByYear = d3.index(timelineRows, row => Number(row.fiscal_year));
        annotationsByYear = new Map();
        for (const year of years) {
            const row = timelineByYear.get(year);
            if (!row) throw new Error("Missing timeline row for FY " + year);
            const count = Number(row.milestone_count);
            const titles = splitEntries(row.milestone_titles);
            const dates = splitEntries(row.milestone_dates);
            const effectiveDates = splitEntries(row.milestone_effective_dates);
            const labels = splitEntries(row.source_labels);
            const urls = splitEntries(row.source_urls);
            if (!Number.isSafeInteger(count) || count < 0 || titles.length !== count ||
                dates.length !== count || effectiveDates.length !== count || labels.length !== urls.length ||
                (count > 0 && (!row.summary.trim() || !urls.length)) ||
                (count === 0 && (row.summary.trim() || urls.length))) {
                throw new Error("Invalid timeline data for FY " + year);
            }
            if (!count) continue;
            const sources = urls.map((url, index) => ({ sourceUrl: url, sourceLabel: labels[index] }));
            annotationsByYear.set(year, { summary: row.summary, titles, sources });
        }

        const stateRows = rows.filter(row => row.location_type === "state");
        countsByYear = d3.index(stateRows, row => row.fiscal_year, row => row.state_fips);
        features = geography.features.filter(feature => Number(feature.id) < 60)
            .sort((a, b) => d3.ascending(a.properties.name, b.properties.name));
    }

    // Read the ordered lists stored in timeline CSV cells; empty cells represent no entries.
    function splitEntries(value) {
        return value ? value.split(" | ") : [];
    }

    // Draw the state boundaries, missing-row pattern, and enlarged keyboard-accessible DC marker.
    function drawMap() {
        const projection = d3.geoAlbersUsa()
            .fitExtent([[8, 20], [SETTINGS.mapWidth - 8, SETTINGS.mapHeight - 30]], {
                type: "FeatureCollection", features
            });
        const path = d3.geoPath(projection);
        const pattern = map.append("defs").append("pattern")
            .attr("id", "missing-state-row").attr("patternUnits", "userSpaceOnUse")
            .attr("width", 6).attr("height", 6);
        pattern.append("rect").attr("width", 6).attr("height", 6).attr("fill", "#e8e5e1");
        pattern.append("path").attr("d", "M0,6L6,0").attr("stroke", "#aaa29d").attr("stroke-width", 1);

        map.append("g").selectAll("path").data(features, feature => feature.id).join("path")
            .attr("class", "state").attr("d", path).attr("role", "img")
            .attr("aria-hidden", feature => feature.id === "11" ? "true" : null)
            .attr("tabindex", feature => feature.id === "11" ? -1 : 0);

        const dcFeature = features.find(feature => feature.id === "11");
        const dcPosition = projection([-77.04, 38.9]);
        map.append("circle").datum(dcFeature).attr("class", "state dc-marker")
            .attr("cx", dcPosition[0]).attr("cy", dcPosition[1]).attr("r", 5)
            .attr("role", "img").attr("tabindex", 0);

        map.append("text").attr("class", "geography-label")
            .attr("x", dcPosition[0] + 10).attr("y", dcPosition[1] + 4).text("DC");
        map.append("text").attr("class", "geography-label").attr("x", 72).attr("y", 438).text("Alaska");
        map.append("text").attr("class", "geography-label").attr("x", 245).attr("y", 438).text("Hawaii");

        states = map.selectAll(".state");
        if (sharedMap) {
            function choose(feature) {
                const control = root.select("[data-shared-state]");
                control.property("value", selectedState === feature.properties.name ? "" : feature.properties.name)
                    .dispatch("change");
            }
            states.attr("role", "button").on("click.selection", (_, feature) => choose(feature))
                .on("keydown.selection", (event, feature) => {
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        choose(feature);
                    }
                });
        }
        states.append("title");
        states.on("pointerenter focus", showTooltip)
            .on("pointermove", positionTooltip)
            .on("pointerleave blur", hideTooltip)
            .on("keydown", event => {
                if (event.key === "Escape") hideTooltip();
            });
    }

    // Fill the legend with the eight fixed count ranges and their colors.
    function drawLegend() {
        const bands = SETTINGS.rangeLabels.map((label, index) => ({ label, color: SETTINGS.colors[index] }));
        const rows = legend.selectAll("div").data(bands).join("div").attr("class", "legend-band");
        rows.append("span").attr("class", "legend-swatch").style("background-color", band => band.color);
        rows.append("span").text(band => band.label);
    }

    // Draw all years, their optional paragraphs and sources, and the overview's milestone markers.
    function drawTimeline() {
        sections = timeline.selectAll("section").data(years).join("section")
            .attr("id", year => "fy-" + year)
            .attr("class", "year-step").classed("has-events", year => annotationsByYear.has(year))
            .attr("aria-labelledby", year => "year-title-" + year);
        sections.append("h2").attr("id", year => "year-title-" + year).text(year => "FY " + year);

        const articles = sections.append("div").attr("class", "year-events")
            .selectAll("article").data(year => {
                const annotation = annotationsByYear.get(year);
                return annotation ? [annotation] : [];
            }).join("article").attr("class", "event");
        articles.append("p").attr("class", "event-summary").text(annotation => annotation.summary);
        articles.append("div").attr("class", "event-sources").attr("aria-label", "Historical sources")
            .selectAll("a").data(annotation => annotation.sources).join("a")
            .attr("class", "event-source").attr("href", source => source.sourceUrl)
            .attr("target", "_blank").attr("rel", "noopener")
            .text(source => source.sourceLabel + " ↗");

        overview.append("line").attr("x1", 12).attr("x2", 12).attr("y1", 8).attr("y2", 432);
        overview.selectAll(".overview-dot").data(years).join("circle")
            .attr("class", "overview-dot").classed("event-dot", year => annotationsByYear.has(year))
            .attr("cx", 12).attr("cy", overviewY)
            .attr("r", year => annotationsByYear.has(year) ? 3.8 : 1.7);
        currentDot = overview.append("circle").attr("class", "overview-current").attr("cx", 12).attr("r", 6.5);
    }

    // Measure responsive section positions without moving the reader's scroll position.
    function measureLayout() {
        mapHeight = Math.ceil(mapPanel.node().getBoundingClientRect().height);
        root.style("--pinned-map-height", mapHeight + "px");
        sectionPositions = sections.nodes().map(section => section.getBoundingClientRect().top + window.scrollY);
        scheduleUpdate();
    }

    // Update once per animation frame using the last year to cross the reading line.
    function scheduleUpdate() {
        if (pendingFrame !== null) return;
        pendingFrame = window.requestAnimationFrame(() => {
            pendingFrame = null;
            hideTooltip();

            // On mobile, put the reading line below the pinned map rather than behind it.
            const mobile = window.matchMedia("(max-width: 760px)").matches;
            const readingLine = mobile
                ? mapHeight + (window.innerHeight - mapHeight) * SETTINGS.activationFraction
                : window.innerHeight * SETTINGS.activationFraction;
            const index = d3.bisectRight(sectionPositions, window.scrollY + readingLine) - 1;
            const boundedIndex = Math.max(0, Math.min(years.length - 1, index));
            updateYear(years[boundedIndex]);
        });
    }

    // Apply the selected year to the title, totals, map colors, and timeline highlight.
    function updateYear(year, immediate = false) {
        if (activeYear === year && !immediate) return;
        activeYear = year;
        const totals = annualByYear.get(year);
        const counts = countsByYear.get(year);
        titleYear.text(year);
        fiscalPeriod.text("October 1, " + (year - 1) + " – September 30, " + year);
        const feature = features.find(f => f.properties.name === selectedState);
        const count = feature ? counts.get(feature.id)?.count : totals.national_total;
        root.select(".map-location").text(selectedState || "the United States");
        nationalTotal.text(count === undefined ? "No published row" : formatCount(count));
        root.select(".national-summary span").text(count === undefined ? "" :
            (selectedState ? " recorded requests in " + selectedState : " recorded requests nationally"));
        if (sharedMap) {
            states.attr("aria-pressed", f => f.properties.name === selectedState)
                .classed("selected-state", f => f.properties.name === selectedState);
        }
        coverage.text("Map: 50 states + DC. National total also includes " +
            formatCount(totals.territory_total) + " requests in territories and " +
            formatCount(totals.unknown_total) + " with unknown locations.");
        earlyCoverage.text(year === 2003
            ? "FY 2003 includes months before ICE’s formation. Early source coverage may be incomplete."
            : "Recorded requests, not unique people or a population-adjusted rate. Early source coverage may be incomplete.");

        sections.classed("is-active", sectionYear => sectionYear === year)
            .attr("aria-current", sectionYear => sectionYear === year ? "date" : null);
        currentDot.attr("cy", overviewY(year));
        states.interrupt().attr("aria-label", describeState);
        states.select("title").text(describeState);

        // An absent source row gets a hatch, not the color for a confirmed zero.
        const fill = feature => {
            const count = counts.get(feature.id)?.count;
            return count === undefined ? "url(#missing-state-row)" : colors(count);
        };
        if (immediate || reducedMotion.matches) states.attr("fill", fill);
        else states.transition().duration(SETTINGS.transitionMs).attr("fill", fill);

        const titles = annotationsByYear.get(year)?.titles || [];
        liveStatus.text("FY " + year + ": " + nationalTotal.text() + " " + (selectedState || "nationwide") + ". " + titles.join(". "));
    }

    // Describe the state's exact count for screen readers and the SVG title.
    function describeState(feature) {
        const count = countsByYear.get(activeYear).get(feature.id)?.count;
        const value = count === undefined
            ? "no published row; not a confirmed zero"
            : formatCount(count) + " recorded detainer requests";
        return feature.properties.name + ", FY " + activeYear + ": " + value;
    }

    // Show the same state count on pointer hover and keyboard focus.
    function showTooltip(event, feature) {
        const count = countsByYear.get(activeYear).get(feature.id)?.count;
        d3.select(event.currentTarget).classed("is-highlighted", true).attr("aria-describedby", "state-tooltip");
        tooltip.select(".tooltip-state").text(feature.properties.name);
        tooltip.select(".tooltip-year").text("FY " + activeYear);
        tooltip.select(".tooltip-value").text(count === undefined ? "No published row" : formatCount(count));
        tooltip.select(".tooltip-description").text(count === undefined
            ? "Not treated as a confirmed zero" : "recorded detainer requests");
        tooltip.property("hidden", false);
        positionTooltip(event);
    }

    // Keep the tooltip in the viewport; keyboard focus uses the state's center point.
    function positionTooltip(event) {
        if (tooltip.property("hidden")) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        const keyboard = event.type === "focus";
        const x = keyboard ? bounds.left + bounds.width / 2 : event.clientX;
        const y = keyboard ? bounds.top + bounds.height / 2 : event.clientY;
        const size = tooltip.node().getBoundingClientRect();
        tooltip.style("left", Math.max(8, Math.min(innerWidth - size.width - 8, x + 14)) + "px")
            .style("top", Math.max(8, Math.min(innerHeight - size.height - 8, y + 14)) + "px");
    }

    // Clear tooltip feedback on pointer leave, blur, Escape, or page scrolling.
    function hideTooltip() {
        tooltip.property("hidden", true);
        states.filter(".is-highlighted").classed("is-highlighted", false).attr("aria-describedby", null);
    }

    initialize();
})();
