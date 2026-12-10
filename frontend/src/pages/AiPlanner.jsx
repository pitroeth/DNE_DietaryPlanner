// AI meal planner.
// Flow: user message -> POST /api/ai/plan (gateway -> ai-service -> tools) -> structured JSON -> rendered as editable suggestions.
// The user can edit the grams of each suggestion, discard it, or save it to My Plan (POST /api/plan/entries).
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, describeError } from "../services/api.js";
import { currentSunday, dayLabel, isValidIso, sundayOf } from "../utils/dates.js";
import { Empty, ErrorBox, Loading, PageHeader, Success } from "../components/Feedback.jsx";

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

function gramsProblem(text) {
  const n = Number(text);
  if (text === "" || !Number.isFinite(n) || n < 1 || n > 10000) return "Amount must be between 1 and 10000 grams.";
  return "";
}

// The AI returned numbers for item.grams. When the user edits the grams, scale everything to match.
function scaled(item, gramsText) {
  const n = Number(gramsText);
  const factor = item.grams > 0 && Number.isFinite(n) ? n / item.grams : 1;
  const round1 = (value) => Math.round(value * factor * 10) / 10;
  return { calories: Math.round(item.calories * factor), protein: round1(item.protein), fat: round1(item.fat), carbs: round1(item.carbs) };
}

// One suggested food. Details loads the real record from the food service so the AI's pick can be checked.
function SuggestionRow({ item, draft, onChange, onSave, onDiscard, onRestore, disabled }) {
  const [detail, setDetail] = useState(null);
  const [open, setOpen] = useState(false);
  const [detailError, setDetailError] = useState("");
  const { status } = draft;
  const nutrition = scaled(item, draft.grams);
  const problem = status === "pending" || status === "error" ? gramsProblem(draft.grams) : "";

  async function toggle() {
    if (open) return setOpen(false);
    setOpen(true);
    if (detail) return;
    try {
      setDetail(await api(`/foods/${item.foodId}`));
    } catch (err) {
      setDetailError(describeError(err, "Food details"));
    }
  }

  const editable = status === "pending" || status === "error";

  return (
    <>
      <tr className={status === "discarded" ? "discarded" : status === "saved" ? "saved" : undefined}>
        <td>
          {item.name}
          {item.note && <div className="ai-note">{item.note}</div>}
          {status === "saved" && <div className="row-status ok">Saved to My Plan</div>}
          {status === "error" && <div className="row-status bad" role="alert">{draft.error}</div>}
          {problem && editable && <div className="row-status bad">{problem}</div>}
        </td>
        <td className="num">
          {editable ? (
            <>
              <input
                className="grams-input"
                type="number"
                min="1"
                max="10000"
                step="any"
                value={draft.grams}
                aria-label={`Grams of ${item.name}`}
                aria-invalid={!!problem}
                onChange={(e) => onChange({ grams: e.target.value })}
              />{" "}
              g
            </>
          ) : (
            `${draft.grams} g`
          )}
        </td>
        <td className="num">{nutrition.calories}</td>
        <td className="num">{nutrition.protein}</td>
        <td className="num">{nutrition.fat}</td>
        <td className="num">{nutrition.carbs}</td>
        <td className="row-actions">
          {editable && (
            <>
              <button type="button" className="small" disabled={disabled || !!problem} onClick={onSave}>
                Save
              </button>
              <button type="button" className="secondary small" disabled={disabled} onClick={onDiscard}>
                Discard
              </button>
            </>
          )}
          {status === "saving" && <span className="ai-note">Saving...</span>}
          {status === "discarded" && (
            <button type="button" className="secondary small" onClick={onRestore}>
              Restore
            </button>
          )}
          {status !== "discarded" && (
            <button type="button" className="link-btn" onClick={toggle} aria-expanded={open}>
              {open ? "Hide" : "Details"}
            </button>
          )}
        </td>
      </tr>
      {open && (
        <tr className="detail-row">
          <td colSpan={7}>
            {detailError && <span className="ai-note">{detailError}</span>}
            {!detailError && !detail && <span className="ai-note">Loading...</span>}
            {detail && (
              <span className="ai-note">
                USDA food #{detail.foodId} - {detail.category}. Per 100 g: {detail.caloriesPer100g} kcal, {detail.proteinPer100g} g protein, {detail.fatPer100g} g fat,{" "}
                {detail.carbsPer100g} g carbs.
              </span>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

function DayCard({ date, meals, drafts, goal, busy, actions }) {
  let total = 0;
  for (const { meal, index } of meals) {
    meal.items.forEach((item, i) => {
      const draft = drafts[`${index}:${i}`];
      if (draft.status !== "discarded") total += scaled(item, draft.grams).calories;
    });
  }
  const over = goal && total > goal * 1.1;
  return (
    <section className="card" aria-label={dayLabel(date)}>
      <div className="day-head">
        <h2 className="day-title">{dayLabel(date)}</h2>
        <span className={over ? "day-total over" : "day-total"}>
          {total} kcal{goal ? ` of ${goal}` : ""}
        </span>
      </div>
      {meals.map(({ meal, index }) => (
        <div className="meal" key={index}>
          <h3>{meal.mealType}</h3>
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
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {meal.items.map((item, i) => {
                  const key = `${index}:${i}`;
                  return (
                    <SuggestionRow
                      key={key}
                      item={item}
                      draft={drafts[key]}
                      disabled={busy}
                      onChange={(patch) => actions.update(key, patch)}
                      onSave={() => actions.save(key, meal, item)}
                      onDiscard={() => actions.update(key, { status: "discarded" })}
                      onRestore={() => actions.update(key, { status: "pending", error: "" })}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </section>
  );
}

export default function AiPlanner() {
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState("");
  const [weekStart, setWeekStart] = useState(currentSunday());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [savingAll, setSavingAll] = useState(false);
  const [notice, setNotice] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    const text = message.trim();
    if (!text) return setMessageError("Tell the AI what you want to plan.");
    if (!isValidIso(weekStart)) return setMessageError("Choose a valid week start date.");
    setMessageError("");
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const data = await api("/ai/plan", "POST", { message: text, weekStart: sundayOf(weekStart) });
      const next = {};
      data.meals.forEach((meal, mi) => meal.items.forEach((item, ii) => (next[`${mi}:${ii}`] = { grams: String(item.grams), status: "pending", error: "" })));
      setDrafts(next);
      setPlan(data);
    } catch (err) {
      setPlan(null);
      setError(describeError(err, "The AI planner"));
    } finally {
      setLoading(false);
    }
  }

  function update(key, patch) {
    setNotice("");
    setDrafts((current) => ({ ...current, [key]: { ...current[key], ...patch } }));
  }

  // Saves one suggestion as a plan entry. Returns true when it worked.
  async function save(key, meal, item) {
    const problem = gramsProblem(drafts[key].grams);
    if (problem) {
      update(key, { status: "error", error: problem });
      return false;
    }
    update(key, { status: "saving", error: "" });
    try {
      await api("/plan/entries", "POST", { foodId: item.foodId, date: meal.date, grams: Number(drafts[key].grams) });
      update(key, { status: "saved" });
      return true;
    } catch (err) {
      update(key, { status: "error", error: describeError(err, "Your meal plan") });
      return false;
    }
  }

  async function saveAll() {
    setSavingAll(true);
    setNotice("");
    let saved = 0;
    let failed = 0;
    for (const [mi, meal] of plan.meals.entries()) {
      for (const [ii, item] of meal.items.entries()) {
        const key = `${mi}:${ii}`;
        const status = drafts[key].status;
        if (status !== "pending" && status !== "error") continue;
        if (await save(key, meal, item)) saved++;
        else failed++;
      }
    }
    setSavingAll(false);
    setNotice(failed === 0 ? `Saved ${saved} item${saved !== 1 ? "s" : ""} to My Plan.` : `Saved ${saved}, ${failed} could not be saved. See the rows marked in red.`);
  }

  function discardAll() {
    setNotice("");
    setDrafts((current) => Object.fromEntries(Object.entries(current).map(([key, d]) => [key, d.status === "pending" || d.status === "error" ? { ...d, status: "discarded" } : d])));
  }

  const counts = { open: 0, saved: 0, discarded: 0 };
  for (const d of Object.values(drafts)) {
    if (d.status === "saved") counts.saved++;
    else if (d.status === "discarded") counts.discarded++;
    else counts.open++;
  }

  // Group meals by day for display, remembering each meal's index so drafts can be found again
  const days = [];
  if (plan) {
    plan.meals.forEach((meal, index) => {
      let day = days.find((d) => d.date === meal.date);
      if (!day) {
        day = { date: meal.date, meals: [] };
        days.push(day);
      }
      day.meals.push({ meal, index });
    });
    days.sort((a, b) => a.date.localeCompare(b.date));
  }

  return (
    <>
      <PageHeader title="AI Meal Planner" intro="Describe what you want and the AI suggests meals using real foods from the database. Review them, then save the ones you like." />

      <form className="ai-form card" onSubmit={handleSubmit} noValidate>
        <label htmlFor="ai-message">What should the AI plan?</label>
        <textarea
          id="ai-message"
          rows={3}
          maxLength={MESSAGE_LIMIT}
          placeholder="e.g. Plan three vegetarian dinners this week under my calorie goal"
          value={message}
          aria-invalid={!!messageError}
          aria-describedby={messageError ? "ai-message-error" : undefined}
          onChange={(e) => setMessage(e.target.value)}
        />
        {messageError && (
          <p className="field-error" id="ai-message-error" role="alert">
            {messageError}
          </p>
        )}
        <div className="ai-form-row">
          <div className="chips" aria-label="Example requests">
            {EXAMPLES.map((example) => (
              <button type="button" className="chip" key={example} onClick={() => setMessage(example)} disabled={loading}>
                {example}
              </button>
            ))}
          </div>
          <span className="meta-small" aria-live="off">
            {message.length}/{MESSAGE_LIMIT}
          </span>
        </div>
        <div className="ai-form-row">
          <label className="week-label">
            Week starting
            <input type="date" value={weekStart} onChange={(e) => setWeekStart(e.target.value)} />
          </label>
          <button type="submit" disabled={loading}>
            {loading ? "Planning..." : "Plan my meals"}
          </button>
        </div>
      </form>

      <ErrorBox message={error} />
      {loading && <Loading label="The AI is looking up foods and building your plan. This can take a few seconds." />}

      {plan && !loading && (
        <div className="ai-result">
          <div className="ai-banner">
            <span className="ai-badge">AI-generated</span>
            {plan.mode === "mock" && <span className="ai-badge mock">Sample mode</span>}
            <span className="ai-banner-text">Suggestions only. Foods come from the nutrition database. Check the details before you rely on them.</span>
          </div>

          <p className="ai-summary">{plan.summary}</p>

          {(plan.warnings ?? []).length > 0 && (
            <ul className="ai-warnings" aria-label="Warnings">
              {plan.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}

          {days.length === 0 && <Empty>The AI did not add any meals for this request. Try describing the meals and days you want.</Empty>}

          {days.length > 0 && (
            <div className="bulk-bar">
              <span className="meta-small">
                {counts.open} to review, {counts.saved} saved, {counts.discarded} discarded
              </span>
              <div className="bulk-actions">
                <button type="button" disabled={savingAll || counts.open === 0} onClick={saveAll}>
                  {savingAll ? "Saving..." : "Save all to My Plan"}
                </button>
                <button type="button" className="secondary" disabled={savingAll || counts.open === 0} onClick={discardAll}>
                  Discard all
                </button>
              </div>
            </div>
          )}

          <Success message={notice} />
          {counts.saved > 0 && (
            <p className="meta-small">
              Saved items are in <Link to="/plan">My Plan</Link>.
            </p>
          )}

          <div className="results">
            {days.map((day) => (
              <DayCard key={day.date} date={day.date} meals={day.meals} drafts={drafts} goal={plan.calorieGoal} busy={savingAll} actions={{ update, save }} />
            ))}
          </div>

          <section className="how" aria-labelledby="tools-heading">
            <h2 id="tools-heading">Tools used</h2>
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
            <p className="meta-small">The AI chose the foods and amounts. Names and nutrition are calculated from the food database records, not written by the AI.</p>
          </section>
        </div>
      )}
    </>
  );
}
