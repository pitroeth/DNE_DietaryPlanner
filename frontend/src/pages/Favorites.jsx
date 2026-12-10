// Saved foods: list, remove, or add to the weekly plan.  GET /api/favorites, DELETE /api/favorites/:foodId
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, describeError } from "../services/api.js";
import FoodActions from "../components/FoodActions.jsx";
import { Empty, ErrorBox, Loading, PageHeader, Success } from "../components/Feedback.jsx";

export default function Favorites() {
  const [favorites, setFavorites] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [removing, setRemoving] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    api("/favorites")
      .then((data) => setFavorites(data.results))
      .catch((err) => setError(describeError(err, "Favorites")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  async function remove(food) {
    setError("");
    setNotice("");
    setRemoving(food.foodId);
    try {
      await api(`/favorites/${food.foodId}`, "DELETE");
      setFavorites((list) => list.filter((item) => item.foodId !== food.foodId));
      setNotice(`Removed ${food.name} from your favorites.`);
    } catch (err) {
      setError(describeError(err, "Favorites"));
    } finally {
      setRemoving(null);
    }
  }

  return (
    <>
      <PageHeader title="Favorites" intro="Foods you saved. Add them to your plan in one step." />
      <ErrorBox message={error} onRetry={favorites ? undefined : load} />
      <Success message={notice} />
      {loading && !favorites && <Loading label="Loading your favorites..." />}
      {favorites?.length === 0 && (
        <Empty>
          No favorites yet. Find foods on the <Link to="/">Search</Link> page and press Favorite.
        </Empty>
      )}
      <div className="results">
        {favorites?.map((food) => (
          <article className="card" key={food.foodId}>
            <div className="day-head">
              <h3>{food.name}</h3>
              <button type="button" className="link-btn" disabled={removing === food.foodId} onClick={() => remove(food)} aria-label={`Remove ${food.name} from favorites`}>
                {removing === food.foodId ? "Removing..." : "Remove"}
              </button>
            </div>
            <p className="serving">{food.caloriesPer100g} kcal per 100 g</p>
            <FoodActions foodId={food.foodId} name={food.name} />
          </article>
        ))}
      </div>
    </>
  );
}
