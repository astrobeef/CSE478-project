// Isolate the copied detention-outcome chart from other chapters.
(/* Derive the chart value or handle the local interaction at this call site. */ () => {
/* outcomes over time: stacked area chart (monthly) for one state. 

*/

const DATA_URL = "data/faith-data/stays_by_year_state_outcome.csv";

//stack order, bottom to top. "other" (181 stays in the whole file) is folded into Released and the legend says "released / other" 
const OUTCOMES = ["Deported", "Released", "Transferred"];
const OUTCOME_LABEL = { Deported: "Deported", Released: "Released / other", Transferred: "Transferred" };
const OUTCOME_CLASS = { Deported: "s1", Released: "s2", Transferred: "s3"};

const STATE_NAMES = {
      AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia",
  FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana",
  ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
  MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada",
  NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon",
  PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota",
  TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia",
  WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  PR: "Puerto Rico", GU: "Guam", MP: "Northern Mariana Islands", VI: "U.S. Virgin Islands",
  CU: "Cuba (CU)"
};
const NAME_TO_CODE = {};
Object.keys(STATE_NAMES).forEach(/* Apply this rendering or indexing step to each entry. */ code => {NAME_TO_CODE[STATE_NAMES[code].toLowerCase()] = code; });

/* Convert a state code into a readable location label. */ function stateName(code) {
    if (code === "ALL") return "All states";
    if (code === "Unknown") return "Unknown state";
    return STATE_NAMES[code] || code;
}

//accepts "AZ" "az" "Arizona", null, "all", or a map feature. Returns a code or "ALL"
/* Normalize a supported state input into a dataset code. */ function normalizeState(input) {
    if (input && typeof input === "object") {
        input = (input.properties && input.properties.name) || input.name;
    }
    if (input === null || input === undefined) return "ALL";
    const s = String(input).trim();
    if (!s) return "ALL";
    const low = s.toLowerCase();
    if (["all", "all states", "national", "nationwide", "us", "u.s.", "united states", "usa"].includes(low)) return "ALL";
    if (low === "unknown") return "Unknown";
    const up = s.toUpperCase();
    if (STATE_NAMES[up]) return up;
    if (NAME_TO_CODE[low]) return NAME_TO_CODE[low];
    console.warn(`updateLineChart: don't recognize state "${input}", showing all states.`);
    return "ALL";
}

//rows: [{year, month, state, outcome, count}] -> lookup structure
/* Index real monthly outcome counts by state and national aggregate. */ function buildIndex(rows) {
    const byState = new Map();
    let minKey = Infinity, maxKey = -Infinity;
    const add = /* Accumulate an outcome count in the state/month index. */ (code, key, outcome, n) => {
        if (!byState.has(code)) byState.set(code, new Map());
        const months = byState.get(code);
        if (!months.has(key)) months.set(key, {Deported: 0, Released: 0, Transferred: 0 });
        months.get(key)[outcome] += n;
    };
    for (const r of rows) {
        if (!r || !Number.isFinite(r.year) || !Number.isFinite(r.month) || !Number.isFinite(r.count)) continue;
        const key = r.year * 12 + (r.month - 1);
        const outcome = OUTCOMES.includes(r.outcome) ? r.outcome : "Released"; // folds "Other"
        const code = r.state || "Unknown";
        add(code, key, outcome, r.count);
        add("ALL", key, outcome, r.count);
        if (key < minKey) minKey = key;
        if (key > maxKey) maxKey = key;
    }
    return {
        byState, minKey, maxKey
    };
}

//one entry per month fromf irst to last, zero-filled, for a state code 
/* Create a complete monthly series, zero-filling absent months. */ function seriesFor(index, code) {
    const months = index.byState.get(code) || new Map();
    const out = [];
    for (let key = index.minKey; key <= index.maxKey; key++) {
        const c = months.get(key) || {Deported: 0, Released: 0, Transferred: 0};
        const year = Math.floor(key / 12), month = (key % 12) +1;
        out.push({
            key, year, month,
            //plotted at mid-month
            date: new Date(year, month - 1, 15), 
            Deported: c.Deported, Released: c.Released, Transferred: c.Transferred,
            total: c.Deported + c.Released + c.Transferred
        });
     }
     return out;
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = { OUTCOMES, STATE_NAMES, normalizeState, buildIndex, seriesFor, stateName};
}

//Drawing (needs D3 + browser)
let lcIndex = null;
let lcCode = "ALL";
let lcSeries = [];
let lcReady = false;
const lc = {}; // scales, selections, sizes

/* Load the local detention dataset and initialize controls and chart. */ function lcStart() {
    d3.csv(DATA_URL, /* Derive the chart value or handle the local interaction at this call site. */ d => ({
        year: +d.year, month: +d.month, state: d.state, outcome: d.outcome, count: +d.count
    })).then(/* Continue initialization after the asynchronous resource is ready. */ rows => {
        lcIndex = buildIndex(rows);
        lcBuildControls();
        lcBuildChart();
        lcReady = true;
        lcUpdate(lcCode, false);
    }).catch(/* Report a recoverable data-loading failure. */ err => {
        console.error(err);
        d3.select("#lc-subtitle").attr("role", "alert").text(
            "Couldn't load the data. Check that " + DATA_URL + " exists and that the page is opened with Live Server"
        );
    });
}

/* Populate the independent state selector and original outcome legend. */ function lcBuildControls() {
    const codes = Array.from(lcIndex.byState.keys()).filter(/* Keep only records matching this chart’s selection or visibility condition. */ c => c !== "ALL" && c !== "Unknown")
        .sort(/* Order records deterministically for the visualization. */ (a,b) => stateName(a).localeCompare(stateName(b))); 
    const options = [["ALL", "All states"]].concat(codes.map(/* Transform each input into the value used by this chart. */ c => [c, stateName(c)]));
    if (lcIndex.byState.has("Unknown")) options.push(["Unknown", "Unknown state"]);
    d3.select("#lc-state").selectAll("option").data(options).join("option")
        .attr("value", /* Derive this mark’s attribute from its bound data. */ d => d[0]).text(/* Provide the displayed data label or readout. */ d => d[1]);
    d3.select("#lc-state").on("change", /* Handle this chart interaction without affecting other chapters. */ function () { lcUpdate(this.value, true); });

    const legend = d3.select("#lc-legend");
    OUTCOMES.forEach(/* Apply this rendering or indexing step to each entry. */ k =>  {
        const li = legend.append("li");
        li.append("span").attr("class", "lc-swatch " + OUTCOME_CLASS[k]);
        li.append("span").text(OUTCOME_LABEL[k]);
    });
}

/* Return the first date of a plotted month. */ function lcMonthStart(d) {
    return new Date(d.year, d.month - 1, 1); 
}

/* Return the first date after a plotted month. */ function lcMonthEnd(d) {
    return new Date(d.year, d.month, 1);
}

/* Build scales, chart layers, partial-month hatching, and accessible readouts. */ function lcBuildChart() {
    const W = 900, H = 420, m = {top: 30, right: 24, bottom: 40, left: 56 };
    const iw = W - m.left - m.right, ih = H - m.top - m.bottom;
    Object.assign(lc, {W, H, m, iw, ih });

    const first = seriesFor(lcIndex, "ALL")[0];
    const all = seriesFor(lcIndex, "ALL");
    const last = all[all.length - 1];
    lc.first = first;
    lc.last = last;

    lc.x = d3.scaleTime().domain([lcMonthStart(first), lcMonthEnd(last)]).range([0, iw]);
    lc.y = d3.scaleLinear().range([ih, 0]);

    const plot = d3.select("#lc-plot");
    const svg = plot.append("svg")
        .attr("viewBox", `0 0 ${W} ${H}`)
        .attr("role", "img")
        .attr("id", "lc-svg");
    lc.svg = svg;

    const defs = svg.append("defs");
    const pat = defs.append("pattern").attr("id", "lc-hatch").attr("width", 6).attr("height", 6)
        .attr("patternUnits", "userSpaceOnUse").attr("patternTransform", "rotate(45)");
    pat.append("line").attr("x1", 0).attr("y1", 0).attr("x2", 0).attr("y2", 6).attr("class", "lc-hatch-line");

    const g = svg.append("g").attr("transform", `translate(${m.left}, ${m.top})`);
    lc.g = g;

    g.append("text").attr("class", "lc-axis-title").attr("x", -m.left + 4).attr("y", -14)
        .text("Stays ended per month");

    lc.yAxisG = g.append("g").attr("class", "lc-axis lc-yaxis");
    lc.xAxisG = g.append("g").attr("class", "lc-axis lc-xaxis").attr("transform", `translate(0, ${ih})`);

    lc.bands = g.append("g");
    lc.bandPaths = {};
    lc.edgePaths = {};
    OUTCOMES.forEach(/* Apply this rendering or indexing step to each entry. */ k => {
        lc.bandPaths[k] = lc.bands.append("path").attr("class", "lc-band " + OUTCOME_CLASS[k]);
    });
    lc.edges = g.append("g");
    OUTCOMES.forEach(/* Apply this rendering or indexing step to each entry. */ k => {
        lc.edgePaths[k] = lc.edges.append("path").attr("class", "lc-edge " + OUTCOME_CLASS[k]);
    });

    //partial last month: hatch over its slot + a label above the plot 
    const x0 = lc.x(lcMonthStart(last)), x1 = lc.x(lcMonthEnd(last));
    g.append("rect").attr("class", "lc-partial").attr("x", x0).attr("y", 0)
        .attr("width", x1-x0).attr("height", ih).attr("fill", "url(#lc-hatch)");
    g.append("text").attr("class", "lc-axis-title").attr("x", iw).attr("y", -14)
        .attr("text-anchor", "end")
        .text(d3.timeFormat("%b %Y")(lcMonthStart(last)) + ": partial month, not drawn (hover for its count)");
    
    //hover layer
    // Move the white halo and black readout line together so both remain visible on dark and pale areas.
    g.append("line").attr("class", "lc-cross-halo").attr("y1", 0).attr("y2", ih).style("display", "none");
    g.append("line").attr("class", "lc-cross").attr("y1", 0).attr("y2", ih).style("display", "none");
    lc.cross = g.selectAll('.lc-cross-halo, .lc-cross');
    lc.overlay = g.append("rect").attr("class", "lc-overlay")
        .attr("width", iw).attr("height", ih)
        .attr("tabindex", 0)
        .attr("aria-label", "Chart readout. Use the left and right arrow keys to read each month.");
    lc.tip = plot.append("div").attr("class", "lc-tip").style("display", "none");
    lc.hoverIdx = null;

    const idxFromEvent = /* Find the plotted month nearest a pointer position. */ event => {
        const [px] = d3.pointer(event, lc.overlay.node());
        return d3.bisector(/* Derive the chart value or handle the local interaction at this call site. */ d => d.date).center(lcSeries, lc.x.invert(px));
    };
    lc.overlay 
        .on("pointermove", /* Handle this chart interaction without affecting other chapters. */ event => lcShowTip(idxFromEvent(event)))
        .on("pointerleave", lcHideTip)
        .on("blur", lcHideTip)
        .on("keydown", /* Handle this chart interaction without affecting other chapters. */ event => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            const n = lcSeries.length;
            let i = lc.hoverIdx === null ? n - 1 : lc.hoverIdx + (event.key === "ArrowRight" ? 1: -1);
            lcShowTip(Math.max(0, Math.min(n - 1, i)));
        });
}

/* Show exact monthly outcome counts and position the tooltip. */ function lcShowTip(i) {
    const d = lcSeries[i];
    if (!d) return;
    lc.hoverIdx = i;
    const px = lc.x(d.date);
    lc.cross.style("display", null).attr("x1", px).attr("x2", px);

    const tip = lc.tip.node();
    while (tip.firstChild) tip.removeChild(tip.firstChild);
    const head = document.createElement("div");
    head.className = "lc-tip-head";
    head.textContent = d3.timeFormat("%b %Y")(d.date) + (d.key === lc.last.key ? " (partial month)" : "");
    tip.appendChild(head);
    const fmt = /* Compute fmt for the current chart data. */ n => n.toLocaleString("en-US");
    OUTCOMES.slice().reverse().forEach(/* Apply this rendering or indexing step to each entry. */ k => {
        const row = document.createElement("div");
        row.className = "lc-tip-row";
        const key = document.createElement("span");
        key.className = "lc-tip-key " + OUTCOME_CLASS[k];
        const val = document.createElement("strong");
        val.textContent = fmt(d[k]);
        const name = document.createElement("span");
        name.className = "lc-tip-name";
        name.textContent = OUTCOME_LABEL[k];
        row.append(key, val, name);
        tip.appendChild(row);
    });
    const tot = document.createElement("div");
    tot.className = "lc-tip-total";
    const tv = document.createElement("strong");
    tv.textContent = fmt(d.total);
    const tn = document.createElement("span");
    tn.className = "lc-tip-name";
    tn.textContent = "Total stays ended";
    tot.append(tv, tn);
    tip.appendChild(tot);

    lc.tip.style("display", "block");
    const box = document.getElementById("lc-plot").getBoundingClientRect();
    const scale = box.width / lc.W;
    const tw = tip.offsetWidth;
    let left = (lc.m.left + px) * scale + 14;
    if (left + tw > box.width - 4) left = (lc.m.left + px) * scale - tw - 14;
    lc.tip.style("left", Math.max(4, left) + "px").style("top", (lc.m.top * scale + 6) + "px");
}

/* Hide the monthly readout and crosshair. */ function lcHideTip() {
    lc.hoverIdx = null;
    if (lc.cross) lc.cross.style("display", "none");
    if (lc.tip) lc.tip.style("display", "none");
}

/* Render the selected state’s monthly outcomes without changing other chapters. */ function lcUpdate(input, animate) {
    const code = normalizeState(input);
    lcCode = code;
    lcSeries = seriesFor(lcIndex, code);
    lcHideTip();

    const name = stateName(code);
    const total = d3.sum(lcSeries, /* Derive the chart value or handle the local interaction at this call site. */ d => d.total);
    //newest month is incomplete so left out of drawn shapes (still in tooltip and table)
    const drawn = lcSeries.slice(0, -1);
    const maxTotal = d3.max(drawn, /* Derive the chart value or handle the local interaction at this call site. */ d => d.total) || 0;
    const fmt = /* Compute fmt for the current chart data. */ n => n.toLocaleString("en-US");
    const fmtMonth = d3.timeFormat("%b %Y");
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dur = (animate && !reduce) ? 600 : 0;

    //keep dropdown in sync when teammate's map calls this
    const sel = document.getElementById("lc-state");
    if (sel && !Array.from(sel.options).some(/* Derive the chart value or handle the local interaction at this call site. */ o => o.value === code)) {
        const o = document.createElement("option");
        o.value = code; 
        o.textContent = name;
        sel.appendChild(o);
    }
    if (sel) sel.value = code;

    //scales and axes. 
    lc.y.domain([0, Math.max(5, maxTotal)]).nice(5);
    const compact = lc.y.domain()[1] >= 10000;
    const yFmt = compact ? (/* Derive the chart value or handle the local interaction at this call site. */ v => d3.format("~s")(v).replace("k", "K")) : d3.format(",");
    const yAxis = d3.axisLeft(lc.y).tickValues(lc.y.ticks(5).filter(Number.isInteger))
        .tickSize(-lc.iw).tickFormat(yFmt);
    const xAxis = d3.axisBottom(lc.x).ticks(d3.timeYear.every(1)).tickFormat(d3.timeFormat("%Y")).tickSizeOuter(0);
    (dur ? lc.yAxisG.transition().duration(dur) : lc.yAxisG).call(yAxis);
    lc.xAxisG.call(xAxis);

    //stacked shapes
    //straight segments, not smoothed curge: smoothing turns single stay in small state into misleading hill 
    const stacked = d3.stack().keys(OUTCOMES)(drawn);
    const area = d3.area().x(/* Derive the chart value or handle the local interaction at this call site. */ d => lc.x(d.data.date)).y0(/* Derive the chart value or handle the local interaction at this call site. */ d => lc.y(d[0])).y1(/* Derive the chart value or handle the local interaction at this call site. */ d => lc.y(d[1])).curve(d3.curveLinear);
    const edge = d3.line().x(/* Derive the chart value or handle the local interaction at this call site. */ d => lc.x(d.data.date)).y(/* Derive the chart value or handle the local interaction at this call site. */ d => lc.y(d[1])).curve(d3.curveLinear);
    OUTCOMES.forEach(/* Apply this rendering or indexing step to each entry. */ (k, i) => {
        const b = lc.bandPaths[k].datum(stacked[i]);
        const e = lc.edgePaths[k].datum(stacked[i]).style("display", total === 0 ? "none" : null);
        (dur ? b.transition().duration(dur) : b).attr("d", area);
        (dur ? e.transition().duration(dur) : e).attr("d", edge);
    });
    //text 
    d3.select("#lc-subtitle").text(
        total === 0
            ? `${name}: no detention stays ended in facilities in this state during this period.`
            : `${name}: ${fmt(total)} stays ended between ${fmtMonth(lcMonthStart(lc.first))} and ${fmtMonth(lcMonthStart(lc.last))}.`
    );
    const warn = document.getElementById("lc-warning");
    if (total === 0) {
        warn.hidden = false;
        warn.textContent = "ICE holds people in facilities in only some states, and this chart counts stays by the state of the facility.";
    } else if (total < 1000) {
        warn.hidden = false;
        warn.textContent = `Only ${fmt(total)} stays ended in this state, so monthly counts are small and can jump around.`;
    } else { 
        warn.hidden = true;
    }
    lc.svg.attr("aria-label", `Stacked area chart of how detention stays ended each month in ${name}, split into ${OUTCOMES.map(/* Transform each input into the value used by this chart. */ k => OUTCOME_LABEL[k]).join(", ")}.`);
    lcRenderTable(name);
}

/* Build an accessible table from the selected state’s monthly counts. */ function lcRenderTable(name) {
    const box = document.getElementById("lc-table");
    while (box.firstChild) box.removeChild(box.firstChild);
    const table = document.createElement("table");
    const cap = document.createElement("caption");
    cap.textContent = `Stays ended per month, ${name}`;
    table.appendChild(cap);
    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    ["Month"].concat(OUTCOMES.map(/* Transform each input into the value used by this chart. */ k => OUTCOME_LABEL[k]), ["Total"]).forEach(/* Apply this rendering or indexing step to each entry. */ t =>  {
        const th = document.createElement("th");
        th.scope = "col";
        th.textContent = t;
        hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);
    const tbody = document.createElement("tbody");
    const fmtMonth = d3.timeFormat("%b %Y");
    lcSeries.forEach(/* Apply this rendering or indexing step to each entry. */ d => {
        const tr = document.createElement("tr");
        const cells = [fmtMonth(d.date) + (d.key === lc.last.key ? " (partial)" : "")]
            .concat(OUTCOMES.map(/* Transform each input into the value used by this chart. */ k => d[k].toLocaleString("en-US")), [d.total.toLocaleString("en-US")]);
        cells.forEach(/* Apply this rendering or indexing step to each entry. */ t => {
            const td = document.createElement("td");
            td.textContent = t;
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    box.appendChild(table);
}

//Public API
/* Update or queue the detention chapter’s state selection. */ function updateLineChart(state) {
    if (!lcReady) {
        lcCode = normalizeState(state);
        return;
    }
    lcUpdate(state, true);
}

if (typeof d3 !== "undefined" && typeof document !== "undefined") {

    lcStart();
}

})();
