// One food with its nutrition per 100 g and the add / favorite controls.
// "Details" opens the food, which also records it as recently viewed (POST /api/foods/recent).
import { useState } from "react";
import { api } from "../services/api.js";
import FoodActions from "./FoodActions.jsx";

export default function FoodCard({ food, compact = false, onViewed }) {
  const [open, setOpen] = useState(false);
  const [viewNote, setViewNote] = useState("");

  async function toggle() {
    if (open) return setOpen(false);
    setOpen(true);
    setViewNote("");
    try {
      const viewed = await api("/foods/recent", "POST", { foodId: food.foodId });
      onViewed?.(viewed);
    } catch {
      setViewNote("Could not add this food to your recently viewed list.");
    }
  }

  return (
    <article className="card">
      <div className="day-head">
        <h3>{food.name}</h3>
        <button type="button" className="link-btn" onClick={toggle} aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} details for ${food.name}`}>
          {open ? "Hide details" : "Details"}
        </button>
      </div>
      {food.category && <p className="category">{food.category}</p>}
      {compact ? (
        <p className="serving">{food.caloriesPer100g} kcal per 100 g</p>
      ) : (
        <>
          <p className="serving">Per 100 g</p>
          <div className="macros">
            <div><strong>{food.caloriesPer100g}</strong><span>kcal</span></div>
            <div><strong>{food.proteinPer100g}g</strong><span>protein</span></div>
            <div><strong>{food.fatPer100g}g</strong><span>fat</span></div>
            <div><strong>{food.carbsPer100g}g</strong><span>carbs</span></div>
          </div>
        </>
      )}
      {open && (
        <div className="food-details">
          {compact && (
            <p className="meta-small">
              Per 100 g: {food.proteinPer100g} g protein, {food.fatPer100g} g fat, {food.carbsPer100g} g carbs.
            </p>
          )}
          <p className="meta-small">
            USDA food #{food.foodId}
            {food.dataType ? ` (${food.dataType})` : ""}.{" "}
            {food.dietTags?.length > 0 ? `Fits: ${food.dietTags.join(", ")}.` : "No diet tags."}
          </p>
          {viewNote && <p className="meta-small">{viewNote}</p>}
        </div>
      )}
      <FoodActions foodId={food.foodId} name={food.name} />
    </article>
  );
}
