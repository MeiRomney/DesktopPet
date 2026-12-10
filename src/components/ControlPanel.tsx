import { memo, useCallback, useRef, useState } from "react";
import type { ReactNode } from "react";
import { COLORS } from "../constants";
import { ITEMS } from "../reactions";
import type { Pose } from "../reactions";
import type { RoamMode } from "../types";
import type { Appearance } from "../hooks/useAppearance";
import type { LookEvery } from "../hooks/useLookSettings";
import type { useQuickToys } from "../hooks/useQuickToys";
import type { useZone } from "../hooks/useZone";
import { Stickman } from "./Stickman";
import { EMOTES } from "../emotes";
import { useDanceSettings } from "../hooks/useDanceSettings";
import type { DanceMode } from "../hooks/useDanceSettings";
import {
  CHARACTERS,
  CLIPS,
  CLOTH_COLORS,
  DEFAULT_LOOK,
  HAIRS,
  HAIR_COLORS,
  HATS,
  PANTS,
  SHIRTS,
  SHOES,
  SKINS,
} from "../characters";
import { DEFAULT_EYES } from "../hooks/useAppearance";
import { SHORTCUTS } from "../shortcuts";
import { AiTab } from "./AiTab";
import type { AiApi } from "../hooks/useAi";
import { Character } from "../characters";
import { fmtClock, idleState } from "../hooks/usePomodoro";
import type { PomoSettings } from "../hooks/usePomodoroSettings";
import type { PomoAction, PomoState } from "../types";
import { useReminders } from "../hooks/useReminders";
import type { Repeat } from "../reminders";
import { useAlarms } from "../hooks/useAlarms";
import { DAY_ORDER, EVERY_DAY, WEEKDAYS, fmtDays } from "../alarms";
import { useTasks } from "../hooks/useTasks";

type Zone = ReturnType<typeof useZone>;
type Dance = ReturnType<typeof useDanceSettings>;
export type CameraApi = {
  look: boolean;
  toggleLook(): void;
  lookEvery: LookEvery;
  setLookEvery(v: LookEvery): void;
  thinking: boolean;
  lookNow(): void;
  ready: boolean;
  reason: string;
};
export type SystemApi = {
  petVisible: boolean;
  togglePet(): void;
  minimizePanel(): void;
  muted: boolean;
  toggleMute(): void;
  run(action: "emote" | "dance" | "toys"): void;
};
export type PomoApi = {
  settings: PomoSettings;
  setSettings(p: Partial<PomoSettings>): void;
  state: PomoState | null; // null until the pet window answers
  command(a: PomoAction): void;
};

type Props = {
  appearance: Appearance;
  camera: CameraApi;
  zone: Zone;
  size: number;
  onEmote(id: string): void;
  dance: Dance;
  system: SystemApi;
  danceLeft: number | null;
  onDanceOff(seconds: number, ids: string[]): void;
  onDanceStop(): void;
  onSize(v: number): void;
  quick: ReturnType<typeof useQuickToys>;
  onSpawn(emoji: string, name: string): void;
  onStartZone(): void;
  pomo: PomoApi;
  ai: AiApi;
};

// ---- Small building blocks used by every tab ----
const Section = ({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) => (
  <section className="cpSection">
    <h3>{title}</h3>
    {hint && <p className="cpHint">{hint}</p>}
    {children}
  </section>
);

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  show,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange(v: number): void;
  show?: (v: number) => string;
}) {
  return (
    <label className="cpSlider">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <output>{show ? show(value) : value}</output>
    </label>
  );
}

const Toggle = ({
  on,
  onChange,
  label,
  desc,
}: {
  on: boolean;
  onChange(): void;
  label: string;
  desc?: string;
}) => (
  <button
    className="cpToggle"
    role="switch"
    aria-checked={on}
    onClick={onChange}
  >
    <span className={`cpSwitch${on ? " on" : ""}`}>
      <i />
    </span>
    <span>
      <b>{label}</b>
      {desc && <small>{desc}</small>}
    </span>
  </button>
);

function Choice<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: [T, string][];
  onChange(v: T): void;
}) {
  return (
    <div className="seg" role="group">
      {options.map(([v, label]) => (
        <button
          key={String(v)}
          className={`segBtn${v === value ? " on" : ""}`}
          aria-pressed={v === value}
          onClick={() => onChange(v)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function ColorPicker({
  value,
  onChange,
  colors = COLORS,
}: {
  value: string;
  onChange(c: string): void;
  colors?: string[];
}) {
  const custom = !colors.includes(value);
  return (
    <div className="cpSwatches">
      {colors.map((c) => (
        <button
          key={c}
          className={`swatch${c === value ? " sel" : ""}`}
          style={{ backgroundColor: c }}
          aria-label={`Color ${c}`}
          aria-pressed={c === value}
          onClick={() => onChange(c)}
        />
      ))}
      <label
        className={`swatch custom${custom ? " sel" : ""}`}
        style={custom ? { backgroundColor: value } : undefined}
        title="Pick any color"
      >
        {!custom && "+"}
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#43474f"}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    </div>
  );
}

// ---- Live preview: click it to cycle through expressions ----
const POSES: Pose[] = ["neutral", "happy", "scared", "angry", "sad", "shocked"];
function Preview({ a }: { a: Appearance }) {
  const [i, setI] = useState(0);
  return (
    <button
      className="cpPreview"
      title="Click to preview other expressions"
      onClick={() => setI((i + 1) % POSES.length)}
    >
      <Stickman
        pose={POSES[i]}
        color={a.color}
        eyes={{ ...a.eyes, track: false }}
        look={a.look}
        w={54}
        h={96}
        uid="preview"
      />
    </button>
  );
}

// ---- Tabs ----
function ColorsTab({ a }: { a: Appearance }) {
  return (
    <>
      <Preview a={a} />
      <Section
        title="Body color / skin tone"
        hint="Pick a preset or choose any color you like."
      >
        <ColorPicker
          value={a.color}
          onChange={a.setColor}
          colors={[...COLORS, ...SKINS]}
        />
      </Section>
    </>
  );
}

function EyesTab({ a }: { a: Appearance }) {
  const { eyes, setEyes } = a;
  return (
    <>
      <Preview a={a} />
      <Section title="Eyes">
        <Slider
          label="Eye size"
          min={0.7}
          max={1.5}
          step={0.05}
          value={eyes.size}
          onChange={(v) => setEyes({ size: v })}
          show={(v) => `${Math.round(v * 100)}%`}
        />
        <Slider
          label="Pupil size"
          min={0.5}
          max={1.6}
          step={0.05}
          value={eyes.pupil}
          onChange={(v) => setEyes({ pupil: v })}
          show={(v) => `${Math.round(v * 100)}%`}
        />
        <Slider
          label="Spacing"
          min={14}
          max={34}
          step={1}
          value={eyes.gap}
          onChange={(v) => setEyes({ gap: v })}
          show={(v) => String(v)}
        />
      </Section>
      <Section title="Pupil color">
        <ColorPicker
          value={eyes.pupilColor}
          onChange={(c) => setEyes({ pupilColor: c })}
        />
      </Section>
      <Section title="Behavior">
        <Toggle
          on={eyes.track}
          onChange={() => setEyes({ track: !eyes.track })}
          label="Follow my mouse"
          desc="The pupils look wherever your cursor is."
        />
      </Section>
      <button className="pill" onClick={a.resetEyes}>
        Reset eyes
      </button>
    </>
  );
}

const EVERY: [LookEvery, string][] = [
  ["often", "Often"],
  ["normal", "Normal"],
  ["rare", "Rarely"],
];
const EVERY_TEXT: Record<LookEvery, string> = {
  often: "about every 2-4 minutes",
  normal: "about every 8-15 minutes",
  rare: "about every 20-40 minutes",
};
function CameraTab({ s }: { s: CameraApi }) {
  return (
    <>
      {!s.ready && (
        <Section title="Camera is locked" hint={s.reason}>
          <p className="cpHint">
            Set up local AI in the AI tab and this unlocks by itself.
          </p>
        </Section>
      )}
      <fieldset className="cpLock" disabled={!s.ready}>
        <Section
          title="Screen glance"
          hint="The pet takes a look at a screenshot of your primary monitor and comments on it. The screenshot only goes to your local Ollama and is never saved."
        >
          <Toggle
            on={s.look}
            onChange={s.toggleLook}
            label="Auto-look"
            desc={
              s.look
                ? `On: it glances ${EVERY_TEXT[s.lookEvery]}.`
                : "Off: it never looks unless you ask."
            }
          />
          <div className="cpRow">
            <span>How often</span>
            <Choice
              value={s.lookEvery}
              options={EVERY}
              onChange={s.setLookEvery}
            />
          </div>
          <p className="cpHint">
            A new frequency applies after the current wait finishes.
          </p>
        </Section>
        <Section title="Right now">
          <button
            className="pill"
            disabled={s.thinking}
            onClick={() => s.lookNow()}
          >
            {s.thinking ? "Looking..." : "📸 Look now"}
          </button>
          <p className="cpHint">
            Needs the vision model: <code>ollama pull gemma3:4b</code>
          </p>
        </Section>
      </fieldset>
    </>
  );
}

const DANCE_MODES: [DanceMode, string][] = [
  ["all", "All moves"],
  ["custom", "My mix"],
];
const fmtTime = (v: number) =>
  `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;

function EmotesTab({
  dance,
  left,
  onEmote,
  onDanceOff,
  onDanceStop,
}: {
  dance: Dance;
  left: number | null;
  onEmote(id: string): void;
  onDanceOff(s: number, ids: string[]): void;
  onDanceStop(): void;
}) {
  const running = left !== null;
  const picked = dance.ids.length;
  const canStart = !running && picked >= 2;
  return (
    <>
      <Section
        title="Dance-off"
        hint="The pet chains random moves for as long as you choose, never the same move twice in a row."
      >
        {left !== null ? (
          <div className="cpSlider">
            <span>Time left</span>
            <div className="cpBar">
              <i
                style={{
                  width: `${Math.min(100, (left / dance.secs) * 100)}%`,
                }}
              />
            </div>
            <output>{fmtTime(left)}</output>
          </div>
        ) : (
          <Slider
            label="Duration"
            min={10}
            max={600}
            step={10}
            value={dance.secs}
            onChange={dance.setSecs}
            show={fmtTime}
          />
        )}
        <div className="zoneRow">
          <button
            className="pill on"
            disabled={!canStart}
            onClick={() => onDanceOff(dance.secs, dance.ids)}
          >
            🔥 Start dance-off
          </button>
          <button className="pill" onClick={onDanceStop}>
            ■ Stop
          </button>
        </div>
        {!running && picked < 2 && (
          <p className="cpHint">Pick at least 2 moves for the mix.</p>
        )}
      </Section>
      <Section
        title="Moves in the dance-off"
        hint="Use every move, or build your own mix."
      >
        <Choice
          value={dance.mode}
          options={DANCE_MODES}
          onChange={dance.setMode}
        />
        {dance.mode === "custom" && (
          <>
            <div
              className="cpToys"
              style={{ gridTemplateColumns: "repeat(3, 1fr)" }}
            >
              {EMOTES.map((e) => (
                <button
                  key={e.id}
                  className={`pill${dance.mix.includes(e.id) ? " on" : ""}`}
                  aria-pressed={dance.mix.includes(e.id)}
                  disabled={running}
                  onClick={() => dance.toggle(e.id)}
                >
                  {e.icon} {e.label}
                </button>
              ))}
            </div>
            <div className="zoneRow">
              <button
                className="pill"
                disabled={running}
                onClick={dance.selectAll}
              >
                Select all
              </button>
              <button className="pill" disabled={running} onClick={dance.clear}>
                Clear
              </button>
              <span className="cpHint">
                {dance.mix.length} of {EMOTES.length} selected
              </span>
            </div>
          </>
        )}
      </Section>
      <Section
        title="Single moves"
        hint="Click one and the pet dances for a few seconds."
      >
        <div
          className="cpToys"
          style={{ gridTemplateColumns: "repeat(3, 1fr)" }}
        >
          {EMOTES.map((e) => (
            <button key={e.id} className="pill" onClick={() => onEmote(e.id)}>
              {e.icon} {e.label}
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}

const SIZES: [number, string][] = [
  [0.6, "Tiny"],
  [0.8, "Small"],
  [1, "Normal"],
  [1.4, "Big"],
  [1.8, "Huge"],
];
function SizeTab({
  a,
  size,
  onSize,
}: {
  a: Appearance;
  size: number;
  onSize(v: number): void;
}) {
  return (
    <>
      <Preview a={a} />
      <Section title="Pet size">
        <Slider
          label="Size"
          min={0.6}
          max={1.8}
          step={0.05}
          value={size}
          onChange={onSize}
          show={(v) => `${Math.round(v * 100)}%`}
        />
        <div className="zoneRow">
          {SIZES.map(([v, label]) => (
            <button
              key={label}
              className={`pill${Math.abs(size - v) < 0.01 ? " on" : ""}`}
              onClick={() => onSize(v)}
            >
              {label}
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}

const MODES: [RoamMode, string][] = [
  ["free", "Free"],
  ["box", "Box"],
  ["edges", "Edges"],
  ["stay", "Stay"],
];
const MODE_TEXT: Record<RoamMode, string> = {
  free: "Wanders anywhere on the screen.",
  box: "Stays inside a rectangle you draw.",
  edges:
    "Stays on the taskbar and on top of the app you are using. Always upright, never covers your work area, and hides while a fullscreen app is open.",
  stay: "Stays where it is. Drag it somewhere and it stays there, even after a restart.",
};
function ZoneTab({ z, onStartZone }: { z: Zone; onStartZone(): void }) {
  const onMode = (m: RoamMode) => {
    if (m === "box" && !z.zone) onStartZone();
    else z.setMode(m);
  };
  return (
    <>
      <Section title="Where the pet roams" hint={MODE_TEXT[z.mode]}>
        <Choice value={z.mode} options={MODES} onChange={onMode} />
      </Section>
      {z.mode === "box" && (
        <Section title="Box">
          <div className="zoneRow">
            <button className="pill" onClick={onStartZone}>
              {z.zone ? "Redraw box" : "Draw box"}
            </button>
            {z.zone && (
              <button className="pill" onClick={z.clearZone}>
                Remove box ✕
              </button>
            )}
          </div>
          <p className="cpHint">
            The panel hides while you draw. Press Esc to cancel.
          </p>
        </Section>
      )}
      {z.mode === "edges" && (
        <Section title="Which edges" hint="At least one stays on.">
          <div className="zoneRow">
            <button
              className={`pill${z.edges.screen ? " on" : ""}`}
              aria-pressed={z.edges.screen}
              onClick={() => z.toggleEdge("screen")}
            >
              Taskbar
            </button>
            <button
              className={`pill${z.edges.apps ? " on" : ""}`}
              aria-pressed={z.edges.apps}
              onClick={() => z.toggleEdge("apps")}
            >
              App tops
            </button>
          </div>
        </Section>
      )}
    </>
  );
}

function ToysTab({
  onSpawn,
  quick,
}: {
  onSpawn(emoji: string, name: string): void;
  quick: Props["quick"];
}) {
  return (
    <>
      <Section
        title="Toys"
        hint="Drop an object next to the pet, then drag it around. Dropping one on the pet uses it."
      >
        <div className="cpToys">
          {ITEMS.map(([e, n]) => (
            <button
              key={e}
              className="toy big"
              title={`Drop ${n}`}
              onClick={() => onSpawn(e, n)}
            >
              {e}
            </button>
          ))}
        </div>
      </Section>
      <Section
        title="Pet menu shortcuts"
        hint="Choose the two toys that show on the pet menu when you click the pet. Picking a new one replaces the older choice."
      >
        <div className="cpToys">
          {ITEMS.map(([e, n]) => (
            <button
              key={e}
              className={`toy big pick${quick.quick.includes(e) ? " on" : ""}`}
              aria-pressed={quick.quick.includes(e)}
              title={`Show ${n} on the pet menu`}
              onClick={() => quick.pick(e)}
            >
              {e}
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}

function Options<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: readonly (readonly [T, string])[];
  onChange(v: T): void;
}) {
  return (
    <div className="zoneRow">
      {options.map(([v, l]) => (
        <button
          key={v}
          className={`pill${v === value ? " on" : ""}`}
          aria-pressed={v === value}
          onClick={() => onChange(v)}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

const CharacterCard = memo(function CharacterCard({
  c,
  on,
  onPick,
}: {
  c: Character;
  on: boolean;
  onPick(id: string): void;
}) {
  return (
    <button
      className={`cpChar${on ? " on" : ""}`}
      aria-pressed={on}
      onClick={() => onPick(c.id)}
    >
      <Stickman
        pose="neutral"
        color={c.color}
        eyes={{ ...DEFAULT_EYES, ...c.eyes, track: false }}
        look={{ ...DEFAULT_LOOK, ...c.look }}
        w={36}
        h={64}
        uid={`char-${c.id}`}
      />
      <span>{c.name}</span>
    </button>
  );
});

function CharactersTab({ a }: { a: Appearance }) {
  // applyCharacter is recreated every render; keep a stable wrapper so memo works
  const apply = useRef(a.applyCharacter);
  apply.current = a.applyCharacter;
  const onPick = useCallback((id: string) => apply.current(id), []);

  return (
    <>
      <Section
        title="Characters"
        hint="Same chibi body, different people. Picking one loads its skin, hair, eyes and outfit. You can still change each one afterwards."
      >
        <div className="cpChars">
          {CHARACTERS.map((c) => (
            // <button
            //   key={c.id}
            //   className={`cpChar${a.character === c.id ? " on" : ""}`}
            //   aria-pressed={a.character === c.id}
            //   onClick={() => a.applyCharacter(c.id)}
            // >
            //   <Stickman
            //     pose="neutral"
            //     color={c.color}
            //     eyes={{ ...DEFAULT_EYES, ...c.eyes, track: false }}
            //     look={{ ...DEFAULT_LOOK, ...c.look }}
            //     w={36}
            //     h={64}
            //     uid={`char-${c.id}`}
            //   />
            //   <span>{c.name}</span>
            // </button>
            <CharacterCard
              key={c.id}
              c={c}
              on={a.character === c.id}
              onPick={onPick}
            />
          ))}
        </div>
      </Section>
      <Section title="Hair">
        <Options
          value={a.look.hair}
          options={HAIRS}
          onChange={(v) => a.setLook({ hair: v })}
        />
        <ColorPicker
          colors={HAIR_COLORS}
          value={a.look.hairColor}
          onChange={(c) => a.setLook({ hairColor: c })}
        />
      </Section>
      <Section title="Hair extras">
        <Toggle
          on={a.look.ahoge}
          onChange={() => a.setLook({ ahoge: !a.look.ahoge })}
          label="Ahoge"
          desc="The little curl on top."
        />
        <Toggle
          on={a.look.streak}
          onChange={() => a.setLook({ streak: !a.look.streak })}
          label="Color streak"
        />
        {a.look.streak && (
          <ColorPicker
            colors={HAIR_COLORS}
            value={a.look.streakColor}
            onChange={(c) => a.setLook({ streakColor: c })}
          />
        )}
      </Section>
      <Section title="Hair clip">
        <Options
          value={a.look.clip}
          options={CLIPS}
          onChange={(v) => a.setLook({ clip: v })}
        />
        {a.look.clip !== "none" && (
          <ColorPicker
            colors={CLOTH_COLORS}
            value={a.look.clipColor}
            onChange={(c) => a.setLook({ clipColor: c })}
          />
        )}
      </Section>
      <Section title="Face">
        <Toggle
          on={a.look.anime}
          onChange={() => a.setLook({ anime: !a.look.anime })}
          label="Anime face"
          desc="Eyelashes, extra eye sparkle and blushing cheeks."
        />
      </Section>
    </>
  );
}

function OutfitTab({ a }: { a: Appearance }) {
  const { look, setLook } = a;
  return (
    <>
      <Preview a={a} />
      <Section title="Hat">
        <Options
          value={look.hat}
          options={HATS}
          onChange={(v) => setLook({ hat: v })}
        />
        {look.hat !== "none" && (
          <ColorPicker
            colors={CLOTH_COLORS}
            value={look.hatColor}
            onChange={(c) => setLook({ hatColor: c })}
          />
        )}
      </Section>
      <Section title="Shirt">
        <Options
          value={look.shirt}
          options={SHIRTS}
          onChange={(v) => setLook({ shirt: v })}
        />
        {look.shirt !== "none" && (
          <ColorPicker
            colors={CLOTH_COLORS}
            value={look.shirtColor}
            onChange={(c) => setLook({ shirtColor: c })}
          />
        )}
      </Section>
      {look.shirt !== "none" && (
        <>
          <Section
            title="Accent color"
            hint="Piping, tie, ribbon, stripes, buttons and cuffs."
          >
            <ColorPicker
              colors={CLOTH_COLORS}
              value={look.trimColor}
              onChange={(c) => setLook({ trimColor: c })}
            />
          </Section>
          <Section
            title="Under layer"
            hint="Vest, shirt or scarf under an open jacket, blazer, cardigan or sailor top."
          >
            <ColorPicker
              colors={CLOTH_COLORS}
              value={look.innerColor}
              onChange={(c) => setLook({ innerColor: c })}
            />
          </Section>
        </>
      )}
      <Section title="Pants">
        <Options
          value={look.pants}
          options={PANTS}
          onChange={(v) => setLook({ pants: v })}
        />
        {look.pants !== "none" && (
          <ColorPicker
            colors={CLOTH_COLORS}
            value={look.pantsColor}
            onChange={(c) => setLook({ pantsColor: c })}
          />
        )}
      </Section>
      <Section title="Shoes">
        <Options
          value={look.shoes}
          options={SHOES}
          onChange={(v) => setLook({ shoes: v })}
        />
        {look.shoes !== "none" && (
          <ColorPicker
            colors={CLOTH_COLORS}
            value={look.shoesColor}
            onChange={(c) => setLook({ shoesColor: c })}
          />
        )}
      </Section>
      <Section title="Socks">
        <Toggle
          on={look.socks}
          onChange={() => setLook({ socks: !look.socks })}
          label="Long socks"
          desc="Knee-high socks on the legs."
        />
        {look.socks && (
          <ColorPicker
            colors={CLOTH_COLORS}
            value={look.socksColor}
            onChange={(c) => setLook({ socksColor: c })}
          />
        )}
        {look.socks && (
          <Toggle
            on={look.thighHigh}
            onChange={() => setLook({ thighHigh: !look.thighHigh })}
            label="Thigh-high"
          />
        )}
        <Toggle
          on={look.garter}
          onChange={() => setLook({ garter: !look.garter })}
          label="Thigh strap"
        />
      </Section>
    </>
  );
}

const Keys = ({ keys }: { keys: string[] }) => (
  <span className="cpKeys">
    {keys.map((k, i) => (
      <span key={k}>
        {i > 0 && " + "}
        <kbd>{k}</kbd>
      </span>
    ))}
  </span>
);

function PomodoroTab({ p }: { p: PomoApi }) {
  const c = p.settings;
  const s = p.state ?? idleState(c);
  const focus = s.phase === "focus";
  const label = !s.started
    ? "Ready to focus"
    : focus
      ? `Focus: session ${(s.round % c.rounds) + 1} of ${c.rounds}`
      : s.phase === "long"
        ? "Long break"
        : "Short break";
  const pct = s.total ? Math.min(100, ((s.total - s.left) / s.total) * 100) : 0;
  const startLabel = s.running
    ? "⏸ Pause"
    : s.started && s.left < s.total
      ? "▶ Resume"
      : "▶ Start";
  const min = (v: number) => `${v}m`;
  return (
    <>
      <Section
        title="Pomodoro timer"
        hint="Focus in short sessions with breaks in between. The pet shows the time above its head."
      >
        <div className="cpPhase">{label}</div>
        <div className="cpClock">{fmtClock(s.left)}</div>
        <div className="cpBar">
          <i style={{ width: `${pct}%` }} />
        </div>
        <div className="cpPomoBtns">
          <button className="pill on" onClick={() => p.command("toggle")}>
            {startLabel}
          </button>
          <button
            className="pill"
            disabled={!s.started}
            onClick={() => p.command("skip")}
          >
            ⏭ Skip
          </button>
          <button
            className="pill"
            disabled={!s.started}
            onClick={() => p.command("reset")}
          >
            ■ Reset
          </button>
        </div>
      </Section>
      <Section
        title="Lengths"
        hint="Changes apply from the next phase. Before you start, they update the clock."
      >
        <Slider
          label="Focus"
          min={5}
          max={90}
          step={5}
          value={c.focus}
          onChange={(v) => p.setSettings({ focus: v })}
          show={min}
        />
        <Slider
          label="Short break"
          min={1}
          max={30}
          step={1}
          value={c.short}
          onChange={(v) => p.setSettings({ short: v })}
          show={min}
        />
        <Slider
          label="Long break"
          min={5}
          max={60}
          step={5}
          value={c.long}
          onChange={(v) => p.setSettings({ long: v })}
          show={min}
        />
        <Slider
          label="Sessions"
          min={2}
          max={8}
          step={1}
          value={c.rounds}
          onChange={(v) => p.setSettings({ rounds: v })}
          show={String}
        />
        <p className="cpHint">Sessions = focus sessions before a long break.</p>
      </Section>
      <Section title="Behavior">
        <Toggle
          on={c.auto}
          onChange={() => p.setSettings({ auto: !c.auto })}
          label="Auto-start next phase"
          desc="Off: it waits for you to press Start after each phase."
        />
        <Toggle
          on={c.quiet}
          onChange={() => p.setSettings({ quiet: !c.quiet })}
          label="Quiet while focusing"
          desc="No idle chatter, random AI lines or screen glances during focus."
        />
      </Section>
    </>
  );
}

function AlarmsTab() {
  const { list, add, toggle, remove } = useAlarms();
  const [time, setTime] = useState("07:00");
  const [label, setLabel] = useState("");
  const [days, setDays] = useState<number[]>(WEEKDAYS);
  const toggleDay = (d: number) =>
    setDays((cur) =>
      cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d],
    );
  const valid = /^\d{2}:\d{2}$/.test(time);
  return (
    <>
      <Section
        title="New alarm"
        hint="Rings with a sound until you snooze or dismiss it, even if the pet is hidden. With no days picked it rings once, at the next time the clock hits it."
      >
        <input
          className="cpInput"
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
        />
        <input
          className="cpInput"
          value={label}
          maxLength={60}
          placeholder="Label (optional)"
          onChange={(e) => setLabel(e.target.value)}
        />
        <div className="zoneRow">
          {DAY_ORDER.map(([d, name]) => (
            <button
              key={d}
              className={`pill${days.includes(d) ? " on" : ""}`}
              aria-pressed={days.includes(d)}
              onClick={() => toggleDay(d)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="zoneRow">
          <button className="pill" onClick={() => setDays(WEEKDAYS)}>
            Weekdays
          </button>
          <button className="pill" onClick={() => setDays(EVERY_DAY)}>
            Every day
          </button>
          <button className="pill" onClick={() => setDays([])}>
            Once
          </button>
        </div>
        <div className="zoneRow">
          <button
            className="pill on"
            disabled={!valid}
            onClick={() => {
              add(time, label.trim(), days);
              setLabel("");
            }}
          >
            ＋ Add alarm
          </button>
        </div>
      </Section>
      <Section title="Your alarms">
        {list.length === 0 ? (
          <p className="cpHint">No alarms yet.</p>
        ) : (
          <div className="cpRemList">
            {list.map((a) => (
              <div className="cpRem" key={a.id}>
                <Toggle
                  on={a.on}
                  onChange={() => toggle(a.id)}
                  label={a.time}
                  desc={`${a.label ? a.label + " · " : ""}${fmtDays(a.days)}`}
                />
                <button
                  className="pill"
                  aria-label={`Delete alarm ${a.time}`}
                  onClick={() => remove(a.id)}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}

function TasksTab() {
  const { list, add, toggle, remove, clearDone, nag, toggleNag } = useTasks();
  const [text, setText] = useState("");
  const open = list.filter((t) => !t.done);
  const done = list.filter((t) => t.done);
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    add(t);
    setText("");
  };
  const onToggle = (id: number) => {
    const left = toggle(id);
    if (left !== null) window.api.bus.send({ type: "taskDone", left });
  };
  return (
    <>
      <Section title="Add a task">
        <div className="chat">
          <input
            className="cpInput"
            value={text}
            maxLength={120}
            placeholder="What needs doing?"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
          />
          <button className="pill on" disabled={!text.trim()} onClick={submit}>
            Add
          </button>
        </div>
      </Section>
      <Section
        title="To do"
        hint={list.length ? `${done.length} of ${list.length} done` : undefined}
      >
        {list.length === 0 ? (
          <p className="cpHint">Nothing here yet. Add your first task above.</p>
        ) : (
          <div className="cpRemList">
            {[...open, ...done].map((t) => (
              <div className={`cpTask${t.done ? " done" : ""}`} key={t.id}>
                <button
                  className={`cpCheck${t.done ? " on" : ""}`}
                  role="checkbox"
                  aria-checked={t.done}
                  aria-label={t.text}
                  onClick={() => onToggle(t.id)}
                >
                  {t.done ? "✓" : ""}
                </button>
                <span>{t.text}</span>
                <button
                  className="pill"
                  aria-label={`Delete task: ${t.text}`}
                  onClick={() => remove(t.id)}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
        {done.length > 0 && (
          <div className="zoneRow">
            <button className="pill" onClick={clearDone}>
              Clear completed
            </button>
          </div>
        )}
      </Section>
      <Section title="Nagging">
        <Toggle
          on={nag}
          onChange={toggleNag}
          label="Let the pet nag me"
          desc="Every 20-40 minutes it mentions a task you haven't finished. Muting the pet silences this too."
        />
      </Section>
    </>
  );
}

function SettingsTab({ s }: { s: SystemApi }) {
  const buttons: Record<string, ReactNode> = {
    pet: (
      <button className="pill" onClick={s.togglePet}>
        {s.petVisible ? "Hide pet" : "Show pet"}
      </button>
    ),
    panel: (
      <button className="pill" onClick={s.minimizePanel}>
        Minimize
      </button>
    ),
    emote: (
      <button className="pill" onClick={() => s.run("emote")}>
        Try
      </button>
    ),
    dance: (
      <button className="pill" onClick={() => s.run("dance")}>
        Try
      </button>
    ),
    toys: (
      <button className="pill" onClick={() => s.run("toys")}>
        Try
      </button>
    ),
    mute: (
      <button className="pill" onClick={s.toggleMute}>
        {s.muted ? "Unmute" : "Mute"}
      </button>
    ),
  };
  return (
    <>
      <Section title="Speech bubbles">
        <Toggle
          on={s.muted}
          onChange={s.toggleMute}
          label="Mute"
          desc="The pet stays quiet: no speech bubbles at all."
        />
      </Section>
      <Section
        title="Shortcuts"
        hint="These work from anywhere, even when the control panel is hidden."
      >
        {SHORTCUTS.map((sc) => (
          <div className="cpKeyRow" key={sc.id}>
            <div>
              <b>{sc.label}</b>
              <small>{sc.desc}</small>
            </div>
            <Keys keys={[...sc.keys]} />
            {buttons[sc.id]}
          </div>
        ))}
      </Section>
    </>
  );
}

const QUICK: [number, string][] = [
  [10, "10 min"],
  [30, "30 min"],
  [60, "1 hour"],
];
const REPEATS: [Repeat, string][] = [
  ["none", "Once"],
  ["daily", "Daily"],
  ["weekly", "Weekly"],
];
// <input type="datetime-local"> wants local time, not UTC
const toLocalInput = (ms: number) =>
  new Date(ms - new Date(ms).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
const fmtWhen = (ms: number) =>
  new Date(ms).toLocaleString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

function RemindersTab() {
  const { list, add, remove } = useReminders();
  const [text, setText] = useState("");
  const [when, setWhen] = useState(() => toLocalInput(Date.now() + 30 * 60000));
  const [repeat, setRepeat] = useState<Repeat>("none");
  const at = new Date(when).getTime();
  const valid = !!text.trim() && Number.isFinite(at) && at > Date.now();
  const submit = () => {
    if (!valid) return;
    add(text.trim(), at, repeat);
    setText("");
  };
  return (
    <>
      <Section
        title="New reminder"
        hint="Your pet says it out loud, even when muted, and a system notification pops up too."
      >
        <input
          className="cpInput"
          value={text}
          maxLength={120}
          placeholder="What should I remind you about?"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
        />
        <div className="zoneRow">
          {QUICK.map(([m, label]) => (
            <button
              key={m}
              className="pill"
              onClick={() => setWhen(toLocalInput(Date.now() + m * 60000))}
            >
              In {label}
            </button>
          ))}
        </div>
        <input
          className="cpInput"
          type="datetime-local"
          value={when}
          onChange={(e) => setWhen(e.target.value)}
        />
        <div className="cpRow">
          <span>Repeat</span>
          <Choice value={repeat} options={REPEATS} onChange={setRepeat} />
        </div>
        <div className="zoneRow">
          <button className="pill on" disabled={!valid} onClick={submit}>
            ＋ Add reminder
          </button>
        </div>
        {!!text.trim() && !valid && (
          <p className="cpHint">Pick a time in the future.</p>
        )}
      </Section>
      <Section title="Upcoming">
        {list.length === 0 ? (
          <p className="cpHint">Nothing scheduled.</p>
        ) : (
          <div className="cpRemList">
            {list.map((r) => (
              <div className="cpRem" key={r.id}>
                <div>
                  <b>{r.text}</b>
                  <small>
                    {fmtWhen(r.at)}
                    {r.repeat !== "none" && ` · ${r.repeat}`}
                  </small>
                </div>
                <button
                  className="pill"
                  aria-label={`Delete reminder: ${r.text}`}
                  onClick={() => remove(r.id)}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}

function SoonTab({ title, text }: { title: string; text: string }) {
  return (
    <div className="cpSoon">
      <div className="cpSoonBadge">Coming soon</div>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}

// ---- The tab list. To add a feature later: add a line here and a small component above. ----
type Tab = {
  id: string;
  icon: string;
  label: string;
  render(p: Props): ReactNode;
};
const TABS: (Tab | "divider")[] = [
  {
    id: "characters",
    icon: "🐾",
    label: "Characters",
    render: (p) => <CharactersTab a={p.appearance} />,
  },
  {
    id: "colors",
    icon: "🎨",
    label: "Colors",
    render: (p) => <ColorsTab a={p.appearance} />,
  },
  {
    id: "eyes",
    icon: "👀",
    label: "Eyes",
    render: (p) => <EyesTab a={p.appearance} />,
  },
  {
    id: "outfit",
    icon: "👕",
    label: "Outfit",
    render: (p) => <OutfitTab a={p.appearance} />,
  },
  {
    id: "size",
    icon: "📏",
    label: "Size",
    render: (p) => <SizeTab a={p.appearance} size={p.size} onSize={p.onSize} />,
  },
  {
    id: "zone",
    icon: "🗺️",
    label: "Zone",
    render: (p) => <ZoneTab z={p.zone} onStartZone={p.onStartZone} />,
  },
  {
    id: "toys",
    icon: "🧸",
    label: "Toys",
    render: (p) => <ToysTab onSpawn={p.onSpawn} quick={p.quick} />,
  },
  {
    id: "emotes",
    icon: "💃",
    label: "Emotes",
    render: (p) => (
      <EmotesTab
        dance={p.dance}
        left={p.danceLeft}
        onEmote={p.onEmote}
        onDanceOff={p.onDanceOff}
        onDanceStop={p.onDanceStop}
      />
    ),
  },
  {
    id: "ai",
    icon: "🧠",
    label: "AI",
    render: (p) => <AiTab ai={p.ai} />,
  },
  {
    id: "camera",
    icon: "📸",
    label: "Camera",
    render: (p) => <CameraTab s={p.camera} />,
  },
  {
    id: "pomodoro",
    icon: "🍅",
    label: "Pomodoro",
    render: (p) => <PomodoroTab p={p.pomo} />,
  },
  {
    id: "tasks",
    icon: "✅",
    label: "Tasks",
    render: () => <TasksTab />,
  },
  {
    id: "reminders",
    icon: "🔔",
    label: "Reminders",
    render: () => <RemindersTab />,
  },
  {
    id: "alarms",
    icon: "⏰",
    label: "Alarms",
    render: () => <AlarmsTab />,
  },
  {
    id: "settings",
    icon: "⚙️",
    label: "Settings",
    render: (p) => <SettingsTab s={p.system} />,
  },
  "divider",
];

/** The control panel. It fills its own window, so the title bar, minimize, maximize, resize and close are the system's. */
export function ControlPanel(props: Props) {
  const [tab, setTab] = useState("colors");
  const current =
    TABS.find((t): t is Tab => t !== "divider" && t.id === tab) ??
    (TABS[0] as Tab);
  return (
    <div className="cp">
      <nav className="cpNav">
        {TABS.map((t, i) =>
          t === "divider" ? (
            <div key={i} className="cpDivider">
              Soon
            </div>
          ) : (
            <button
              key={t.id}
              className={`cpTab${t.id === current.id ? " on" : ""}`}
              aria-current={t.id === current.id}
              aria-label={t.label}
              title={t.label}
              onClick={() => setTab(t.id)}
            >
              <span>{t.icon}</span>
              {t.label}
            </button>
          ),
        )}
      </nav>
      <div className="cpContent">{current.render(props)}</div>
    </div>
  );
}
