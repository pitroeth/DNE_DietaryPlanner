// "Save to favorites" and "Add to plan" controls shown on a food card.
import { useState } from "react";
import { api, toIso } from "./api.js";

export default function FoodActions({ foodId }) {
  const [date, setDate] = useState(toIso(new Date()));
  const [grams, setGrams] = useState("100");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ text: "", failed: false });

  async function run(path, body, success) {
    setBusy(true);
    setStatus({ text: "", failed: false });
    try {
      await api(path, "POST", body);
      setStatus({ text: success, failed: false });
    } catch (err) {
      setStatus({ text: err.message, failed: true });
    } finally {
      setBusy(false);
    }
  }

  function addToPlan(e) {
    e.preventDefault();
    run("/plan/entries", { foodId, date, grams: Number(grams) }, `Added to your plan for ${date}.`);
  }

  return (
    <>
      <form className="actions" onSubmit={addToPlan}>
        <input type="date" aria-label="Date" required value={date} onChange={(e) => setDate(e.target.value)} />
        <input type="number" aria-label="Grams" required min="1" max="10000" step="any" value={grams} onChange={(e) => setGrams(e.target.value)} />
        <span>g</span>
        <button type="submit" disabled={busy}>Add to plan</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => run("/favorites", { foodId }, "Saved to favorites.")}>
          Favorite
        </button>
      </form>
      {status.text && <p role="status" className={status.failed ? "error" : "meta-small"}>{status.text}</p>}
    </>
  );
}
