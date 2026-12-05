/* monthly ICE arrests as a year by month calendar for one state. */
(/* Initialize or update the copied calendar using its original data and interaction rules. */ () => {
    const sharedPalette = getComputedStyle(document.documentElement);
    /* Resolve an editorial palette token without duplicating chart colors in JavaScript. */
    /* Read one color from the shared newspaper palette. */ function calendarColor(name) { return sharedPalette.getPropertyValue('--chart-' + name).trim(); }
    const SETTINGS = {
        dataUrl: "data/megan-data/arrests_by_state_month.csv",
        nationalKey: "National",          // matches NATIONAL in build_arrests_by_month.py
        nationalLabel: "All states",
        cellSize: 46,
        cellGap: 4,
        margin: { top: 26, right: 8, bottom: 8, left: 52 },
        transitionMs: 350,
        countColors: [1, 2, 3, 4, 5, 6, 8].map(/* Transform each record into the original chart value or mark. */ index => calendarColor("rose-" + index)),
        // Change colors use one rose-to-maroon scale; preserve the original +/-50% clamp.
        changeClamp: 0.5,
        changeColors: ["change-down", "change-down-soft", "change-zero", "change-up-soft", "change-up"].map(calendarColor)
    };
    const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    const root = d3.select("#arrest-calendar");
    const svg = root.select(".calendar-svg");
    const loading = root.select(".load-status");
    const stateLabel = root.select(".calendar-state");
    const subtitle = root.select(".calendar-subtitle");
    const metricSelect = root.select(".calendar-metric");
    const legend = root.select(".calendar-legend");
    const detail = root.select(".detail");
    const notes = root.select(".calendar-notes");
    const tooltip = root.select(".calendar-tooltip");
    root.attr("data-chart-status", "loading");
    /* Let preview capture and direct-link positioning wait for the settled calendar frame. */
    /* Report settled calendar rendering or failure to the preview controller. */ function notifyCalendar(status) {
        root.attr("data-chart-status", status);
        window.dispatchEvent(new CustomEvent('newspaper:chart-update', { detail: { key: 'megan', status } }));
    }

    const formatCount = d3.format(",d");
    const formatChange = d3.format("+.0%");
    const parseMonth = d3.timeParse("%Y-%m");
    const monthName = d3.timeFormat("%B %Y");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let dataPromise = null;
    let countsByState;      // Map: upper-case state name -> { name, byMonth: Map(month -> row) }
    let months = [];        // every YYYY-MM in the data, in order
    let cells;
    let activeKey = SETTINGS.nationalKey.toUpperCase();
    let activeMonth = null;
    let metric = "count";
    let values = new Map(); // month -> { arrests, change, complete } for the active state

    // Load csv once, check, draw empty grid
    /* Load and validate the calendar CSV once, build its grid, and report failures. */ function load() {
        dataPromise ??= d3.csv(SETTINGS.dataUrl).then(/* Continue chart initialization or notify the preview after rendering settles. */ rows => {
            prepareData(rows);
            drawGrid();
            loading.property("hidden", true);
            svg.attr("hidden", null); 
            metricSelect.on("change.calendar", /* Handle the original pointer, keyboard, filter, or transition interaction. */ event => {
                metric = event.currentTarget.value;
                render();
            });
        }).catch(/* Handle loading failure or an interrupted transition without leaving stale work. */ error => {
            dataPromise = null;
            loading.attr("role", "alert").text("Could not load the arrest calendar data. " +
                "Open global-toleen-design.html with Live Server and check data/megan-data/arrests_by_state_month.csv. " +
                error.message);
            notifyCalendar("error");
            console.error("Arrest calendar:", error);
            throw error;
        });
        return dataPromise;
    }

    // Index counts by state and month, every state must cover same months
    /* Index calendar counts and completeness by state and month without changing their definitions. */ function prepareData(rows) {
        countsByState = new Map();
        for (const row of rows) {
            const arrests = Number(row.arrests);
            if (!Number.isSafeInteger(arrests) || arrests < 0 || !parseMonth(row.month)) {
                throw new Error("Invalid row: " + JSON.stringify(row));
            }
            const key = row.state.trim().toUpperCase();
            if (!countsByState.has(key)) {
                countsByState.set(key, { name: row.state.trim(), byMonth: new Map() });
            }
            countsByState.get(key).byMonth.set(row.month, {
                arrests, complete: row.month_complete !== "false"
            });
        }
        const national = countsByState.get(SETTINGS.nationalKey.toUpperCase());
        if (!national) throw new Error("No " + SETTINGS.nationalKey + " rows in the CSV");
        national.name = SETTINGS.nationalLabel;
        months = Array.from(national.byMonth.keys()).sort();
    }

    //draw month and year labels and one cell per month
    // months outside the data are outlines
    /* Draw every year/month slot and retain pointer and keyboard month interactions. */ function drawGrid() {
        const { cellSize, cellGap, margin } = SETTINGS;
        const step = cellSize + cellGap;
        const firstYear = +months[0].slice(0, 4);
        const years = d3.range(firstYear, +months[months.length - 1].slice(0, 4) + 1);
        const width = margin.left + 12 * step - cellGap + margin.right;
        const height = margin.top + years.length * step - cellGap + margin.bottom;
        svg.attr("viewBox", `0 0 ${width} ${height}`);

        const hatch = svg.append("defs").append("pattern")
            .attr("id", "arrest-calendar-partial").attr("patternUnits", "userSpaceOnUse")
            .attr("width", 6).attr("height", 6).attr("patternTransform", "rotate(45)");
        hatch.append("line").attr("class", "hatch-line").attr("x1", 0).attr("x2", 0).attr("y2", 6);

        svg.append("g").selectAll("text").data(MONTH_LABELS).join("text")
            .attr("class", "axis-label").attr("text-anchor", "middle")
            .attr("x", /* Derive this SVG attribute from the original bound data. */ (d, i) => margin.left + i * step + cellSize / 2).attr("y", margin.top - 9)
            .text(/* Format the original bound value for its displayed label. */ d => d);
        svg.append("g").selectAll("text").data(years).join("text")
            .attr("class", "axis-label").attr("text-anchor", "end").attr("dy", "0.35em")
            .attr("x", margin.left - 10).attr("y", /* Derive this SVG attribute from the original bound data. */ (d, i) => margin.top + i * step + cellSize / 2)
            .text(/* Format the original bound value for its displayed label. */ d => d);

        const slots = years.flatMap(/* Build the original year/month cell slots. */ (year, row) => MONTH_LABELS.map(/* Transform each record into the original chart value or mark. */ (label, column) =>
            ({ month: year + "-" + String(column + 1).padStart(2, "0"), row, column })));
        const position = /* Place a calendar cell in its original month/year slot. */ d => `translate(${margin.left + d.column * step},${margin.top + d.row * step})`;
        const inData = new Set(months);

        svg.append("g").selectAll("rect").data(slots.filter(/* Keep the records included by the chart’s existing selection rule. */ d => !inData.has(d.month))).join("rect")
            .attr("class", "empty-cell").attr("transform", position)
            .attr("width", cellSize).attr("height", cellSize).attr("rx", 3);

        cells = svg.append("g").selectAll("g").data(slots.filter(/* Keep the records included by the chart’s existing selection rule. */ d => inData.has(d.month)), /* Retain the original stable key for bound chart marks. */ d => d.month)
            .join("g").attr("class", "month-cell").attr("transform", position)
            .attr("tabindex", 0).attr("role", "button");
        cells.append("rect").attr("class", "cell-fill")
            .attr("width", cellSize).attr("height", cellSize).attr("rx", 3);
        cells.append("rect").attr("class", "partial-hatch")
            .attr("width", cellSize).attr("height", cellSize).attr("rx", 3)
            .attr("fill", "url(#arrest-calendar-partial)");
        cells.append("title");

        cells.on("pointerenter focus", showTooltip)
            .on("pointermove", positionTooltip)
            .on("pointerleave blur", hideTooltip)
            .on("click", /* Handle the original pointer, keyboard, filter, or transition interaction. */ (event, d) => selectMonth(d.month, true))
            .on("keydown", /* Handle the original pointer, keyboard, filter, or transition interaction. */ (event, d) => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    selectMonth(d.month, true);
                } else if (event.key === "Escape") {
                    hideTooltip();
                }
            });
    }

    // Monthly counts and change from the month before for the active state.
    /* Calculate monthly counts and valid previous-month comparisons for the selected state. */ function computeValues() {
        const byMonth = countsByState.get(activeKey).byMonth;
        values = new Map(months.map(/* Transform each record into the original chart value or mark. */ (month, i) => {
            const current = byMonth.get(month) ?? { arrests: 0, complete: true };
            const previous = i > 0 ? byMonth.get(months[i - 1]) : null;
            const change = previous && previous.arrests > 0 && current.complete
                ? (current.arrests - previous.arrests) / previous.arrests : null;
            return [month, { ...current, change }];
        }));
    }

    /* Preserve the original metric domain, clamp, and state-dependent count bins. */ function colorScale() {
        if (metric === "change") {
            const c = SETTINGS.changeClamp;
            return d3.scaleLinear().domain([-c, -c / 2, 0, c / 2, c])
                .range(SETTINGS.changeColors).clamp(true);
        }
        const max = d3.max(values.values(), /* Initialize or update the copied calendar using its original data and interaction rules. */ v => v.complete ? v.arrests : 0) || 1;
        return d3.scaleQuantize().domain([0, max]).range(SETTINGS.countColors).nice();
    }

    // Apply the active state and metric to the cells, legend, title, and notes
    /* Update calendar marks, readouts, hatching, and legend for the selected state and metric. */ function render() {
        computeValues();
        const scale = colorScale();
        const name = countsByState.get(activeKey).name;
        const fill = /* Map the current calendar metric to its shared palette or no-comparison color. */ d => {
            const v = values.get(d.month);
            if (metric === "change") return v.change === null ? "var(--no-data)" : scale(v.change);
            return scale(v.arrests);
        };

        stateLabel.text(name);
        subtitle.text(metric === "change"
            ? "Color shows the change in arrests from the previous month: lighter rose means decreases, darker maroon means increases. The middle legend swatch marks no change."
            : "Color shows the number of arrests that month. The scale fits the selected state.");
        svg.attr("aria-label", "Monthly ICE arrests in " + name + ", " +
            months[0] + " to " + months[months.length - 1]);

        root.attr("data-chart-status", "updating");
        const fills = cells.select(".cell-fill");
        if (reducedMotion.matches) {
            fills.attr("fill", fill);
            notifyCalendar("ready");
        } else fills.transition().duration(SETTINGS.transitionMs).attr("fill", fill).end()
            .then(/* Continue chart initialization or notify the preview after rendering settles. */ () => notifyCalendar("ready")).catch(/* Handle loading failure or an interrupted transition without leaving stale work. */ () => {});
        cells.select(".partial-hatch").attr("display", /* Derive this SVG attribute from the original bound data. */ d => values.get(d.month).complete ? "none" : null);
        cells.attr("aria-label", describeMonth).select("title").text(describeMonth);
        cells.classed("is-selected", /* Mark the currently selected data item. */ d => d.month === activeMonth);
        cells.classed("no-comparison", /* Distinguish an unavailable comparison from a measured decrease. */ d => metric === "change" && values.get(d.month).change === null);

        drawLegend(scale);
        const last = months[months.length - 1];
        notes.text((values.get(last).complete ? "" : "Stripe-shaded month is incomplete: data only extends to August 6, 2026.. ") +
            "Arrests with no recorded state are counted in 'All states' only.");
        detail.text(activeMonth ? describeMonth({ month: activeMonth }) : "");
    }

    // swatches with the count bins or the fixed change steps
    /* Render swatches and exact bin or percentage labels for the current calendar scale. */ function drawLegend(scale) {
        let items;
        if (metric === "change") {
            const c = SETTINGS.changeClamp;
            items = [-c, -c / 2, 0, c / 2, c].map(/* Transform each record into the original chart value or mark. */ (v, i) => ({
                color: scale(v),
                label: i === 0 ? formatChange(-c) + " or less" : i === 4 ? formatChange(c) + " or more"
                    : v === 0 ? "No change" : formatChange(v)
            }));
            items.push({ color: "var(--no-data)", label: "No comparison", noComparison: true });
        } else {
            items = scale.range().map(/* Transform each record into the original chart value or mark. */ color => {
                const [low, high] = scale.invertExtent(color);
                return { color, label: formatCount(Math.round(low)) + "–" + formatCount(Math.round(high)) };
            });
        }
        const rows = legend.selectAll(".legend-item").data(items).join(/* Create, update, or remove the original data-bound chart marks. */ enter => {
            const item = enter.append("span").attr("class", "legend-item");
            item.append("span").attr("class", "legend-swatch");
            item.append("span").attr("class", "legend-label");
            return item;
        });
        rows.select(".legend-swatch").style("background", /* Derive this visual style from the original bound data. */ d => d.color);
        rows.classed("legend-no-comparison", /* Match the legend outline to cells without a comparison. */ d => !!d.noComparison);
        rows.select(".legend-label").text(/* Format the original bound value for its displayed label. */ d => d.label);
    }

    //one sentence per month for title, aria-label, and detail line
    /* Describe a month consistently for the tooltip, accessible label, and selection readout. */ function describeMonth(d) {
        const v = values.get(d.month);
        const name = countsByState.get(activeKey).name;
        let text = monthName(parseMonth(d.month)) + ", " + name + ": " + formatCount(v.arrests) + " arrests";
        if (v.change !== null) text += " (" + formatChange(v.change) + " from the previous month)";
        else if (!v.complete) text += " (partial month)";
        return text;
    }

    // Highlight a month; when the reader clicks it, tell the shared page
    /* Keep the selected month and dispatch the original reader-selection payload. */ function selectMonth(month, fromReader = false) {
        activeMonth = month;
        cells.classed("is-selected", /* Mark the currently selected data item. */ d => d.month === month);
        detail.text(month ? describeMonth({ month }) : "");
        notifyCalendar("ready");
        if (!fromReader || !month) return;
        const v = values.get(month);
        root.node().dispatchEvent(new CustomEvent("arrestcalendar:monthselect", {
            bubbles: true,
            detail: {
                state: activeKey === SETTINGS.nationalKey.toUpperCase() ? null : countsByState.get(activeKey).name,
                month, arrests: v.arrests, change: v.change
            }
        }));
    }

    // show the same month details on pointer hover and keyboard focus
    /* Show the same month details for pointer hover and keyboard focus. */ function showTooltip(event, d) {
        const v = values.get(d.month);
        tooltip.select(".tooltip-month").text(monthName(parseMonth(d.month)) + " · " +
            countsByState.get(activeKey).name);
        tooltip.select(".tooltip-value").text(formatCount(v.arrests) + " arrests");
        tooltip.select(".tooltip-change").text(v.change !== null
            ? formatChange(v.change) + " from the previous month"
            : !v.complete ? "Partial month" : d.month === months[0] ? "First month in the data"
                : "No % change: previous month had 0");
        tooltip.property("hidden", false);
        positionTooltip(event);
    }

    // keep tooltip in the viewport, keyboard focus uses the cell's corner
    /* Keep the month tooltip inside the viewport for pointer and keyboard interactions. */ function positionTooltip(event) {
        if (tooltip.property("hidden")) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        const keyboard = event.type === "focus";
        const x = keyboard ? bounds.right : event.clientX;
        const y = keyboard ? bounds.top : event.clientY;
        const size = tooltip.node().getBoundingClientRect();
        tooltip.style("left", Math.max(8, Math.min(innerWidth - size.width - 8, x + 14)) + "px")
            .style("top", Math.max(8, Math.min(innerHeight - size.height - 8, y + 14)) + "px");
    }

    /* Dismiss the month tooltip without clearing the selected month. */ function hideTooltip() {
        tooltip.property("hidden", true);
    }

    // Call on every state or month change
    // -pass a full state name
    // -optional: pass YYYY-MM to highlight
    // -use null for the national view.
    /* Preserve the public state/month update hook and rerender only the calendar. */ async function updateArrestCalendar(state, month) {
        await load();
        const key = state ? state.trim().toUpperCase() : SETTINGS.nationalKey.toUpperCase();
        if (!countsByState.has(key)) {
            detail.text("No arrest records in the loaded data for " + state + ".");
            console.warn("Arrest calendar: no rows for state", state);
            return;
        }
        activeKey = key;
        if (month !== undefined) activeMonth = months.includes(month) ? month : null;
        hideTooltip();
        render();
    }

    // state names for dropdown
    /* Return the original sorted state choices while excluding the national sentinel. */ async function getArrestCalendarStates() {
        await load();
        return Array.from(countsByState.keys())
            .filter(/* Keep the records included by the chart’s existing selection rule. */ key => key !== SETTINGS.nationalKey.toUpperCase())
            .map(/* Transform each record into the original chart value or mark. */ key => countsByState.get(key).name)
            .sort(d3.ascending);
    }

    window.updateArrestCalendar = updateArrestCalendar;
    window.getArrestCalendarStates = getArrestCalendarStates;
    /* Populate this chapter's independent state selector without linking it to other charts. */
    /* Populate this chapter’s independent state dropdown after the CSV is available. */ async function initializeCalendarControls() {
        const selector = document.querySelector('#preview-calendar-state');
        try {
            for (const state of await getArrestCalendarStates()) selector.add(new Option(state, state));
            selector.disabled = false;
        } catch (error) { /* The renderer already presents the linked loading failure. */ }
        selector.addEventListener('change', handleCalendarState);
    }
    /* Keep the original public update hook and selected-month state when changing location. */
    /* Apply a calendar location change without affecting the other charts. */ function handleCalendarState(event) { updateArrestCalendar(event.currentTarget.value || null).catch(/* Handle loading failure or an interrupted transition without leaving stale work. */ () => {}); }
    updateArrestCalendar(null).catch(/* Handle loading failure or an interrupted transition without leaving stale work. */ () => {});
    initializeCalendarControls();
})();
