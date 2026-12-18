import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { PetMenu } from "./components/PetMenu";
import { SpeechBubbles } from "./components/SpeechBubbles";
import { Stickman } from "./components/Stickman";
import { WorldObjects } from "./components/WorldObjects";
import { ZoneBox, ZoneOverlay } from "./components/ZoneOverlay";
import { useAppearance } from "./hooks/useAppearance";
import { useEdges } from "./hooks/useEdges";
import { useInteractions } from "./hooks/useInteractions";
import { useMovement } from "./hooks/useMovement";
import { usePetCore } from "./hooks/usePetCore";
import { usePupilTracking } from "./hooks/usePupilTracking";
import { useQuickToys } from "./hooks/useQuickToys";
import { useSpeech } from "./hooks/useSpeech";
import { useZone } from "./hooks/useZone";
import type { BusMsg } from "./types";
import { clamp } from "./utils";
import { EMOTES, DANCE_LINES } from "./emotes";
import { ITEMS } from "./reactions";
import { readDanceSettings } from "./hooks/useDanceSettings";
import { TOY_ACTS } from "./toyActs";
import type { ToyActDef } from "./toyActs";
import { ToyActProps } from "./components/ToyActProps";
import { PomodoroBadge } from "./components/PomodoroBadge";
import { usePomodoro } from "./hooks/usePomodoro";
import { readPomoSettings } from "./hooks/usePomodoroSettings";
import { useReminderAlarm } from "./hooks/useReminders";
import { useAlarmClock } from "./hooks/useAlarms";
import { AlarmCard } from "./components/AlarmCard";
import { beep } from "./beep";
import type { Alarm } from "./alarms";
import { nagLine, useTaskNag } from "./hooks/useTasks";
import { useSleepWatcher } from "./hooks/useSleepWatcher";

const PANEL_W = 236; // width of the small pet menu

export default function App() {
  const zone = useZone();
  const core = usePetCore(zone.active, zone.edges.on, zone.mode === "stay");
  const speech = useSpeech(core);
  const move = useMovement(core, speech, zone.active);
  const act = useInteractions(core, speech, move);
  useEdges(core, move, zone.edges);
  const appearance = useAppearance();
  usePupilTracking(core, appearance.eyes);
  const quick = useQuickToys();

  const [text, setText] = useState("");
  const [emote, setEmote] = useState<string | null>(null);
  const emoteTimer = useRef<number>();
  const tickTimer = useRef<number>();
  const sendTick = (on: boolean, left: number) =>
    window.api.bus.send({ type: "danceTick", on, left });
  const dancing = useRef(false);
  const [acting, setActing] = useState<{
    def: ToyActDef;
    emoji: string;
  } | null>(null);
  const actTimer = useRef<number>();
  const {
    pos,
    pose,
    open,
    setOpen,
    objs,
    facing,
    moveMs,
    stride,
    setStride,
    size,
    W,
    H,
    wrapRef,
    hover,
    S,
  } = core;

  // Commands from the control panel window.
  const onCmd = useRef<(m: BusMsg) => void>(() => {});
  onCmd.current = (m) => {
    if (m.type === "spawn") act.spawn(m.emoji, m.name);
    else if (m.type === "lookNow") speech.lookAround(true);
    else if (m.type === "emote") playEmote(m.id);
    else if (m.type === "runOut") runOut();
    else if (m.type === "runIn") runIn();
    else if (m.type === "danceOff") startDanceOff(m.seconds, m.ids);
    else if (m.type === "danceStop") stopDance();
    else if (m.type === "shortcut") runShortcut(m.action);
    else if (m.type === "pomo") pomo.command(m.action);
    else if (m.type === "taskDone") cheerTask(m.left);
    else if (m.type === "drawZone") {
      core.hovering.current = false;
      setOpen(false);
      zone.startZone();
    }
  };
  useEffect(() => window.api.bus.on((m) => onCmd.current(m)), []);

  // freeze in place the moment Stay is switched on
  useEffect(() => {
    if (zone.mode !== "stay" || !core.wrapRef.current) return;
    const r = core.wrapRef.current.getBoundingClientRect();
    core.walkId.current++;
    core.rail.current = null;
    core.setMoveMs(0);
    core.setStride(false);
    core.setPos({ x: r.left, y: r.top });
    localStorage.setItem("stayPos", JSON.stringify({ x: r.left, y: r.top }));
  }, [zone.mode]);

  const freezePet = () => {
    // stop any walk right where the pet visually is
    const r = core.wrapRef.current!.getBoundingClientRect();
    core.walkId.current++;
    core.rail.current = null;
    core.setMoveMs(0);
    core.setStride(false);
    core.setPos({ x: r.left, y: r.top });
    core.busy.current = true; // pauses wandering and spontaneous speech
    core.setOpen(false);
  };

  const stopDance = () => {
    window.clearTimeout(emoteTimer.current);
    window.clearInterval(tickTimer.current);
    sendTick(false, 0); // the control panel resets its duration display
    dancing.current = false;
    setEmote(null);
    core.setPose("neutral");
    core.busy.current = false;
  };

  const playToyAct = (name: string, emoji: string) => {
    const def = TOY_ACTS[name];
    if (!def) return;
    window.clearTimeout(emoteTimer.current);
    window.clearTimeout(actTimer.current);
    if (dancing.current) stopDance();
    setEmote(null);
    const r = core.wrapRef.current!.getBoundingClientRect(); // freeze where it visually is
    core.walkId.current++;
    core.rail.current = null;
    core.setMoveMs(0);
    core.setStride(false);
    core.setPos({ x: r.left, y: r.top });
    core.setFacing(1);
    core.busy.current = true;
    setActing(null); // drop first so the same act restarts cleanly
    window.setTimeout(() => setActing({ def, emoji }), 30);
    actTimer.current = window.setTimeout(() => {
      setActing(null);
      core.busy.current = false;
    }, def.ms + 60);
  };
  core.toyAct.current = playToyAct;

  const playEmote = (id: string) => {
    const e = EMOTES.find((x) => x.id === id);
    if (!e) return;
    freezePet();
    window.clearTimeout(emoteTimer.current);
    window.clearInterval(tickTimer.current);
    sendTick(false, 0);
    dancing.current = false; // a single move cancels a running dance-off
    core.setPose(e.pose);
    setEmote(null); // drop the class first so the same move restarts from frame 0 if clicked again
    window.setTimeout(() => setEmote(id), 30);
    emoteTimer.current = window.setTimeout(stopDance, e.ms + 30);
  };

  // Reminders: the pet waves, says it out loud (even when muted), and a system notification covers hidden/fullscreen cases.
  useReminderAlarm((r, late) => {
    try {
      new Notification("Reminder", { body: r.text });
    } catch {
      /* ignore */
    }
    if (ringingRef.current) return; // an alarm is ringing: notification only
    wake(false, false);
    speech.showBubble(
      `⏰ ${r.text}${late ? " (you missed this one)" : ""}`,
      12000,
      true,
    );
    if (!S.current.open && !dancing.current) playEmote("wiggle");
    else core.setPose("happy");
  });

  // Alarms: rings (sound + shaking pet + card) until you snooze or dismiss; gives up after 60 s.
  const [ringing, setRinging] = useState<Alarm | null>(null);
  const ringingRef = useRef<Alarm | null>(null);
  ringingRef.current = ringing;
  const beepTimer = useRef<number>();
  const ringEnd = useRef<number>();
  const snoozeTimer = useRef<number>();

  const stopRing = (msg = "") => {
    window.clearInterval(beepTimer.current);
    window.clearTimeout(ringEnd.current);
    setRinging(null);
    core.hovering.current = false; // the card unmounts under the cursor, so mouseleave never fires
    window.api.clickThrough(true);
    core.busy.current = false;
    core.setPose("neutral");
    speech.showBubble(msg, 4000, true);
  };

  const ring = async (a: Alarm) => {
    window.clearTimeout(snoozeTimer.current);
    try {
      new Notification("Alarm", { body: a.label || a.time });
    } catch {
      /* ignore */
    }
    if (!(await window.api.petVisible())) {
      window.api.showPet(); // hidden or auto-hidden by a fullscreen app: bring it back first
      await new Promise((r) => window.setTimeout(r, 1300));
    }
    wake(false, false);
    stopDance();
    freezePet();
    setRinging(a);
    core.setPose("shocked");
    speech.showBubble(`⏰ ${a.label || "Wake up!"}`, 65000, true);
    window.clearInterval(beepTimer.current);
    beep();
    beepTimer.current = window.setInterval(beep, 1500);
    window.clearTimeout(ringEnd.current);
    ringEnd.current = window.setTimeout(
      () => stopRing("Alarm stopped."),
      60000,
    );
  };

  const snoozeAlarm = () => {
    const a = ringing;
    stopRing("Snoozed for 5 minutes.");
    if (a) snoozeTimer.current = window.setTimeout(() => ring(a), 5 * 60000);
  };

  useAlarmClock(ring);

  // To-do list: cheers when you tick a task off, and nags now and then about open ones.
  const cheerTask = (left: number) => {
    if (core.busy.current || S.current.open) return;
    if (left === 0) {
      speech.showBubble("Everything done! You are unstoppable.", 5000);
      playEmote("pump");
    } else {
      core.setPose("happy");
      window.setTimeout(() => core.setPose("neutral"), 1800);
      speech.showBubble(
        left === 1 ? "One left. You've got this!" : "Nice! Checked off.",
        3500,
      );
    }
  };

  useTaskNag((t) => {
    if (
      sleepingRef.current ||
      core.busy.current ||
      S.current.open ||
      core.drag.current ||
      core.objDrag.current ||
      core.hovering.current
    )
      return;
    speech.showBubble(nagLine(t.text), 6000);
  });

  // Sleep mode: after a while with no keyboard or mouse input the pet dozes off, and any input wakes it.
  const [sleeping, setSleeping] = useState(false);
  const sleepingRef = useRef(false);
  const WAKE_LINES = [
    "Oh! You're back.",
    "Huh? I wasn't sleeping.",
    "Mmm... hi.",
    "Five more minutes...",
  ];

  /** greet: shows a little wake-up line. release: lets the pet wander again (alarms and reminders pass false because they take over `busy` themselves). */
  const wake = (greet: boolean, release = true) => {
    if (!sleepingRef.current) return;
    sleepingRef.current = false;
    setSleeping(false);
    if (release) core.busy.current = false;
    if (greet) {
      core.setPose("happy");
      window.setTimeout(() => core.setPose("neutral"), 1500);
      speech.showBubble(
        WAKE_LINES[Math.floor(Math.random() * WAKE_LINES.length)],
        3500,
      );
    }
  };

  useSleepWatcher({
    isSleeping: () => sleepingRef.current,
    canSleep: () =>
      !core.busy.current &&
      !S.current.open &&
      !core.drag.current &&
      !core.objDrag.current &&
      !core.hovering.current,
    onSleep: () => {
      freezePet(); // stops any walk where the pet visually is, pauses wandering and chatter, closes the menu
      core.setPose("neutral");
      sleepingRef.current = true;
      setSleeping(true);
    },
    onWake: () => wake(true),
  });

  const homePos = useRef<{ x: number; y: number } | null>(null);

  const runOut = () => {
    const r = core.wrapRef.current!.getBoundingClientRect();
    if (r.right > 0 && r.left < window.innerWidth)
      homePos.current = { x: r.left, y: r.top };
    stopDance();
    core.busy.current = true; // no wandering or chatter while it is leaving
    core.hovering.current = false;
    core.drag.current = null;
    core.rail.current = null;
    core.setOpen(false);
    const { W } = core.dims();
    const exitX =
      r.left + W / 2 < window.innerWidth / 2 ? -W - 60 : window.innerWidth + 60;
    move.glide(exitX, r.top, { speed: 330, then: () => window.api.petLeft() });
  };

  const runIn = () => {
    const home = homePos.current ?? {
      x: window.innerWidth - 240,
      y: window.innerHeight - 380,
    };
    homePos.current = null;
    const { W } = core.dims();
    const r = core.wrapRef.current!.getBoundingClientRect();
    const onScreen = r.right > 0 && r.left < window.innerWidth; // came back before it finished leaving
    const arrive = () =>
      move.glide(home.x, home.y, {
        speed: 330,
        then: () => {
          core.busy.current = false;
          core.setPose("wave");
          window.setTimeout(() => core.setPose("neutral"), 1500);
          if (S.current.edges) core.afterDrag.current?.(); // Edges mode: settle on the nearest edge
        },
      });
    if (onScreen) return arrive();
    const startX =
      home.x + W / 2 < window.innerWidth / 2 ? -W - 60 : window.innerWidth + 60;
    core.setMoveMs(0);
    core.setStride(false);
    core.setPos({ x: startX, y: home.y }); // teleport while it is off screen
    window.setTimeout(arrive, 60);
  };

  // Dance-off: chain random moves from the chosen mix (never the same one twice in a row) until the time is up.
  const startDanceOff = (seconds: number, ids: string[]) => {
    window.clearTimeout(emoteTimer.current);
    window.clearInterval(tickTimer.current);
    freezePet();
    dancing.current = true;
    const picked = EMOTES.filter((e) => ids.includes(e.id));
    const mix = picked.length ? picked : [...EMOTES];
    const end = Date.now() + seconds * 1000;
    let last = "",
      shown = seconds;
    sendTick(true, seconds);
    tickTimer.current = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      if (left !== shown) {
        shown = left;
        sendTick(true, left);
      }
    }, 200);
    const next = () => {
      if (!dancing.current) return;
      const left = end - Date.now();
      // only moves that finish (almost) before the time runs out
      const pool = mix.filter(
        (e) => (e.id !== last || mix.length === 1) && e.ms <= left + 300,
      );
      if (!pool.length) {
        // no move fits in the remaining seconds: strike a pose until the clock hits zero
        setEmote(null);
        core.setPose("happy");
        speech.showBubble("Mic drop.", 3000);
        emoteTimer.current = window.setTimeout(stopDance, Math.max(0, left));
        return;
      }
      const e = pool[Math.floor(Math.random() * pool.length)];
      last = e.id;
      core.setPose(e.pose);
      setEmote(e.id);
      if (Math.random() < 0.5)
        speech.showBubble(
          DANCE_LINES[Math.floor(Math.random() * DANCE_LINES.length)],
          2500,
        );
      emoteTimer.current = window.setTimeout(next, e.ms);
    };
    speech.showBubble("Dance-off time. Try to keep up.", 2500);
    next();
  };

  const pomo = usePomodoro({
    onChange: (s) => {
      core.quiet.current =
        s.running && s.phase === "focus" && readPomoSettings().quiet;
    },
    onStart: (phase, fresh) =>
      speech.showBubble(
        phase === "focus"
          ? fresh
            ? "Focus time! I'll keep quiet."
            : "Back to it."
          : "Break time. Stretch!",
        3500,
      ),
    onReset: () => speech.showBubble("Timer reset.", 2000),
    onPhaseEnd: (from, to, round) => {
      if (from === "focus") {
        speech.showBubble(
          to === "long"
            ? `${round} sessions down! Long break, you earned it.`
            : "Session done! Take a break.",
          6000,
        );
        if (!dancing.current) {
          const ids = ["pump", "bounce", "wiggle", "spin"];
          playEmote(ids[Math.floor(Math.random() * ids.length)]);
        }
      } else {
        speech.showBubble("Break's over. Let's focus!", 5000);
        core.setPose("wave");
        window.setTimeout(() => core.setPose("neutral"), 1800);
      }
    },
  });

  // Tell the control panel when the pet is busy, and when you finished (or cancelled) drawing a box.
  useEffect(() => {
    window.api.bus.send({ type: "thinking", on: speech.thinking });
  }, [speech.thinking]);
  const wasDrawing = useRef(false);
  useEffect(() => {
    if (wasDrawing.current && !zone.drawing)
      window.api.bus.send({ type: "zoneDone" });
    wasDrawing.current = zone.drawing;
  }, [zone.drawing]);

  const closeMenu = () => {
    core.hovering.current = false;
    window.api.clickThrough(true);
    setOpen(false);
  };
  const openPanel = () => {
    closeMenu();
    window.api.openControl();
  };

  const runShortcut = (a: "emote" | "dance" | "toys" | "mute") => {
    if (a === "mute") speech.toggleMute();
    else if (a === "emote")
      playEmote(EMOTES[Math.floor(Math.random() * EMOTES.length)].id);
    else if (a === "dance") {
      if (dancing.current) stopDance();
      else {
        const d = readDanceSettings();
        startDanceOff(
          d.secs,
          d.ids.length >= 2 ? d.ids : EMOTES.map((e) => e.id),
        );
      }
    } else {
      const [e, n] = ITEMS[Math.floor(Math.random() * ITEMS.length)];
      act.spawn(e, n);
    }
  };

  const send = () => {
    const t = text.trim();
    if (!t) return;
    setText("");
    speech.showUserBubble(t);
    if (/\b(go away|leave|hide|bye)\b/i.test(t)) {
      speech
        .say(`The user told you to leave: "${t}"`)
        .then(() => window.setTimeout(() => window.api.hide(), 2500));
      return;
    }
    speech.say(`The user said to you: "${t}"`);
  };

  const vl = pos.x,
    vt = pos.y,
    vw = W,
    vh = H;

  // The menu normally opens below the pet. On the taskbar there is no room below, so it opens beside the pet.
  const panelEl = useRef<HTMLDivElement>(null);
  const [panelH, setPanelH] = useState(100);
  useLayoutEffect(() => {
    const h = panelEl.current?.offsetHeight;
    if (open && h && Math.abs(h - panelH) > 1) setPanelH(h);
  });
  let panelPlace: CSSProperties | undefined;
  let lift = 0;
  if (open) {
    const vw2 = window.innerWidth,
      vh2 = window.innerHeight;
    if (vt + vh + 6 + panelH <= vh2) {
      panelPlace = {
        left: clamp(pos.x + W / 2 - PANEL_W / 2, 8, vw2 - PANEL_W - 8) - pos.x,
        top: vt + vh + 6 - pos.y,
      };
    } else {
      const toRight = vl + vw + 8 + PANEL_W <= vw2;
      const left = clamp(
        toRight ? vl + vw + 8 : vl - 8 - PANEL_W,
        8,
        vw2 - PANEL_W - 8,
      );
      const top = clamp(vt + vh - panelH, 8, vh2 - panelH - 8);
      panelPlace = { left: left - pos.x, top: top - pos.y };
      lift = Math.max(0, vt - top);
    }
  }

  const wrapStyle = {
    left: pos.x,
    top: pos.y,
    width: W,
    "--k": size,
    "--lift": `${lift}px`,
    transition: moveMs
      ? `left ${moveMs}ms cubic-bezier(0.45, 0, 0.55, 1), top ${moveMs}ms cubic-bezier(0.45, 0, 0.55, 1)`
      : "none",
  } as CSSProperties;
  const shownPose = acting ? acting.def.pose : pose;

  return (
    <>
      {zone.active && (open || zone.flash) && <ZoneBox rect={zone.active} />}
      <WorldObjects objs={objs} hover={hover} onDown={act.objDown} />
      <div ref={wrapRef} className="wrap" {...hover} style={wrapStyle}>
        <PomodoroBadge pomo={pomo} />
        <SpeechBubbles
          says={speech.says}
          userSays={speech.userSays}
          thinking={speech.thinking}
          side={pos.x > 230 ? "left" : "right"}
        />
        <div
          className={`pet ${shownPose}${stride ? " walking" : ""}${emote ? ` emote emote-${emote}` : ""}${acting ? ` act act-${acting.def.id}` : ""}${sleeping && !emote && !acting && !ringing ? " sleeping" : ""}`}
          onMouseDown={(e) => {
            wake(false);
            act.down(e);
          }}
          onAnimationIteration={(e) => {
            if (e.animationName.startsWith("step") && S.current.moveMs === 0)
              setStride(false);
          }}
        >
          <div style={{ transform: `scaleX(${facing})` }}>
            <Stickman
              pose={shownPose}
              armsDown={!!acting?.def.armsDown}
              color={appearance.color}
              eyes={appearance.eyes}
              look={appearance.look}
              w={W}
              h={H}
            />
          </div>
        </div>
        {acting && <ToyActProps act={acting.def} emoji={acting.emoji} />}
        {sleeping && !emote && !acting && !ringing && (
          <div className="zzz" aria-hidden>
            <span>z</span>
            <span>z</span>
            <span>Z</span>
          </div>
        )}
        {open && (
          <PetMenu
            panelRef={panelEl}
            placed={panelPlace}
            quick={quick.quick}
            onSpawn={act.spawn}
            onOpenPanel={openPanel}
            text={text}
            onText={setText}
            onSend={send}
            onClose={closeMenu}
          />
        )}
      </div>
      {zone.drawing && (
        <ZoneOverlay
          draft={zone.draft}
          onDown={zone.onDown}
          onMove={zone.onMove}
          onUp={zone.onUp}
        />
      )}
      {ringing && (
        <AlarmCard
          alarm={ringing}
          hover={hover}
          onSnooze={snoozeAlarm}
          onDismiss={() => stopRing("Alarm off.")}
        />
      )}
    </>
  );
}
