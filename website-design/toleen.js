/* Local D3 chapter: settings, data, drawing, page scrolling, then tooltips. */
(/* Derive the chart value or handle the local interaction at this call site. */ () => {
    const paletteStyles = getComputedStyle(document.documentElement);
    const SETTINGS = {
        firstYear: 2003,
        lastYear: 2025,
        mapWidth: 820,
        mapHeight: 450,
        transitionMs: 180,
        activationFraction: 0.4,
        thresholds: [50, 250, 1000, 2500, 5000, 10000, 20000],
        colors: Array.from({ length: 8 }, /* Read each unchanged map bin from the shared showcase palette. */ (_, index) =>
            paletteStyles.getPropertyValue('--chart-rose-' + (index + 1)).trim()),
        rangeLabels: [
            "0–49", "50–249", "250–999", "1,000–2,499",
            "2,500–4,999", "5,000–9,999", "10,000–19,999", "20,000+"
        ]
    };

    // Map recorded counts to the same eight color bands in every fiscal year.
    /* Compute createColorScale for the current chart data. */ function createColorScale(d3Library) {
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
    const currentYearLabel = root.select(".overview-current-year");
    let sectionPositions = [];
    let mapHeight = 0;
    let activeYear = null;
    let pendingFrame = null;
    let dismissedKeyboardState = null;

    // Load the two CSV tables and map boundaries, then connect native page scrolling.
    /* Load and validate local detainer data, draw the map and timeline, and connect scrolling. */ async function initialize() {
        try {
            const files = await Promise.all([
                d3.csv("data/toleen-data/detainers.csv"),
                d3.csv("data/toleen-data/timeline.csv"),
                d3.json("data/toleen-data/states.geojson")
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
            restoreYearAnchor();
            window.addEventListener("hashchange", restoreYearAnchor);
            window.addEventListener("load", restoreYearAnchor, { once: true });
            new ResizeObserver(measureLayout).observe(document.querySelector(".front-page"));
            if (document.fonts) document.fonts.ready.then(measureLayout);
        } catch (error) {
            layout.property("hidden", true);
            loading.property("hidden", false).attr("role", "alert")
                .text("Could not load or validate the local data. Open global-toleen-design.html with Live Server. " + error.message);
            console.error("Detainer visualization:", error);
        }
    }

    // Preserve FIPS codes, check annual totals, and index counts and paragraphs by year.
    /* Compute prepareData for the current chart data. */ function prepareData(sourceRows, timelineRows, geography) {
        const totalFields = ["national_total", "mapped_total", "territory_total",
            "unknown_total", "all_request_total", "notice_only_total"];
        const rows = sourceRows.map(/* Transform each input into the value used by this chart. */ row => ({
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
            if (previous && totalFields.some(/* Derive the chart value or handle the local interaction at this call site. */ field => previous[field] !== totals[field])) {
                throw new Error("Repeated annual totals disagree for FY " + row.fiscal_year);
            }
            // Annual totals repeat on location rows; store once, never sum them.
            annualByYear.set(row.fiscal_year, totals);
        }
        const rowsByYear = d3.group(rows, /* Derive the chart value or handle the local interaction at this call site. */ row => row.fiscal_year);

        for (const year of years) {
            const total = annualByYear.get(year);
            const locations = rowsByYear.get(year);
            if (!total || !locations || locations.some(/* Derive the chart value or handle the local interaction at this call site. */ row => !Number.isSafeInteger(row.count) || row.count < 0)) {
                throw new Error("Invalid count data for FY " + year);
            }
            if (d3.sum(locations, /* Derive the chart value or handle the local interaction at this call site. */ row => row.count) !== total.national_total ||
                total.mapped_total + total.territory_total + total.unknown_total !== total.national_total ||
                total.all_request_total - total.notice_only_total !== total.national_total) {
                throw new Error("Geographic totals do not reconcile for FY " + year);
            }
        }

        const timelineByYear = d3.index(timelineRows, /* Derive the chart value or handle the local interaction at this call site. */ row => Number(row.fiscal_year));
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
            const sources = urls.map(/* Transform each input into the value used by this chart. */ (url, index) => ({ sourceUrl: url, sourceLabel: labels[index] }));
            annotationsByYear.set(year, { summary: row.summary, titles, sources });
        }

        const stateRows = rows.filter(/* Keep only records matching this chart’s selection or visibility condition. */ row => row.location_type === "state");
        countsByYear = d3.index(stateRows, /* Derive the chart value or handle the local interaction at this call site. */ row => row.fiscal_year, /* Derive the chart value or handle the local interaction at this call site. */ row => row.state_fips);
        features = geography.features.filter(/* Keep only records matching this chart’s selection or visibility condition. */ feature => Number(feature.id) < 60)
            .sort(/* Order records deterministically for the visualization. */ (a, b) => d3.ascending(a.properties.name, b.properties.name));
    }

    // Read the ordered lists stored in timeline CSV cells; empty cells represent no entries.
    /* Compute splitEntries for the current chart data. */ function splitEntries(value) {
        return value ? value.split(" | ") : [];
    }

    // Draw the state boundaries, missing-row pattern, and enlarged keyboard-accessible DC marker.
    /* Compute drawMap for the current chart data. */ function drawMap() {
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

        map.append("g").selectAll("path").data(features, /* Supply stable bound data for the chart marks. */ feature => feature.id).join("path")
            .attr("class", "state").attr("d", path).attr("role", "img")
            .attr("aria-hidden", /* Derive this mark’s attribute from its bound data. */ feature => feature.id === "11" ? "true" : null)
            .attr("tabindex", /* Derive this mark’s attribute from its bound data. */ feature => feature.id === "11" ? -1 : 0);

        const dcFeature = features.find(/* Derive the chart value or handle the local interaction at this call site. */ feature => feature.id === "11");
        const dcPosition = projection([-77.04, 38.9]);
        map.append("circle").datum(dcFeature).attr("class", "state dc-marker")
            .attr("cx", dcPosition[0]).attr("cy", dcPosition[1]).attr("r", 5)
            .attr("role", "img").attr("tabindex", 0);

        map.append("text").attr("class", "geography-label")
            .attr("x", dcPosition[0] + 10).attr("y", dcPosition[1] + 4).text("DC");
        map.append("text").attr("class", "geography-label").attr("x", 72).attr("y", 438).text("Alaska");
        map.append("text").attr("class", "geography-label").attr("x", 245).attr("y", 438).text("Hawaii");

        states = map.selectAll(".state");
        states.append("title");
        states.on("pointerenter focus", showTooltip)
            .on("pointermove", positionTooltip)
            .on("pointerleave blur", hideTooltip)
            .on("keydown", /* Handle this chart interaction without affecting other chapters. */ event => {
                if (event.key === "Escape") {
                    dismissedKeyboardState = event.currentTarget;
                    hideTooltip();
                }
            });
    }

    // Fill the legend with the eight fixed count ranges and their colors.
    /* Compute drawLegend for the current chart data. */ function drawLegend() {
        const bands = SETTINGS.rangeLabels.map(/* Transform each input into the value used by this chart. */ (label, index) => ({ label, color: SETTINGS.colors[index] }));
        const rows = legend.selectAll("div").data(bands).join("div").attr("class", "legend-band");
        rows.append("span").attr("class", "legend-swatch").style("background-color", /* Derive this visual style from the bound data. */ band => band.color);
        rows.append("span").text(/* Provide the displayed data label or readout. */ band => band.label);
    }

    // Draw all years, their optional paragraphs and sources, and the overview's milestone markers.
    /* Compute drawTimeline for the current chart data. */ function drawTimeline() {
        sections = timeline.selectAll("section").data(years).join("section")
            .attr("id", /* Derive this mark’s attribute from its bound data. */ year => "fy-" + year)
            .attr("class", "year-step").classed("has-events", /* Derive the chart value or handle the local interaction at this call site. */ year => annotationsByYear.has(year))
            .attr("aria-labelledby", /* Derive this mark’s attribute from its bound data. */ year => "year-title-" + year);
        sections.append("h2").attr("id", /* Derive this mark’s attribute from its bound data. */ year => "year-title-" + year).text(/* Provide the displayed data label or readout. */ year => "FY " + year);

        const articles = sections.append("div").attr("class", "year-events")
            .selectAll("article").data(/* Supply stable bound data for the chart marks. */ year => {
                const annotation = annotationsByYear.get(year);
                return annotation ? [{ ...annotation, year }] : [];
            }).join("article").attr("class", "event");
        // Historical summaries are part of the dataset, not editorial placeholder copy.
        articles.append("p").attr("class", "event-summary").text(/* Provide the displayed data label or readout. */ annotation => annotation.summary);
        articles.append("div").attr("class", "event-sources").attr("aria-label", "Historical sources")
            .selectAll("a").data(/* Supply stable bound data for the chart marks. */ annotation => annotation.sources).join("a")
            .attr("class", "event-source").attr("href", /* Derive this mark’s attribute from its bound data. */ source => source.sourceUrl)
            .attr("target", "_blank").attr("rel", "noopener")
            .text(/* Provide the displayed data label or readout. */ source => source.sourceLabel + " ↗");

        overview.append("line").attr("x1", 12).attr("x2", 12).attr("y1", 8).attr("y2", 432);
        overview.selectAll(".overview-dot").data(years).join("circle")
            .attr("class", "overview-dot").classed("event-dot", /* Derive the chart value or handle the local interaction at this call site. */ year => annotationsByYear.has(year))
            .attr("cx", 12).attr("cy", overviewY)
            .attr("r", /* Derive this mark’s attribute from its bound data. */ year => annotationsByYear.has(year) ? 4.5 : 2.6);
        currentDot = overview.append("circle").attr("class", "overview-current").attr("cx", 12).attr("r", 8);
    }

    /* Align the readable current-year label with the marker in the responsive overview rail. */
    function positionOverviewLabel() {
        if (activeYear === null) return;
        const svgBounds = overview.node().getBoundingClientRect();
        const railBounds = overview.node().parentElement.getBoundingClientRect();
        const markerY = svgBounds.top - railBounds.top + overviewY(activeYear) / 440 * svgBounds.height;
        currentYearLabel.style("top", markerY + "px").text(activeYear);
    }

    // Measure responsive section positions without moving the reader's scroll position.
    /* Compute measureLayout for the current chart data. */ function measureLayout() {
        mapHeight = Math.ceil(mapPanel.node().getBoundingClientRect().height);
        root.style("--pinned-map-height", mapHeight + "px");
        sectionPositions = sections.nodes().map(/* Transform each input into the value used by this chart. */ section => section.getBoundingClientRect().top + window.scrollY);
        positionOverviewLabel();
        scheduleUpdate();
    }

    /* Preserve direct year links, including links created by the former event-screen view. */
    function restoreYearAnchor() {
        const match = window.location.hash.match(/^#(?:map-)?fy-(20\d{2})$/);
        if (!match || !years.includes(Number(match[1]))) return;
        const index = Number(match[1]) - SETTINGS.firstYear;
        const mobile = window.matchMedia("(max-width: 760px)").matches;
        const line = mobile ? mapHeight + (window.innerHeight - mapHeight) * SETTINGS.activationFraction : window.innerHeight * SETTINGS.activationFraction;
        window.scrollTo({ top: sectionPositions[index] - line + 2, behavior: "instant" });
        updateYear(years[index], true);
        scheduleUpdate();
    }

    // Update once per animation frame using the last year to cross the reading line.
    /* Compute scheduleUpdate for the current chart data. */ function scheduleUpdate() {
        if (pendingFrame !== null) return;
        pendingFrame = window.requestAnimationFrame(/* Derive the chart value or handle the local interaction at this call site. */ () => {
            pendingFrame = null;
            hideTooltip();

            // Returning to the newspaper must retain the last explored year while this chart is offscreen.
            if (root.attr('data-reading-paused') === 'true') return;
            const chapterBounds = root.node().getBoundingClientRect();
            if (chapterBounds.bottom <= 0 || chapterBounds.top >= window.innerHeight) return;

            // On mobile, put the reading line below the pinned map rather than behind it.
            const mobile = window.matchMedia("(max-width: 760px)").matches;
            const readingLine = mobile
                ? mapHeight + (window.innerHeight - mapHeight) * SETTINGS.activationFraction
                : window.innerHeight * SETTINGS.activationFraction;
            const index = d3.bisectRight(sectionPositions, window.scrollY + readingLine) - 1;
            const boundedIndex = Math.max(0, Math.min(years.length - 1, index));
            updateYear(years[boundedIndex]);
            // Keep keyboard readouts visible after native focus scrolls a state into view.
            const focused = document.activeElement;
            if (focused && focused !== dismissedKeyboardState && mapPanel.node().contains(focused) && focused.classList.contains("state")) {
                showTooltip({ type: "focus", currentTarget: focused }, d3.select(focused).datum());
            }
        });
    }

    // Apply the selected year to the title, totals, map colors, and timeline highlight.
    /* Compute updateYear for the current chart data. */ function updateYear(year, immediate = false) {
        if (activeYear === year) return;
        activeYear = year;
        const totals = annualByYear.get(year);
        const counts = countsByYear.get(year);
        titleYear.text(year);
        fiscalPeriod.text("October 1, " + (year - 1) + " – September 30, " + year);
        nationalTotal.text(formatCount(totals.national_total));
        coverage.text("Map: 50 states + DC. National total also includes " +
            formatCount(totals.territory_total) + " requests in territories and " +
            formatCount(totals.unknown_total) + " with unknown locations.");
        earlyCoverage.text(year === 2003
            ? "FY 2003 includes months before ICE’s formation. Early source coverage may be incomplete."
            : "Recorded requests, not unique people or a population-adjusted rate. Early source coverage may be incomplete.");

        sections.classed("is-active", /* Derive the chart value or handle the local interaction at this call site. */ sectionYear => sectionYear === year)
            .attr("aria-current", /* Derive this mark’s attribute from its bound data. */ sectionYear => sectionYear === year ? "date" : null);
        currentDot.attr("cy", overviewY(year));
        overview.node().parentElement.setAttribute("aria-label", "Fiscal year overview: FY " + year + " selected");
        positionOverviewLabel();
        states.interrupt().attr("aria-label", describeState);
        states.select("title").text(describeState);

        // An absent source row gets a hatch, not the color for a confirmed zero.
        const fill = /* Compute fill for the current chart data. */ feature => {
            const count = counts.get(feature.id)?.count;
            return count === undefined ? "url(#missing-state-row)" : colors(count);
        };
        if (immediate || reducedMotion.matches) states.attr("fill", fill);
        else states.transition().duration(SETTINGS.transitionMs).attr("fill", fill);

        const titles = annotationsByYear.get(year)?.titles || [];
        liveStatus.text("FY " + year + ": " + formatCount(totals.national_total) +
            " recorded detainer requests. " + titles.join(". "));
    }

    // Describe the state's exact count for screen readers and the SVG title.
    /* Compute describeState for the current chart data. */ function describeState(feature) {
        const count = countsByYear.get(activeYear).get(feature.id)?.count;
        const value = count === undefined
            ? "no published row; not a confirmed zero"
            : formatCount(count) + " recorded detainer requests";
        return feature.properties.name + ", FY " + activeYear + ": " + value;
    }

    // Show the same state count on pointer hover and keyboard focus.
    /* Compute showTooltip for the current chart data. */ function showTooltip(event, feature) {
        dismissedKeyboardState = null;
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
    /* Compute positionTooltip for the current chart data. */ function positionTooltip(event) {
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
    /* Compute hideTooltip for the current chart data. */ function hideTooltip() {
        tooltip.property("hidden", true);
        states.filter(".is-highlighted").classed("is-highlighted", false).attr("aria-describedby", null);
    }

    initialize();
})();
