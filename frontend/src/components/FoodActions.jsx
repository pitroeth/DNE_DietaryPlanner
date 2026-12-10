// "Add to plan" and "Favorite" controls shown on a food card.
// Creates a plan entry (POST /plan/entries) or a favorite (POST /favorites) through the gateway.
import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { api, describeError } from "../services/api.js";
import { toIso, isValidIso } from "../utils/dates.js";
import { FieldError } from "./Feedback.jsx";

export default function FoodActions({ foodId, name }) {
  const [date, setDate] = useState(toIso(new Date()));
  const [grams, setGrams] = useState("100");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [status, setStatus] = useState({ text: "", failed: false, link: null });
  const errorId = `${useId()}-error`;

  async function run(path, body, success, link, feature) {
    setBusy(true);
    setStatus({ text: "", failed: false, link: null });
    try {
      await api(path, "POST", body);
      setStatus({ text: success, failed: false, link });
    } catch (err) {
      setStatus({ text: describeError(err, feature), failed: true, link: null });
    } finally {
      setBusy(false);
    }
  }

  function addToPlan(e) {
    e.preventDefault();
    const amount = Number(grams);
    if (!isValidIso(date)) return setProblem("Choose a valid date.");
    if (grams === "" || !Number.isFinite(amount) || amount < 1 || amount > 10000) {
      return setProblem("Amount must be between 1 and 10000 grams.");
    }
    setProblem("");
    run("/plan/entries", { foodId, date, grams: amount }, `Added to your plan for ${date}.`, { to: "/plan", label: "View plan" }, "Your meal plan");
  }

  return (
    <>
      <form className="actions" onSubmit={addToPlan} noValidate>
        <input type="date" aria-label={`Date for ${name || "food"}`} aria-invalid={!!problem} aria-describedby={problem ? errorId : undefined} value={date} onChange={(e) => setDate(e.target.value)} />
        <input type="number" aria-label={`Grams of ${name || "food"}`} aria-invalid={!!problem} aria-describedby={problem ? errorId : undefined} min="1" max="10000" step="any" value={grams} onChange={(e) => setGrams(e.target.value)} />
        <span aria-hidden="true">g</span>
        <button type="submit" disabled={busy}>Add to plan</button>
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() => run("/favorites", { foodId }, "Saved to favorites.", { to: "/favorites", label: "View favorites" }, "Favorites")}
        >
          Favorite
        </button>
      </form>
      <FieldError id={errorId} message={problem} />
      {status.text && (
        <p role={status.failed ? "alert" : "status"} className={status.failed ? "error" : "success"}>
          {status.text} {status.link && <Link to={status.link.to}>{status.link.label}</Link>}
        </p>
      )}
    </>
  );
}
