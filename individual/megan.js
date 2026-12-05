/* monthly ICE arrests as a year by month calendar for one state. */
(() => {
    const SETTINGS = {
        dataUrl: new URL("../data/megan-data/arrests_by_state_month.csv", document.currentScript.src).href,
        nationalKey: "National",          // matches NATIONAL in build_arrests_by_month.py
        nationalLabel: "All states",
        cellSize: 46,
        cellGap: 4,
        margin: { top: 26, right: 8, bottom: 8, left: 52 },
        transitionMs: 350,
        countColors: ["#f6d8df", "#ebb3c2", "#dc8ca5", "#c85f83", "#ab3c67", "#89244f", "#430b24"],
        // Change colors: plum = fewer arrests, berry = more. Clamped at +/-changeClamp.
        changeClamp: 0.5,
        changeColors: ["#57425e", "#bfaac6", "#faf9f6", "#d987a2", "#89244f"]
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
    function load() {
        dataPromise ??= d3.csv(SETTINGS.dataUrl).then(rows => {
            prepareData(rows);
            drawGrid();
            loading.property("hidden", true);
            svg.attr("hidden", null); 
            metricSelect.on("change.calendar", event => {
                metric = event.currentTarget.value;
                render();
            });
        }).catch(error => {
            dataPromise = null;
            loading.attr("role", "alert").text("Could not load the arrest calendar data. " +
                "Run data/megan-data/build_arrests_by_month.py, then open index.html with Live Server. " +
                error.message);
            console.error("Arrest calendar:", error);
            throw error;
        });
        return dataPromise;
    }

    // Index counts by state and month, every state must cover same months
    function prepareData(rows) {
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
    function drawGrid() {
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
            .attr("x", (d, i) => margin.left + i * step + cellSize / 2).attr("y", margin.top - 9)
            .text(d => d);
        svg.append("g").selectAll("text").data(years).join("text")
            .attr("class", "axis-label").attr("text-anchor", "end").attr("dy", "0.35em")
            .attr("x", margin.left - 10).attr("y", (d, i) => margin.top + i * step + cellSize / 2)
            .text(d => d);

        const slots = years.flatMap((year, row) => MONTH_LABELS.map((label, column) =>
            ({ month: year + "-" + String(column + 1).padStart(2, "0"), row, column })));
        const position = d => `translate(${margin.left + d.column * step},${margin.top + d.row * step})`;
        const inData = new Set(months);

        svg.append("g").selectAll("rect").data(slots.filter(d => !inData.has(d.month))).join("rect")
            .attr("class", "empty-cell").attr("transform", position)
            .attr("width", cellSize).attr("height", cellSize).attr("rx", 3);

        cells = svg.append("g").selectAll("g").data(slots.filter(d => inData.has(d.month)), d => d.month)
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
            .on("click", (event, d) => selectMonth(d.month, true))
            .on("keydown", (event, d) => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    selectMonth(d.month, true);
                } else if (event.key === "Escape") {
                    hideTooltip();
                }
            });
    }

    // Monthly counts and change from the month before for the active state.
    function computeValues() {
        const byMonth = countsByState.get(activeKey).byMonth;
        values = new Map(months.map((month, i) => {
            const current = byMonth.get(month) ?? { arrests: 0, complete: true };
            const previous = i > 0 ? byMonth.get(months[i - 1]) : null;
            const change = previous && previous.arrests > 0 && current.complete
                ? (current.arrests - previous.arrests) / previous.arrests : null;
            return [month, { ...current, change }];
        }));
    }

    function colorScale() {
        if (metric === "change") {
            const c = SETTINGS.changeClamp;
            return d3.scaleLinear().domain([-c, -c / 2, 0, c / 2, c])
                .range(SETTINGS.changeColors).clamp(true);
        }
        const max = d3.max(values.values(), v => v.complete ? v.arrests : 0) || 1;
        return d3.scaleQuantize().domain([0, max]).range(SETTINGS.countColors).nice();
    }

    // Apply the active state and metric to the cells, legend, title, and notes
    function render() {
        computeValues();
        const scale = colorScale();
        const name = countsByState.get(activeKey).name;
        const fill = d => {
            const v = values.get(d.month);
            if (metric === "change") return v.change === null ? "var(--no-data)" : scale(v.change);
            return scale(v.arrests);
        };

        stateLabel.text(name);
        subtitle.text(metric === "change"
            ? "Color shows the change in arrests from the previous month."
            : "Color shows the number of arrests that month. The scale fits the selected state.");
        svg.attr("aria-label", "Monthly ICE arrests in " + name + ", " +
            months[0] + " to " + months[months.length - 1]);

        const fills = cells.select(".cell-fill");
        if (reducedMotion.matches) fills.attr("fill", fill);
        else fills.transition().duration(SETTINGS.transitionMs).attr("fill", fill);
        cells.select(".partial-hatch").attr("display", d => values.get(d.month).complete ? "none" : null);
        cells.attr("aria-label", describeMonth).select("title").text(describeMonth);
        cells.classed("is-selected", d => d.month === activeMonth);

        drawLegend(scale);
        const last = months[months.length - 1];
        notes.text((values.get(last).complete ? "" : "Stripe-shaded month is incomplete: data only extends to August 6, 2026.. ") +
            "Arrests with no recorded state are counted in 'All states' only.");
        detail.text(activeMonth ? describeMonth({ month: activeMonth }) : "");
    }

    // swatches with the count bins or the fixed change steps
    function drawLegend(scale) {
        let items;
        if (metric === "change") {
            const c = SETTINGS.changeClamp;
            items = [-c, -c / 2, 0, c / 2, c].map((v, i) => ({
                color: scale(v),
                label: i === 0 ? formatChange(-c) + " or less" : i === 4 ? formatChange(c) + " or more"
                    : v === 0 ? "No change" : formatChange(v)
            }));
            items.push({ color: "var(--no-data)", label: "No comparison" });
        } else {
            items = scale.range().map(color => {
                const [low, high] = scale.invertExtent(color);
                return { color, label: formatCount(Math.round(low)) + "–" + formatCount(Math.round(high)) };
            });
        }
        const rows = legend.selectAll(".legend-item").data(items).join(enter => {
            const item = enter.append("span").attr("class", "legend-item");
            item.append("span").attr("class", "legend-swatch");
            item.append("span").attr("class", "legend-label");
            return item;
        });
        rows.select(".legend-swatch").style("background", d => d.color);
        rows.select(".legend-label").text(d => d.label);
    }

    //one sentence per month for title, aria-label, and detail line
    function describeMonth(d) {
        const v = values.get(d.month);
        const name = countsByState.get(activeKey).name;
        let text = monthName(parseMonth(d.month)) + ", " + name + ": " + formatCount(v.arrests) + " arrests";
        if (v.change !== null) text += " (" + formatChange(v.change) + " from the previous month)";
        else if (!v.complete) text += " (partial month)";
        return text;
    }

    // Highlight a month; when the reader clicks it, tell the shared page
    function selectMonth(month, fromReader = false) {
        activeMonth = month;
        cells.classed("is-selected", d => d.month === month);
        detail.text(month ? describeMonth({ month }) : "");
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
    function showTooltip(event, d) {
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
    function positionTooltip(event) {
        if (tooltip.property("hidden")) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        const keyboard = event.type === "focus";
        const x = keyboard ? bounds.right : event.clientX;
        const y = keyboard ? bounds.top : event.clientY;
        const size = tooltip.node().getBoundingClientRect();
        tooltip.style("left", Math.max(8, Math.min(innerWidth - size.width - 8, x + 14)) + "px")
            .style("top", Math.max(8, Math.min(innerHeight - size.height - 8, y + 14)) + "px");
    }

    function hideTooltip() {
        tooltip.property("hidden", true);
    }

    // Call on every state or month change
    // -pass a full state name
    // -optional: pass YYYY-MM to highlight
    // -use null for the national view.
    async function updateArrestCalendar(state, month) {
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
    async function getArrestCalendarStates() {
        await load();
        return Array.from(countsByState.keys())
            .filter(key => key !== SETTINGS.nationalKey.toUpperCase())
            .map(key => countsByState.get(key).name)
            .sort(d3.ascending);
    }

    window.updateArrestCalendar = updateArrestCalendar;
    window.getArrestCalendarStates = getArrestCalendarStates;
    updateArrestCalendar(null).catch(() => {});
})();
