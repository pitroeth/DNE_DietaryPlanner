// Calorie goal, diet type and excluded foods. The AI planner reads these.
import { useEffect, useState } from "react";
import { api } from "./api.js";

const DIETS = ["none", "vegetarian", "vegan", "high-protein"];

export default function Preferences() {
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const toForm = (p) => ({ calorieGoal: String(p.calorieGoal), dietType: p.dietType, exclusions: p.exclusions.join(", ") });

  useEffect(() => {
    api("/preferences")
      .then((data) => setForm(toForm(data)))
      .catch((err) => setError(err.message));
  }, []);

  function change(field, value) {
    setSaved(false);
    setForm({ ...form, [field]: value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSaved(false);
    try {
      const data = await api("/preferences", "PUT", {
        calorieGoal: Number(form.calorieGoal),
        dietType: form.dietType,
        exclusions: form.exclusions.split(",").map((item) => item.trim()).filter(Boolean),
      });
      setForm(toForm(data));
      setSaved(true);
    } catch (err) {
      setError(err.message);
    }
  }

  if (!form) return error ? <div className="error">{error}</div> : <p className="meta">Loading...</p>;

  return (
    <form className="ai-form card" onSubmit={handleSubmit}>
      <label htmlFor="goal">Daily calorie goal</label>
      <input id="goal" type="number" required min="500" max="10000" step="1" value={form.calorieGoal} onChange={(e) => change("calorieGoal", e.target.value)} />
      <label htmlFor="diet">Diet type</label>
      <select id="diet" value={form.dietType} onChange={(e) => change("dietType", e.target.value)}>
        {DIETS.map((diet) => <option key={diet}>{diet}</option>)}
      </select>
      <label htmlFor="exclusions">Foods to exclude (separate with commas)</label>
      <input id="exclusions" value={form.exclusions} onChange={(e) => change("exclusions", e.target.value)} />
      <button type="submit">Save preferences</button>
      {saved && <p role="status" className="meta-small">Preferences saved.</p>}
      {error && <div className="error">{error}</div>}
    </form>
  );
}
