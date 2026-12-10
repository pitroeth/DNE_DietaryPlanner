// Weekly planner: view the week, edit (date / grams) and delete entries.
// Entries are created from Search, Favorites or by saving AI suggestions.
// GET /api/plan, GET /api/plan/summary, PUT /api/plan/entries/:id, DELETE /api/plan/entries/:id
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, describeError } from "../services/api.js";
import { addDays, dayLabel, isValidIso, sundayOf, currentSunday } from "../utils/dates.js";
import { Empty, ErrorBox, FieldError, Loading, PageHeader, Success } from "../components/Feedback.jsx";

function EntryRow({ entry, onChanged, onNotice, onError }) {
  const [date, setDate] = useState(entry.date);
  const [grams, setGrams] = useState(String(entry.grams));
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState("");
  const changed = date !== entry.date || Number(grams) !== entry.grams;
  const errorId = `entry-${entry.entryId}-error`;

  async function send(method, body, success) {
    setBusy(true);
    onError("");
    onNotice("");
    try {
      await api(`/plan/entries/${entry.entryId}`, method, body);
      await onChanged();
      onNotice(success);
    } catch (err) {
      onError(describeError(err, "Your meal plan"));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  function save(e) {
    e.preventDefault();
    const amount = Number(grams);
    if (!isValidIso(date)) return setProblem("Choose a valid date.");
    if (grams === "" || !Number.isFinite(amount) || amount < 1 || amount > 10000) {
      return setProblem("Amount must be between 1 and 10000 grams.");
    }
    setProblem("");
    send("PUT", { date, grams: amount }, `Updated ${entry.name}.`);
  }

  return (
    <li className="entry">
      <div>
        <strong>{entry.name}</strong>
        <div className="meta-small">{entry.calories} kcal</div>
      </div>
      <form className="actions" onSubmit={save} noValidate>
        <input type="date" aria-label={`Date for ${entry.name}`} aria-invalid={!!problem} aria-describedby={problem ? errorId : undefined} value={date} onChange={(e) => setDate(e.target.value)} />
        <input type="number" aria-label={`Grams of ${entry.name}`} aria-invalid={!!problem} aria-describedby={problem ? errorId : undefined} min="1" max="10000" step="any" value={grams} onChange={(e) => setGrams(e.target.value)} />
        <span aria-hidden="true">g</span>
        <button type="submit" disabled={busy || !changed}>Save</button>
        {!confirming && (
          <button type="button" className="secondary" disabled={busy} onClick={() => setConfirming(true)}>
            Delete
          </button>
        )}
        {confirming && (
          <>
            <button type="button" className="danger" disabled={busy} onClick={() => send("DELETE", undefined, `Removed ${entry.name} from your plan.`)}>
              Confirm delete
            </button>
            <button type="button" className="secondary" disabled={busy} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </>
        )}
      </form>
      <FieldError id={errorId} message={problem} />
    </li>
  );
}

export default function MyPlan() {
  const [weekStart, setWeekStart] = useState(currentSunday());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const [plan, summary] = await Promise.all([api(`/plan?weekStart=${weekStart}`), api(`/plan/summary?weekStart=${weekStart}`)]);
    setData({ entries: plan.entries, summary });
  }, [weekStart]);

  const reload = useCallback(() => {
    setLoading(true);
    setError("");
    load()
      .catch((err) => setError(describeError(err, "Your meal plan")))
      .finally(() => setLoading(false));
  }, [load]);

  useEffect(() => {
    setData(null);
    setNotice("");
    reload();
  }, [reload]);

  const summary = data?.summary;
  const pct = summary ? Math.min(100, Math.round((summary.totalCalorieIntake / summary.weeklyGoal) * 100)) : 0;

  return (
    <>
      <PageHeader title="My Plan" intro="Your meals for the week. Change the amount or day of an entry, or remove it." />

      <div className="week-nav">
        <button type="button" className="secondary" onClick={() => setWeekStart(addDays(weekStart, -7))}>
          Previous week
        </button>
        <label className="week-label">
          Week of
          <input type="date" value={weekStart} onChange={(e) => isValidIso(e.target.value) && setWeekStart(sundayOf(e.target.value))} />
        </label>
        <button type="button" className="secondary" onClick={() => setWeekStart(addDays(weekStart, 7))}>
          Next week
        </button>
      </div>

      <ErrorBox message={error} onRetry={reload} />
      <Success message={notice} />
      {loading && !data && <Loading label="Loading your plan..." />}

      {data && (
        <>
          <div className="summary">
            <p className="meta">
              <strong>{summary.totalCalorieIntake}</strong> of {summary.weeklyGoal} kcal planned this week
            </p>
            <progress max="100" value={pct} aria-label="Share of the weekly calorie goal planned">{pct}%</progress>
          </div>

          {data.entries.length === 0 && (
            <Empty>
              Nothing planned this week yet. Add foods from <Link to="/">Search</Link> or <Link to="/favorites">Favorites</Link>, or let the{" "}
              <Link to="/ai">AI Planner</Link> suggest meals.
            </Empty>
          )}

          <div className="results">
            {Object.entries(summary.dailyTotals).map(([date, total]) => {
              const entries = data.entries.filter((entry) => entry.date === date);
              if (entries.length === 0) return null;
              return (
                <section className="card" key={date} aria-label={dayLabel(date)}>
                  <div className="day-head">
                    <h2 className="day-title">{dayLabel(date)}</h2>
                    <span className={total > summary.calorieGoalPerDay * 1.1 ? "day-total over" : "day-total"}>
                      {total} of {summary.calorieGoalPerDay} kcal
                    </span>
                  </div>
                  <ul className="entries">
                    {entries.map((entry) => (
                      <EntryRow key={`${entry.entryId}-${entry.date}-${entry.grams}`} entry={entry} onChanged={load} onNotice={setNotice} onError={setError} />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
