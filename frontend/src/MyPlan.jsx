// Weekly planner: read, edit and delete entries. Entries are created from Search or Favorites.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, parseIso, sundayOf, toIso } from "./api.js";

function EntryRow({ entry, onChanged, onError }) {
  const [date, setDate] = useState(entry.date);
  const [grams, setGrams] = useState(String(entry.grams));
  const [busy, setBusy] = useState(false);
  const changed = date !== entry.date || Number(grams) !== entry.grams;

  async function send(method, body) {
    setBusy(true);
    onError("");
    try {
      await api(`/plan/entries/${entry.entryId}`, method, body);
      await onChanged();
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="entry">
      <div>
        <strong>{entry.name}</strong>
        <div className="meta-small">{entry.calories} kcal</div>
      </div>
      <form className="actions" onSubmit={(e) => { e.preventDefault(); send("PUT", { date, grams: Number(grams) }); }}>
        <input type="date" aria-label={`Date for ${entry.name}`} required value={date} onChange={(e) => setDate(e.target.value)} />
        <input type="number" aria-label={`Grams of ${entry.name}`} required min="1" max="10000" step="any" value={grams} onChange={(e) => setGrams(e.target.value)} />
        <span>g</span>
        <button type="submit" disabled={busy || !changed}>Save</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => send("DELETE")}>Delete</button>
      </form>
    </li>
  );
}

export default function MyPlan() {
  const [weekStart, setWeekStart] = useState(sundayOf(toIso(new Date())));
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [plan, summary] = await Promise.all([
      api(`/plan?weekStart=${weekStart}`),
      api(`/plan/summary?weekStart=${weekStart}`),
    ]);
    setData({ entries: plan.entries, summary });
  }, [weekStart]);

  useEffect(() => {
    setData(null);
    setError("");
    load().catch((err) => setError(err.message));
  }, [load]);

  return (
    <section>
      <label className="week-label">
        Week of
        <input type="date" value={weekStart} onChange={(e) => e.target.value && setWeekStart(sundayOf(e.target.value))} />
      </label>
      {error && <div className="error">{error}</div>}
      {!data && !error && <p className="meta">Loading...</p>}
      {data && (
        <>
          <p className="meta">
            {data.summary.totalCalorieIntake} of {data.summary.weeklyGoal} kcal this week
          </p>
          {data.entries.length === 0 && (
            <p className="empty">
              Nothing planned yet. Add foods from <Link to="/">Search</Link> or <Link to="/favorites">Favorites</Link>.
            </p>
          )}
          <div className="results">
            {Object.entries(data.summary.dailyTotals).map(([date, total]) => {
              const entries = data.entries.filter((entry) => entry.date === date);
              if (entries.length === 0) return null;
              return (
                <div className="card" key={date}>
                  <div className="day-head">
                    <h3>{parseIso(date).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</h3>
                    <span className={total > data.summary.calorieGoalPerDay * 1.1 ? "day-total over" : "day-total"}>
                      {total} of {data.summary.calorieGoalPerDay} kcal
                    </span>
                  </div>
                  <ul className="entries">
                    {entries.map((entry) => (
                      <EntryRow key={`${entry.entryId}-${entry.date}-${entry.grams}`} entry={entry} onChanged={load} onError={setError} />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
