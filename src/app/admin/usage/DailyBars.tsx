import { niceScale, shortDay } from "@/lib/usage-view";

type Bar = { day: string; value: number };

/**
 * One measure per day as thin bars, drawn on the server: no chart library. Each day has a hover and
 * focus tooltip; the "Show as table" view under the charts carries the same numbers.
 */
export function DailyBars({ bars, unit, label }: { bars: Bar[]; unit: [string, string]; label: string }) {
  const max = Math.max(0, ...bars.map((b) => b.value));
  const { top, ticks } = niceScale(max);
  const many = bars.length > 31;
  const name = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? unit[0] : unit[1]}`;
  const marks = [0, Math.floor((bars.length - 1) / 2), bars.length - 1];

  return (
    <figure aria-label={label}>
      <div className="flex gap-3">
        {/* The scale: recessive, in text ink. */}
        <div className="relative h-48 w-8 shrink-0 text-right text-xs tabular-nums text-muted" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0" style={{ bottom: `${(t / top) * 100}%`, transform: "translateY(50%)" }}>
              {t.toLocaleString("en-GB")}
            </span>
          ))}
        </div>
        <div className="relative h-48 flex-1">
          {ticks.map((t) => (
            <div
              key={t}
              aria-hidden
              className={`absolute inset-x-0 border-t ${t === 0 ? "border-muted/50" : "border-border"}`}
              style={{ bottom: `${(t / top) * 100}%` }}
            />
          ))}
          {max === 0 && (
            <p className="absolute inset-x-0 top-1/3 text-center text-sm text-muted">Nothing recorded in these days yet.</p>
          )}
          <ol className={`absolute inset-0 flex items-end ${many ? "gap-px" : "gap-0.5"}`}>
            {bars.map((b, i) => (
              <li
                key={b.day}
                tabIndex={0}
                aria-label={`${shortDay(b.day)}: ${name(b.value)}`}
                className="group relative flex h-full min-w-0 flex-1 items-end justify-center rounded-t-[4px] outline-none hover:bg-surface focus-visible:bg-surface"
              >
                <span
                  className="block w-full max-w-6 rounded-t-[4px] bg-navy transition-opacity group-hover:opacity-80 group-focus-visible:opacity-80"
                  style={{ height: b.value > 0 ? `max(2px, ${(b.value / top) * 100}%)` : 0 }}
                />
                <span
                  role="tooltip"
                  className={`pointer-events-none absolute top-0 z-10 hidden whitespace-nowrap ${i < bars.length / 4 ? "left-0" : i >= (bars.length * 3) / 4 ? "right-0" : "left-1/2 -translate-x-1/2"} rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground shadow-md group-hover:block group-focus-visible:block`}
                >
                  <span className="block text-muted">{shortDay(b.day)}</span>
                  <span className="font-semibold tabular-nums">{name(b.value)}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
      {/* Three dates along the bottom: the first, the middle and today. */}
      <div className="ml-11 mt-2 flex justify-between text-xs text-muted" aria-hidden>
        {[...new Set(marks)].map((i) => (
          <span key={i}>{bars[i] ? shortDay(bars[i].day, false) : ""}</span>
        ))}
      </div>
    </figure>
  );
}
