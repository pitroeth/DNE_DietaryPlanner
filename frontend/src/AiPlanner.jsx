// AI meal planner tab.
// Flow: User -> POST /api/ai/plan (gateway) -> ai-service -> tools -> structured JSON -> rendered as cards and tables below.
import { useState } from "react";

const EXAMPLES = [
  "Plan three healthy dinners this week",
  "Plan high-protein lunches for Monday to Wednesday",
  "Plan vegetarian dinners under my calorie goal",
];

const TOOL_LABELS = {
  search_foods: "Searched the food database",
  get_recommendations: "Looked up recommended foods",
  get_food: "Loaded food details",
  get_preferences: "Read your saved calorie goal and diet",
};

const MESSAGE_LIMIT = 500;

// The Sunday that starts the current week, as YYYY-MM-DD (local time)
function currentSunday() {
  return sundayOf(toIso(new Date()));
}

function toIso(date) {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

function sundayOf(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() - date.getDay());
  return toIso(date);
}

function dayLabel(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
}

function friendlyError(status, data, retryAfter) {
  if (status === 429) {
    const wait = retryAfter ? ` Try again in about ${retryAfter} seconds.` : " Please wait a moment and try again.";
    return "The AI is busy right now." + wait;
  }
  if (status === 502 || status === 503) {
    return (data && data.error) || "The AI planner is unavailable right now. Search and the rest of the app still work.";
  }
  return (data && data.error) || `Request failed (${status})`;
}

// One food row. "Details" loads the real record from the food service, so the AI's pick can be checked.
function FoodRow({ item }) {
  const [detail, setDetail] = useState(null);
  const [open, setOpen] = useState(false);
  const [detailError, setDetailError] = useState("");

  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (detail) return;
    try {
      const res = await fetch(`/api/foods/${item.foodId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load this food.");
      setDetail(data);
    } catch (err) {
      setDetailError(err instanceof TypeError ? "Cannot reach the server." : err.message);
    }
  }

  return (
    <>
      <tr>
        <td>
          {item.name}
          {item.note && <div className="ai-note">{item.note}</div>}
        </td>
        <td className="num">{item.grams} g</td>
        <td className="num">{item.calories}</td>
        <td className="num">{item.protein}</td>
        <td className="num">{item.fat}</td>
        <td className="num">{item.carbs}</td>
        <td>
          <button type="button" className="link-btn" onClick={toggle} aria-expanded={open}>
            {open ? "Hide" : "Details"}
          </button>
        </td>
      </tr>
      {open && (
        <tr className="detail-row">
          <td colSpan={7}>
            {detailError && <span className="ai-note">{detailError}</span>}
            {!detailError && !detail && <span className="ai-note">Loading...</span>}
            {detail && (
              <span className="ai-note">
                USDA food #{detail.foodId} - {detail.category}. Per 100 g: {detail.caloriesPer100g} kcal, {detail.proteinPer100g} g protein,{" "}
                {detail.fatPer100g} g fat, {detail.carbsPer100g} g carbs.
              </span>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

function DayCard({ date, meals, total, goal }) {
  const over = goal && total > goal * 1.1;
  return (
    <div className="card">
      <div className="day-head">
        <h3>{dayLabel(date)}</h3>
        <span className={over ? "day-total over" : "day-total"}>
          {total} kcal{goal ? ` of ${goal}` : ""}
        </span>
      </div>
      {meals.map((meal, i) => (
        <div className="meal" key={i}>
          <h4>{meal.mealType}</h4>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Food</th>
                  <th className="num">Amount</th>
                  <th className="num">kcal</th>
                  <th className="num">Protein</th>
                  <th className="num">Fat</th>
                  <th className="num">Carbs</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {meal.items.map((item) => (
                  <FoodRow key={item.foodId} item={item} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function AiPlanner() {
  const [message, setMessage] = useState("");
  const [weekStart, setWeekStart] = useState(currentSunday());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    const text = message.trim();
    if (!text) {
      setError("Tell the AI what you want to plan.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/ai/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, weekStart: sundayOf(weekStart) }),
      });
      let data = null;
      try {
        data = await res.json();
      } catch (err) {
        // not JSON, handled below
      }
      if (!res.ok) throw new Error(friendlyError(res.status, data, res.headers.get("Retry-After")));
      setPlan(data);
    } catch (err) {
      setPlan(null);
      setError(err instanceof TypeError ? "Cannot reach the server. Make sure the backend is running." : err.message);
    } finally {
      setLoading(false);
    }
  }

  // Group meals by day for display
  const days = [];
  if (plan) {
    for (const meal of plan.meals) {
      let day = days.find((d) => d.date === meal.date);
      if (!day) {
        day = { date: meal.date, meals: [] };
        days.push(day);
      }
      day.meals.push(meal);
    }
  }

  return (
    <section>
      <form className="ai-form" onSubmit={handleSubmit}>
        <label htmlFor="ai-message">What should the AI plan?</label>
        <textarea
          id="ai-message"
          rows={3}
          maxLength={MESSAGE_LIMIT}
          placeholder="e.g. Plan three vegetarian dinners this week under my calorie goal"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <div className="ai-form-row">
          <div className="chips">
            {EXAMPLES.map((example) => (
              <button type="button" className="chip" key={example} onClick={() => setMessage(example)} disabled={loading}>
                {example}
              </button>
            ))}
          </div>
          <span className="meta-small">
            {message.length}/{MESSAGE_LIMIT}
          </span>
        </div>
        <div className="ai-form-row">
          <label className="week-label">
            Week starting
            <input type="date" value={weekStart} onChange={(e) => setWeekStart(e.target.value || currentSunday())} />
          </label>
          <button type="submit" disabled={loading}>
            {loading ? "Planning..." : "Plan my meals"}
          </button>
        </div>
      </form>

      {error && <div className="error">{error}</div>}
      {loading && <p className="meta">The AI is looking up foods and building your plan. This can take a few seconds.</p>}

      {plan && !loading && (
        <div className="ai-result">
          <div className="ai-banner">
            <span className="ai-badge">AI-generated</span>
            {plan.mode === "mock" && <span className="ai-badge mock">Sample mode</span>}
            <span className="ai-banner-text">Foods come from the nutrition database. Check the details before you rely on them.</span>
          </div>

          <p className="ai-summary">{plan.summary}</p>

          {plan.warnings.length > 0 && (
            <ul className="ai-warnings">
              {plan.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}

          {days.length === 0 && <p className="empty">The AI did not add any meals for this request.</p>}

          <div className="results">
            {days.map((day) => {
              const total = plan.dailyTotals.find((t) => t.date === day.date)?.calories ?? 0;
              return <DayCard key={day.date} date={day.date} meals={day.meals} total={total} goal={plan.calorieGoal} />;
            })}
          </div>

          <details className="how">
            <summary>How this answer was produced</summary>
            {plan.toolsUsed.length === 0 ? (
              <p>The AI did not need to use any tools.</p>
            ) : (
              <ul>
                {plan.toolsUsed.map((tool) => (
                  <li key={tool}>
                    <code>{tool}</code> - {TOOL_LABELS[tool] || "Used a tool"}
                  </li>
                ))}
              </ul>
            )}
            <p className="meta-small">
              The AI chose the foods and amounts. Names and calories are calculated from the food database records, not written by the AI.
            </p>
          </details>
        </div>
      )}
    </section>
  );
}
