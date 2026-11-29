import type { Alarm } from "../alarms";

type Hover = { onMouseEnter(): void; onMouseLeave(): void };

/** The card shown while an alarm is ringing. */
export function AlarmCard({
  alarm,
  hover,
  onSnooze,
  onDismiss,
}: {
  alarm: Alarm;
  hover: Hover;
  onSnooze(): void;
  onDismiss(): void;
}) {
  return (
    <div className="alarmCard" role="alertdialog" aria-label="Alarm" {...hover}>
      <div className="alarmTime">⏰ {alarm.time}</div>
      <div className="alarmLabel">{alarm.label || "Wake up!"}</div>
      <div className="alarmBtns">
        <button className="pill" onClick={onSnooze}>
          Snooze 5 min
        </button>
        <button className="pill on" autoFocus onClick={onDismiss}>
          Dismiss
        </button>
      </div>
    </div>
  );
}
