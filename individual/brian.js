(() => {
    const states = "Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|District of Columbia|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming".split("|");
    window.arrestSankeyStates = Object.freeze(states);
    const stateKeys = new Set(states.map(state => state.toUpperCase()));
    let playbackTimer = null;
    const stages = ["Arrest", "Detention match", "First facility", "Stay outcome"];


    function facilityName(row) {
        return row.detention_facility_first.toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase())
            || row.detention_facility_code_first || "Facility not recorded";
    }

    function outcomeLabel(row) {
        if (row.has_detention_stay !== "true") return "No matched stay";
        if (row.stay_release_reason_simple === "Not released as of 2026-08-05") return "Not released as of August 2026";
        return row.stay_release_reason_simple || "Outcome not recorded";
    }

    function buildGraph(rows, facilityLimit) {
        const nodes = new Map();
        const links = new Map();
        const episodes = [];

        const facilities = new Map();
        for (const row of rows) {
            if (row.has_detention_stay !== "true") continue;
            const name = facilityName(row);
            const key = row.detention_facility_code_first || name;
            if (!facilities.has(key)) facilities.set(key, {key, name, count: 0});
            facilities.get(key).count++;
        }
        const ranked = Array.from(facilities.values()).sort((a, b) =>
            b.count - a.count || d3.ascending(a.key, b.key));
        const grouped = ranked.length > facilityLimit + 1 ? ranked.slice(facilityLimit) : [];
        const groupedKeys = new Set(grouped.map(f => f.key));

        function addNode(stage, key, label) {
            const id = stage + ":" + key;
            if (!nodes.has(id)) nodes.set(id, {id, stage, label});
            return id;
        }

        function countLink(source, target, episode) {
            const key = JSON.stringify([source, target]);
            if (!links.has(key)) links.set(key, {source, target, value: 0, episodes: []});
            const link = links.get(key);
            link.value += 1;
            link.episodes.push(episode);
            episode.links.push(link);
        }

        for (const row of rows) {
            const episode = {row, links: [], offsets: new Map()};
            episodes.push(episode);
            const arrest = addNode(0, "arrest", "Arrested");
            const matched = row.has_detention_stay === "true";
            const match = addNode(1, matched ? "matched" : "unmatched",
                matched ? "Matched stay" : "No matched stay");
            countLink(arrest, match, episode);
            if (!matched) continue;

            const code = row.detention_facility_code_first;
            const name = facilityName(row);
            const facility = groupedKeys.has(code || name)
                ? addNode(2, "other-facilities", "Other facilities")
                : addNode(2, code || name, name);
            const reason = outcomeLabel(row);
            const outcome = addNode(3, reason, reason);
            countLink(match, facility, episode);
            countLink(facility, outcome, episode);
        }
        return {nodes: Array.from(nodes.values()), links: Array.from(links.values()), episodes};
    }

    // Call on every state or month change. Pass a full state name and YYYY-MM;
    // use null for the national map view.
    function updateArrestSankey(allRows, state, month, poster = false) {
        const panel = d3.select("#arrest-sankey");
        const svg = panel.classed("poster-layout", poster).select("svg")
            .attr("viewBox", "0 0 648 245");
        const detail = panel.select(".detail").text("");
        const selectedState = (state || "").trim().toUpperCase();
        playbackTimer?.stop();
        playbackTimer = null;
        d3.select(window).on("scroll.arrestSankey", null);
        panel.classed("has-episodes", false).property("hidden", false);
        panel.select(".flow-control").property("hidden", true);
        svg.selectAll("*").remove();
        const location = selectedState ? state : "United States";

        const rows = allRows.filter(row =>
            row.apprehension_date.slice(0, 7) === month &&
            (selectedState ? row.apprehension_state_filled_in.trim().toUpperCase() === selectedState
                : stateKeys.has(row.apprehension_state_filled_in.trim().toUpperCase()))
        );
        panel.select(".chart-scroll").property("hidden", !rows.length);
        svg.attr("aria-label", location + " · " + month + " · " + rows.length + " arrest episodes");
        if (!rows.length) {
            detail.text("No records in the loaded data for " + location + " · " + month + ".");
            return;
        }

        const graph = buildGraph(rows, 2);
        const layout = d3.sankey()
            .nodeId(d => d.id)
            .nodeAlign(d3.sankeyLeft)
            .nodeSort((a, b) => d3.descending(a.value, b.value) || d3.ascending(a.label, b.label))
            .nodeWidth(6)
            .nodePadding(36)
            .extent([[8, 38], [448, 225]]);
        layout(graph);

        // Preserve the four stage positions even when every episode ends at detention match.
        const stageX = d3.scaleOrdinal(stages, [8, 104, 260, 442]);
        for (const node of graph.nodes) {
            node.x0 = stageX(stages[node.stage]);
            node.x1 = node.x0 + layout.nodeWidth();
        }

        const stageColors = ["#92868a", "#847379", "#795f69"];
        function nodeColor(node) {
            if (node.stage === 3 || node.id === "1:unmatched") return destinationPalette(node.label).ink;
            return stageColors[node.stage];
        }

        function bandColor(link) {
            if (link.target.stage !== 3 && link.target.id !== "1:unmatched") {
                return link.target.stage === 1 ? "#ded8d8" : "#d8cdd0";
            }
            return destinationPalette(link.target.label).band;
        }

        function describe(link) {
            return link.source.label + " → " + link.target.label + " · " +
                link.value + (link.value === 1 ? " arrest episode" : " arrest episodes");
        }

        svg.selectAll(".stage").data(stages).join("text")
            .attr("class", "stage").attr("x", stageX).attr("y", 23).text(d => d);

        svg.selectAll(".band").data(graph.links, d => d.source.id + "|" + d.target.id)
            .join("path").attr("class", "band")
            .attr("d", d3.sankeyLinkHorizontal()).attr("fill", "none")
            .attr("stroke", bandColor).attr("stroke-width", d => d.width)
            .attr("tabindex", 0).attr("role", "img").attr("aria-label", describe)
            .on("pointerenter focus click", (event, d) => detail.text(describe(d)))
            .on("pointerleave blur", () => detail.text(""));

        svg.selectAll(".node").data(graph.nodes, d => d.id).join("rect")
            .attr("class", "node")
            .attr("x", d => d.x0).attr("y", d => d.y0)
            .attr("width", d => d.x1 - d.x0).attr("height", d => d.y1 - d.y0)
            .attr("fill", nodeColor);

        const labels = svg.selectAll(".node-label").data(graph.nodes, d => d.id).join("text")
            .attr("class", "node-label").attr("x", d => d.x1 + 8)
            .attr("y", d => (d.y0 + d.y1) / 2).attr("dy", 0);
        labels.each(function (d) {
            const text = d3.select(this);
            const count = d.value.toLocaleString("en-US");
            const words = d.label.replace(/August (\d{4})$/, "August\u00a0$1").split(" ");
            const width = [78, 139, 165, 185][d.stage];
            let line = text.append("tspan");
            for (const word of words) {
                const previous = line.text();
                line.text(previous ? previous + " " + word : word);
                if (previous && line.node().getComputedTextLength() > width) {
                    line.text(previous);
                    line = text.append("tspan").text(word);
                }
            }
            text.append("tspan").attr("font-weight", 600).text(count);
            const lines = text.selectAll("tspan");
            lines.attr("x", text.attr("x")).attr("dy", (_, i) => i ? 15 : 5 - (lines.size() - 1) * 7.5);
        });

        drawEpisodeFlow(panel, svg, graph, poster);
    }

    // Divide the actual laid-out band into one lane per episode. The same
    // vertical offset at both ends keeps that lane inside the Sankey curve.
    function layOutLanes(graph) {
        for (const link of graph.links) {
            const stage = link.target.stage;
            link.episodes.sort((a, b) => {
                // Put episodes nearest their downstream branches before the split.
                for (let i = stage; i < a.links.length && i < b.links.length; i++) {
                    const difference = a.links[i].target.y0 - b.links[i].target.y0;
                    if (difference) return difference;
                }
                return d3.ascending(a.row.episode_id, b.row.episode_id);
            });
            const spacing = link.width / link.value;
            link.episodes.forEach((episode, i) => {
                episode.offsets.set(link, (i + 0.5) * spacing - link.width / 2);
            });
        }
    }

    function episodePath(episode) {
        const path = d3.path();
        episode.links.forEach((link, i) => {
            const offset = episode.offsets.get(link);
            const startY = link.y0 + offset;
            const endY = link.y1 + offset;
            const fromX = link.source.x1;
            const toX = link.target.x0;
            const middleX = (fromX + toX) / 2;
            if (i === 0) path.moveTo((link.source.x0 + fromX) / 2, startY);
            // This short segment crosses the node to its outgoing lane.
            path.lineTo(fromX, startY);
            path.bezierCurveTo(middleX, startY, middleX, endY, toX, endY);
            {
                path.lineTo((toX + link.target.x1) / 2, endY);
            }
        });
        return path.toString();
    }

    const outcomes = {
        "Deported": { ink: "#BD173B", band: "#F2BDCA" },
        "Not released": { ink: "#ab3c67", band: "#f2cdd8" },
        "Released": { ink: "#430b24", band: "#ebb3c2" },
        "Transferred": { ink: "#d07b96", band: "#f6d8df" },
        "No matched stay": { ink: "#61575a", band: "#d7d2d1" },
        "Outcome not recorded": { ink: "#756b6c", band: "#e1dcda" }
    };
    const otherOutcome = { ink: "#89244f", band: "#efd0da" };

    function destinationPalette(label) {
        return outcomes[label.startsWith("Not released as of") ? "Not released" : label] || otherOutcome;
    }

    function drawEpisodeFlow(panel, svg, graph, poster) {
        layOutLanes(graph);
        const detail = panel.select(".detail");
        const control = panel.select(".flow-control").property("hidden", false);
        const slider = control.select("input");
        const total = graph.episodes.length;
        const trace = svg.insert("path", ".node-label").attr("class", "episode-route");
        const layer = svg.insert("g", ".node-label");
        function describeEpisode(episode) {
            const row = episode.row;
            const steps = [row.apprehension_date + " · Arrested in " + row.apprehension_state_filled_in];
            if (row.has_detention_stay === "true") steps.push("Matched stay", facilityName(row));
            steps.push(outcomeLabel(row));
            return steps.join(" → ");
        }

        let pinned = null;
        let held = null;
        let heldAge = 0;
        let chartHovered = svg.node().matches(":hover");
        svg.on("pointerenter.flow", event => { chartHovered = event.pointerType !== "touch"; })
            .on("pointerleave.flow", () => { chartHovered = false; });

        function releaseDot() {
            if (!held) return;
            held.start = (elapsedMs - heldAge + cycleMs) % cycleMs;
            held = null;
        }
        function highlight(episode) {
            trace.attr("d", episode ? episodePath(episode) : null).classed("traced", !!episode);
            layer.selectAll("circle").classed("selected", e => e === episode);
            detail.text(episode ? describeEpisode(episode) : "");
        }
        function pin(episode) {
            pinned = pinned === episode ? null : episode;
            layer.selectAll("circle").attr("aria-pressed", e => e === pinned);
            highlight(pinned);
        }
        function enterDots(enter) {
            return enter.append("circle").attr("class", "episode-dot")
                .attr("r", 3.2)
                .attr("color", e => destinationPalette(outcomeLabel(e.row)).ink)
                .attr("tabindex", 0).attr("role", "button").attr("aria-label", describeEpisode)
                .attr("aria-pressed", e => e === pinned)
                .on("pointerenter", (event, e) => {
                    if (event.pointerType !== "touch") {
                        releaseDot();
                        held = e;
                        heldAge = (elapsedMs - e.start + cycleMs) % cycleMs;
                        d3.select(event.currentTarget).raise();
                    }
                    highlight(pinned || e);
                })
                .on("pointerleave", (event, e) => {
                    if (held === e) releaseDot();
                    highlight(pinned);
                })
                .on("focus", (event, e) => highlight(pinned || e))
                .on("blur", () => highlight(pinned))
                .on("click", (event, e) => pin(e))
                .on("keydown", (event, e) => {
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        pin(e);
                    } else if (event.key === "Escape" && pinned) pin(pinned);
                });
        }
        svg.selectAll(".band")
            .on("pointerenter focus click", function () {
                if (!pinned) detail.text(this.getAttribute("aria-label"));
            })
            .on("pointerleave blur", () => highlight(pinned));

        panel.classed("has-episodes", true);
        const stageMs = 1400;
        const maxLifetime = d3.max(graph.episodes, e => e.links.length) * stageMs;
        const cycleMs = Math.max(maxLifetime + 100, total * 40);
        const interval = cycleMs / total;
        const random = d3.randomLcg(0.413);
        const schedule = d3.shuffler(random)(graph.episodes.slice());
        schedule.forEach((episode, i) => {
            episode.start = (i + 0.1 + 0.8 * random()) * interval;
        });

        function showProgress(value) {
            slider.property("value", Math.round(value * 1000))
                .attr("aria-valuetext", Math.round(value * 100) + "% along arrest paths");
            const now = (value * cycleMs) % cycleMs;
            const active = schedule.filter(episode => {
                const age = (now - episode.start + cycleMs) % cycleMs;
                return episode !== held && age < episode.links.length * stageMs;
            });
            if (held) active.push(held);
            layer.selectAll("circle").data(active, e => e.row.episode_id).join(enterDots)
                .each(function (e) {
                    const age = e === held ? heldAge : (now - e.start + cycleMs) % cycleMs;
                    const stage = Math.floor(age / stageMs);
                    const link = e.links[stage];
                    const previous = e.links[stage - 1];
                    const node = previous ? previous.target : link.source;
                    const checkpointY = previous ? previous.y1 + e.offsets.get(previous) : link.y0 + e.offsets.get(link);
                    let x = (node.x0 + node.x1) / 2;
                    let y = checkpointY;
                    const t = (age % stageMs) / stageMs;
                    const y0 = link.y0 + e.offsets.get(link);
                    const y1 = link.y1 + e.offsets.get(link);
                    if (t < 0.08) {
                        x += (node.x1 - x) * t / 0.08;
                        y += (y0 - y) * t / 0.08;
                    } else if (t < 0.96) {
                        const u = (t - 0.08) / 0.88;
                        const v = 1 - u;
                        x = node.x1 + (link.target.x0 - node.x1) * (1.5 * v * u + u ** 3);
                        y = y0 + (y1 - y0) * u * u * (3 - 2 * u);
                    } else {
                        x = link.target.x0 + (link.target.x1 - link.target.x0) * 0.5 * (t - 0.96) / 0.04;
                        y = y1;
                    }
                    this.setAttribute("cx", x);
                    this.setAttribute("cy", y);
                    this.setAttribute("opacity", Math.min(1, age / 80, (e.links.length * stageMs - age) / 80));
                });
        }
        let elapsedMs = 0;
        let lastScrollY = window.scrollY;

        function pause() {
            playbackTimer?.stop();
            playbackTimer = null;
        }

        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
        function play() {
            let previousElapsed = 0;
            playbackTimer = d3.timer(elapsed => {
                const rate = chartHovered ? 0.2 : 0.6;
                elapsedMs = (elapsedMs + (elapsed - previousElapsed) * rate) % cycleMs;
                previousElapsed = elapsed;
                showProgress(Math.min(1, elapsedMs / cycleMs));
            });
        }

        function seek(value) {
            releaseDot();
            elapsedMs = value * cycleMs;
            showProgress(value);
        }

        if (poster) {
            showProgress(0);
            // Keep real episode positions. Leave breathing room around ink on paper.
            const labels = svg.selectAll(".node-label").nodes().map(label => label.getBBox());
            const placed = [];
            layer.selectAll("circle").each(function () {
                const x = this.cx.baseVal.value;
                const y = this.cy.baseVal.value;
                const nearLabel = labels.some(box =>
                    x >= box.x - 5 && x <= box.x + box.width + 5 &&
                    y >= box.y - 5 && y <= box.y + box.height + 5);
                if (nearLabel || placed.some(point => Math.hypot(x - point.x, y - point.y) < 10)) {
                    this.remove();
                } else {
                    this.setAttribute("opacity", 1);
                    placed.push({x, y});
                }
            });
            return;
        }
        slider.on("input", event => {
            pause();
            seek(Number(event.currentTarget.value) / 1000);
        }).on("change", () => {
            if (!reducedMotion.matches && !playbackTimer) play();
        });
        if (!panel.node().closest(".team-story")) d3.select(window).on("scroll.arrestSankey", () => {
            const delta = window.scrollY - lastScrollY;
            lastScrollY = window.scrollY;
            const bounds = panel.node().getBoundingClientRect();
            if (!playbackTimer && delta < 0 && window.scrollY === 0) {
                seek(0);
            } else if (!playbackTimer && delta && bounds.top <= 0 && bounds.bottom > 0) {
                seek(Math.max(0, Math.min(1, elapsedMs / cycleMs + delta / (window.innerHeight * 0.85))));
            }
        });
        showProgress(0);
        if (!reducedMotion.matches) play();
    }

    window.updateArrestSankey = updateArrestSankey;
})();
