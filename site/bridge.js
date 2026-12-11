// bridge: the drawing of the bridge, shared by the pages that show a captured run (Site for
// grading, Q24). Its pure part says what each captured line says about the bridge (SAYS,
// REST, apply, snapshots) and how the landing page's S1 opener plays (stillStep, nextFrame);
// markup() is the drawing's SVG and show() sets a scene to a state, its look in bridge.css.
// It follows the captured lines only: it does not decide, and it rechecks nothing.
// `node --test 'site/*.test.js'` tests it (bridge.test.js).
// The player (player.html) and the landing page's opener (index.html) both draw with it.
(function (root) {
  "use strict";
  const SourceCore = typeof module === "object" && module.exports ? require("./source-core.js") : root.SourceCore;

  // What each command or sensor report says about the bridge. Any other line is a message only.
  const SAYS = {
    "Light(Red)": { roadLight: "red" }, "Light(Green)": { roadLight: "green" },
    "Barriers(Down)": { barriers: "moving-down" }, "BarriersDown": { barriers: "down" },
    "Barriers(Up)": { barriers: "moving-up" }, "BarriersUp": { barriers: "up" },
    "Motor(Raise)": { span: "rising" }, "Raised": { span: "raised" },
    "Motor(Lower)": { span: "lowering" }, "Down": { span: "down" },
    "Signal(Green)": { boatSignal: "green" }, "Signal(Red)": { boatSignal: "red" },
    "SpanOccupied": { car: "occupied" }, "SpanClear": { car: "clear" },
    "ApproachOccupied": { approach: "occupied" }, "ApproachClear": { approach: "clear" },
    "ChannelOccupied": { channel: "occupied" }, "ChannelClear": { channel: "clear" },
    "Alarm": { alarm: true },
  };
  const REST = { span: "down", barriers: "up", roadLight: "green", boatSignal: "red",
    car: "clear", approach: "clear", channel: "clear", alarm: false, line: null };

  // The state after the captured line at ms, from the state before it.
  function apply(state, ms, line) {
    const m = /^(In|Out)\((Road|River|Span), (.+)\)$/.exec(line);
    const s = Object.assign({}, state, { line, ms, dir: m && m[1], actor: m && m[2], payload: m && m[3] });
    return m && SAYS[m[3]] ? Object.assign(s, SAYS[m[3]]) : s;
  }

  // The rest, then the state after each captured [ms, line] of a run.
  function snapshots(lines) {
    const out = [REST];
    for (const [ms, line] of lines) out.push(apply(out[out.length - 1], ms, line));
    return out;
  }

  // The step the opener shows still, under prefers-reduced-motion (Q24): the first with the
  // span raised, else the rest.
  function stillStep(snaps) {
    const i = snaps.findIndex((s) => s.span === "raised");
    return i < 0 ? 0 : i;
  }

  // The opener's next step from step i at speed (Q24): the next line after its captured gap,
  // as the player's Play waits it (playDelay); after the last line, the rest again after the
  // longest wait, so that it loops.
  function nextFrame(snaps, i, speed) {
    if (i >= snaps.length - 1) return { to: 0, wait: SourceCore.playDelay(Infinity, speed).wait, label: "" };
    return Object.assign({ to: i + 1 }, SourceCore.playDelay(snaps[i + 1].ms - (snaps[i].ms || 0), speed));
  }

  // The drawing: a top view, cars from the left, boats from below.
  const BOAT = '<path class="boat-hull" d="M28 4 L48 16 L44 28 L12 28 L8 16 Z"/>';
  function markup() {
    return '<svg class="bridge" viewBox="0 0 640 340" role="img" aria-labelledby="bridgeTitle">'
      // Its <title> is the tooltip on hover and, by aria-labelledby, its accessible name.
      + '<title id="bridgeTitle">Lift bridge, top view, cars from the left, boats from below</title>'
      + '<rect class="canal" x="248" y="0" width="144" height="340"/>'
      + '<rect class="bank" x="0" y="0" width="248" height="340"/>'
      + '<rect class="bank" x="392" y="0" width="248" height="340"/>'
      + '<rect class="road" x="0" y="148" width="248" height="52"/>'
      + '<rect class="road" x="392" y="148" width="248" height="52"/>'
      + '<line class="lane" x1="16" y1="174" x2="236" y2="174"/>'
      + '<line class="lane" x1="404" y1="174" x2="624" y2="174"/>'
      + '<rect class="tower" x="236" y="28" width="14" height="120" rx="2"/>'
      + '<rect class="tower" x="390" y="28" width="14" height="120" rx="2"/>'
      + '<line class="cable" x1="243" y1="28" x2="250" y2="148"/>'
      + '<line class="cable" x1="397" y1="28" x2="390" y2="148"/>'
      + '<g id="approachBoat" transform="translate(292 278)">' + BOAT + '</g>'
      + '<rect class="road-cut" x="231" y="146" width="7" height="56"/>'
      + '<rect class="road-cut" x="402" y="146" width="7" height="56"/>'
      + '<rect id="spanShadow" class="span-shadow" x="242" y="148" width="156" height="52" rx="3"/>'
      + '<g id="spanBody"><rect class="span-body" x="242" y="148" width="156" height="52" rx="3"/>'
      + '<line class="lane" x1="250" y1="174" x2="390" y2="174"/>'
      + '<text class="on-span" x="320" y="170" text-anchor="middle">span</text></g>'
      + '<text class="span-word" id="spanWord" x="320" y="138" text-anchor="middle"></text>'
      // Over the span, which in a top view would hide a boat passing under it raised.
      + '<g id="channelBoat" transform="translate(292 156)">' + BOAT + '</g>'
      + '<g id="car" transform="translate(300 158)"><rect class="car-body" x="0" y="0" width="36" height="16" rx="3"/>'
      + '<circle cx="8" cy="16" r="3" fill="var(--foreground)"/><circle cx="28" cy="16" r="3" fill="var(--foreground)"/></g>'
      + '<g id="barrier" transform="translate(230 148)"><g id="barrierArm" transform="rotate(0)">'
      + '<rect class="arm" x="-46" y="-4" width="46" height="8" rx="2"/></g>'
      + '<circle cx="0" cy="0" r="3.5" fill="var(--foreground)"/></g>'
      + '<circle id="roadLamp" cx="168" cy="174" r="8"/>'
      + '<circle id="signalLamp" cx="320" cy="242" r="8"/>'
      + '<text class="label" x="56" y="140" text-anchor="middle">cars →</text>'
      + '<text class="label wide-only" x="150" y="140" text-anchor="middle">road light</text>'
      + '<text class="label wide-only" x="205" y="124" text-anchor="middle">barrier</text>'
      + '<text class="label" x="520" y="140" text-anchor="middle">exit only</text>'
      + '<text class="label" x="378" y="246">boat signal</text>'
      + '<text class="label" x="320" y="328" text-anchor="middle">approach ↑</text>'
      + '<text class="label" x="320" y="18" text-anchor="middle">channel</text>'
      + '<g id="alarmMark"><rect class="alarm-box" x="12" y="12" width="128" height="40" rx="6"/>'
      + '<text class="alarm-text" x="76" y="32" text-anchor="middle" dominant-baseline="central">Alarm</text></g>'
      + '</svg>';
  }

  const BARRIER_ANGLE = { up: 0, down: -90, "moving-down": -48, "moving-up": -48 };
  // Set the scene (an element of class bridge-scene holding markup()) to state s.
  function show(scene, s) {
    for (const k of ["span", "barriers", "car", "approach", "channel"]) scene.dataset[k] = s[k];
    scene.dataset.road = s.roadLight;
    scene.dataset.signal = s.boatSignal;
    scene.dataset.alarm = s.alarm ? "raised" : "off";
    scene.querySelector("#spanWord").textContent = s.span === "down" ? "" : s.span;  // the span rises in place
    scene.querySelector("#barrierArm").setAttribute("transform", "rotate(" + BARRIER_ANGLE[s.barriers] + ")");
  }

  const api = { SAYS, REST, apply, snapshots, stillStep, nextFrame, markup, show };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Bridge = api;
})(this);
