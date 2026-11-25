(() => {
    let playbackTimer = null;
    const stages = ["Arrest", "Detention match", "First facility", "Stay outcome"];


    function facilityName(row) {
        return row.detention_facility_first.toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase())
            || row.detention_facility_code_first || "Facility not recorded";
    }

    function outcomeLabel(row) {
        if (row.has_detention_stay !== "true") return "No matched stay";
        return row.stay_release_reason_simple || "Outcome not recorded";
    }

    function buildGraph(rows) {
        const nodes = new Map();
        const links = new Map();
        const episodes = [];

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
            const facility = addNode(2, code || name, name);
            const reason = outcomeLabel(row);
            const outcome = addNode(3, reason, reason);
            countLink(match, facility, episode);
            countLink(facility, outcome, episode);
        }
        return {nodes: Array.from(nodes.values()), links: Array.from(links.values()), episodes};
    }

    // Call on every state or month change. Pass a full state name and YYYY-MM;
    // use null for the national map view.
    function updateArrestSankey(allRows, state, month) {
        const panel = d3.select("#arrest-sankey");
        const svg = panel.select("svg");
        const detail = panel.select(".detail").text("");
        const selectedState = (state || "").trim().toUpperCase();
        playbackTimer?.stop();
        playbackTimer = null;
        d3.select(window).on("scroll.arrestSankey", null);
        panel.classed("has-episodes", false).property("hidden", !selectedState);
        panel.select(".flow-control").property("hidden", true);
        svg.selectAll("*").remove();
        if (!selectedState) return;

        const rows = allRows.filter(row =>
            row.apprehension_state_filled_in.trim().toUpperCase() === selectedState &&
            row.apprehension_date.slice(0, 7) === month
        );
        panel.select(".chart-scroll").property("hidden", !rows.length);
        svg.attr("aria-label", state + " · " + month + " · " + rows.length + " arrest episodes");
        if (!rows.length) {
            detail.text("No records in the loaded data for " + state + " · " + month + ".");
            return;
        }

        const graph = buildGraph(rows);
        const layout = d3.sankey()
            .nodeId(d => d.id)
            .nodeAlign(d3.sankeyLeft)
            .nodeSort((a, b) => d3.descending(a.value, b.value) || d3.ascending(a.label, b.label))
            .nodeWidth(12)
            .nodePadding(23)
            .extent([[24, 62], [824, 332]]);
        layout(graph);

        // Preserve the four stage positions even when every episode ends at detention match.
        const stageX = d3.scalePoint().domain(stages).range([24, 812]);
        for (const node of graph.nodes) {
            node.x0 = stageX(stages[node.stage]);
            node.x1 = node.x0 + layout.nodeWidth();
        }

        const facilityColor = d3.scaleOrdinal()
            .domain(graph.nodes.filter(d => d.stage === 2).map(d => d.id))
            .range(["#2a857c", "#be7637", "#637ba1"]);
        function nodeColor(node) {
            if (node.stage === 2) return facilityColor(node.id);
            if (node.id === "1:unmatched") return "#777e78";
            return node.stage === 3 ? "#46594e" : "#315e51";
        }
        function bandColor(link) {
            return link.source.stage === 2 ? nodeColor(link.source) : nodeColor(link.target);
        }
        function describe(link) {
            return link.source.label + " → " + link.target.label + " · " +
                link.value + (link.value === 1 ? " arrest episode" : " arrest episodes");
        }

        svg.selectAll(".stage").data(stages).join("text")
            .attr("class", "stage").attr("x", stageX).attr("y", 34).text(d => d);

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

        svg.selectAll(".node-label").data(graph.nodes, d => d.id).join("text")
            .attr("class", "node-label").attr("x", d => d.x1 + 8)
            .attr("y", d => (d.y0 + d.y1) / 2).attr("dy", "0.35em")
            .text(d => d.label + " · " + d.value);

        drawEpisodeFlow(panel, svg, graph, state);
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
            if (i === episode.links.length - 1) {
                path.lineTo((toX + link.target.x1) / 2, endY);
            }
        });
        return path.toString();
    }

    function drawEpisodeFlow(panel, svg, graph, state) {
        layOutLanes(graph);
        const detail = panel.select(".detail");
        const control = panel.select(".flow-control").property("hidden", false);
        const slider = control.select("input");
        const routes = svg.append("g").attr("aria-hidden", "true")
            .selectAll("path").data(graph.episodes, e => e.row.episode_id).join("path")
            .attr("class", "episode-route").attr("d", episodePath)
            .each(function (episode) {
                episode.path = this;
                episode.length = this.getTotalLength();
            });

        function describeEpisode(episode) {
            const row = episode.row;
            const steps = [row.apprehension_date + " · Arrested in " + state];
            if (row.has_detention_stay === "true") steps.push("Matched stay", facilityName(row));
            steps.push(outcomeLabel(row));
            return steps.join(" → ");
        }

        const dots = svg.append("g").selectAll("circle")
            .data(graph.episodes, e => e.row.episode_id).join("circle")
            .attr("class", "episode-dot").attr("r", e => Math.min(5, e.links[0].width / e.links[0].value * 0.38))
            .attr("tabindex", 0).attr("role", "button").attr("aria-label", describeEpisode);
        let pinned = null;
        function highlight(episode) {
            routes.classed("traced", e => e === episode);
            dots.classed("selected", e => e === episode);
            detail.text(episode ? describeEpisode(episode) : "");
        }
        function pin(episode) {
            pinned = pinned === episode ? null : episode;
            dots.attr("aria-pressed", e => e === pinned);
            highlight(pinned);
        }
        dots.attr("aria-pressed", "false")
            .on("pointerenter focus", (event, e) => highlight(pinned || e))
            .on("pointerleave blur", () => highlight(pinned))
            .on("click", (event, e) => pin(e))
            .on("keydown", (event, e) => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    pin(e);
                } else if (event.key === "Escape" && pinned) {
                    pin(pinned);
                }
            });
        svg.selectAll(".band")
            .on("pointerenter focus click", function () {
                if (!pinned) detail.text(this.getAttribute("aria-label"));
            })
            .on("pointerleave blur", () => highlight(pinned));

        panel.classed("has-episodes", true);
        // All dots cover the same distance per animation step. Short paths stop early.
        const longest = d3.max(graph.episodes, e => e.length);
        // Stagger departures slightly so neighboring dots can be followed through a split.
        const departure = d3.scalePoint()
            .domain(graph.episodes.map(e => e.row.episode_id)).range([0, 0.16]);
        function showProgress(value) {
            slider.property("value", Math.round(value * 1000))
                .attr("aria-valuetext", Math.round(value * 100) + "% along arrest paths");
            dots.each(function (episode) {
                const travel = Math.max(0, value - departure(episode.row.episode_id)) / 0.84;
                const point = episode.path.getPointAtLength(Math.min(episode.length, travel * longest));
                d3.select(this).attr("cx", point.x).attr("cy", point.y);
            });
        }
        const travelMs = 8000;
        const cycleMs = travelMs + 1000;
        const toggle = control.select("button");
        let elapsedMs = 0;
        let lastScrollY = window.scrollY;

        function pause() {
            playbackTimer?.stop();
            playbackTimer = null;
            toggle.text("Play flow");
        }

        function play() {
            const startMs = elapsedMs;
            toggle.text("Pause flow");
            playbackTimer = d3.timer(elapsed => {
                elapsedMs = (startMs + elapsed) % cycleMs;
                showProgress(Math.min(1, elapsedMs / travelMs));
            });
        }

        function seek(value) {
            elapsedMs = value * travelMs;
            showProgress(value);
        }

        toggle.on("click", () => playbackTimer ? pause() : play());
        slider.on("input", event => {
            pause();
            seek(Number(event.currentTarget.value) / 1000);
        });
        d3.select(window).on("scroll.arrestSankey", () => {
            const delta = window.scrollY - lastScrollY;
            lastScrollY = window.scrollY;
            const bounds = panel.node().getBoundingClientRect();
            if (!playbackTimer && delta && bounds.top <= 0 && bounds.bottom > 0) {
                seek(Math.max(0, Math.min(1, elapsedMs / travelMs + delta / (window.innerHeight * 0.85))));
            }
        });
        showProgress(0);
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) pause();
        else play();
    }

    window.updateArrestSankey = updateArrestSankey;
})();
