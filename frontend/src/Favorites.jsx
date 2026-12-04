// Saved foods: list, remove, or add to the weekly plan.
import { useEffect, useState } from "react";
import { api } from "./api.js";
import FoodActions from "./FoodActions.jsx";

export default function Favorites() {
  const [favorites, setFavorites] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/favorites")
      .then((data) => setFavorites(data.results))
      .catch((err) => setError(err.message));
  }, []);

  async function remove(foodId) {
    setError("");
    try {
      await api(`/favorites/${foodId}`, "DELETE");
      setFavorites((list) => list.filter((food) => food.foodId !== foodId));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section>
      {error && <div className="error">{error}</div>}
      {!favorites && !error && <p className="meta">Loading...</p>}
      {favorites?.length === 0 && <p className="empty">No favorites yet. Save foods from Search.</p>}
      <div className="results">
        {favorites?.map((food) => (
          <div className="card" key={food.foodId}>
            <div className="day-head">
              <h3>{food.name}</h3>
              <button type="button" className="link-btn" onClick={() => remove(food.foodId)}>Remove</button>
            </div>
            <p className="serving">{food.caloriesPer100g} kcal per 100 g</p>
            <FoodActions foodId={food.foodId} />
          </div>
        ))}
      </div>
    </section>
  );
}
