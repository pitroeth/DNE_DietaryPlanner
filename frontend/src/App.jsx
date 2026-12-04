//TCSS 460 Group 3 Phase 2 - React frontend
import { useState } from "react";
import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import AiPlanner from "./AiPlanner.jsx";
import MyPlan from "./MyPlan.jsx";
import Favorites from "./Favorites.jsx";
import Preferences from "./Preferences.jsx";
import FoodActions from "./FoodActions.jsx";

// Flow: User -> React (this component) -> GET /api/foods/search?search= -> Express -> React displays results
function SearchPage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [count, setCount] = useState(0);
  const [searchedTerm, setSearchedTerm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const term = query.trim();

    // Basic client-side check so we never send an empty request
    if (!term) {
      setError("Enter a food name to search.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      // HTTP request to the Express backend
      const res = await fetch(`/api/foods/search?search=${encodeURIComponent(term)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);

      // Backend responds with { search, count, results }
      setResults(data.results);
      setCount(data.count ?? data.results.length);
      setSearchedTerm(data.search ?? term);
      setHasSearched(true);
    } catch (err) {
      setResults([]);
      setHasSearched(false);
      setError(
        err instanceof TypeError
          ? "Cannot reach the server. Make sure the backend is running."
          : err.message
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page">
      <header>
        <h1>Nutrition Tracker</h1>
        <p>Search foods and see their nutrition facts.</p>
      </header>

      <form className="search-bar" onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="Search for a food, e.g. chicken"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Food search"
        />
        <button type="submit" disabled={loading}>
          {loading ? "Searching..." : "Search"}
        </button>
      </form>

      {error && <div className="error">{error}</div>}

      {hasSearched && !error && (
        <p className="meta">
          {count} result{count !== 1 && "s"} for "{searchedTerm}"
        </p>
      )}

      {hasSearched && results.length === 0 && !error && (
        <p className="empty">No foods found. Try a different search term.</p>
      )}

      <div className="results">
        {results.map((food, i) => (
          <div className="card" key={food.foodId ?? i}>
            <h3>{food.name}</h3>
            <p className="category">{food.category}</p>
            <p className="serving">Per 100 g</p>
            <div className="macros">
              <div><strong>{food.caloriesPer100g}</strong><span>kcal</span></div>
              <div><strong>{food.proteinPer100g}g</strong><span>protein</span></div>
              <div><strong>{food.fatPer100g}g</strong><span>fat</span></div>
              <div><strong>{food.carbsPer100g}g</strong><span>carbs</span></div>
            </div>
            <FoodActions foodId={food.foodId} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Page({ title, intro, children }) {
  return (
    <div className="page">
      <header>
        <h1>{title}</h1>
        <p>{intro}</p>
      </header>
      {children}
    </div>
  );
}

const LINKS = [
  ["/", "Search"],
  ["/plan", "My Plan"],
  ["/favorites", "Favorites"],
  ["/preferences", "Preferences"],
  ["/ai", "AI Planner"],
];

export default function App() {
  return (
    <>
      <nav className="tabs" aria-label="Sections">
        {LINKS.map(([to, label]) => (
          <NavLink key={to} to={to} end className={({ isActive }) => (isActive ? "tab active" : "tab")}>
            {label}
          </NavLink>
        ))}
      </nav>
      <Routes>
        <Route path="/" element={<SearchPage />} />
        <Route path="/plan" element={<Page title="My Plan" intro="Your meals for the week."><MyPlan /></Page>} />
        <Route path="/favorites" element={<Page title="Favorites" intro="Foods you saved."><Favorites /></Page>} />
        <Route path="/preferences" element={<Page title="Preferences" intro="Your calorie goal and diet."><Preferences /></Page>} />
        <Route path="/ai" element={<Page title="AI Meal Planner" intro="Describe what you want and the AI plans meals using real foods from the database."><AiPlanner /></Page>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
