// Calorie goal, diet type and excluded foods. The AI planner reads these.  GET/PUT /api/preferences
import { useCallback, useEffect, useState } from "react";
import { api, describeError } from "../services/api.js";
import { ErrorBox, FieldError, Loading, PageHeader, Success } from "../components/Feedback.jsx";

const DIETS = ["none", "vegetarian", "vegan", "high-protein"];
const MAX_EXCLUSIONS = 10;
const MAX_EXCLUSION_LENGTH = 40;

const toForm = (p) => ({ calorieGoal: String(p.calorieGoal), dietType: p.dietType, exclusions: p.exclusions.join(", ") });
const splitList = (text) => text.split(",").map((item) => item.trim()).filter(Boolean);

function validate(form) {
  const errors = {};
  const goal = Number(form.calorieGoal);
  if (form.calorieGoal.trim() === "") errors.calorieGoal = "Enter a daily calorie goal.";
  else if (!Number.isInteger(goal) || goal < 500 || goal > 10000) errors.calorieGoal = "Calorie goal must be a whole number from 500 to 10000.";
  const items = splitList(form.exclusions);
  if (items.length > MAX_EXCLUSIONS) errors.exclusions = `List at most ${MAX_EXCLUSIONS} foods.`;
  else if (items.some((item) => item.length > MAX_EXCLUSION_LENGTH)) errors.exclusions = `Each food must be ${MAX_EXCLUSION_LENGTH} characters or fewer.`;
  return errors;
}

export default function Preferences() {
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setError("");
    api("/preferences")
      .then((data) => setForm(toForm(data)))
      .catch((err) => setError(describeError(err, "Preferences")));
  }, []);

  useEffect(load, [load]);

  function change(field, value) {
    setSaved(false);
    setForm({ ...form, [field]: value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaved(false);
    setError("");
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      const data = await api("/preferences", "PUT", {
        calorieGoal: Number(form.calorieGoal),
        dietType: form.dietType,
        exclusions: splitList(form.exclusions),
      });
      setForm(toForm(data));
      setSaved(true);
    } catch (err) {
      setError(describeError(err, "Preferences"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Preferences" intro="Your calorie goal and diet. The AI planner uses these when it suggests meals." />
      {!form && !error && <Loading label="Loading your preferences..." />}
      {!form && error && <ErrorBox message={error} onRetry={load} />}
      {form && (
        <form className="ai-form card" onSubmit={handleSubmit} noValidate>
          <label htmlFor="goal">Daily calorie goal (kcal)</label>
          <input id="goal" type="number" inputMode="numeric" min="500" max="10000" step="1" value={form.calorieGoal} aria-invalid={!!errors.calorieGoal} aria-describedby={errors.calorieGoal ? "goal-error" : undefined} onChange={(e) => change("calorieGoal", e.target.value)} />
          <FieldError id="goal-error" message={errors.calorieGoal} />

          <label htmlFor="diet">Diet type</label>
          <select id="diet" value={form.dietType} onChange={(e) => change("dietType", e.target.value)}>
            {DIETS.map((diet) => (
              <option key={diet}>{diet}</option>
            ))}
          </select>

          <label htmlFor="exclusions">Foods to exclude (separate with commas)</label>
          <input id="exclusions" value={form.exclusions} placeholder="e.g. peanuts, shrimp" aria-invalid={!!errors.exclusions} aria-describedby={errors.exclusions ? "exclusions-error" : undefined} onChange={(e) => change("exclusions", e.target.value)} />
          <FieldError id="exclusions-error" message={errors.exclusions} />

          <button type="submit" disabled={saving}>{saving ? "Saving..." : "Save preferences"}</button>
          <Success message={saved ? "Preferences saved." : ""} />
          <ErrorBox message={error} />
        </form>
      )}
    </>
  );
}
