//TCSS 460 Group 3 Phase 2 - React frontend
import { useState } from "react";
import AiPlanner from "./AiPlanner.jsx";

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
            <p className="serving">
              Per {food.servingSize} {food.servingUnit}
            </p>
            <div className="macros">
              <div><strong>{food.calories}</strong><span>kcal</span></div>
              <div><strong>{food.protein}g</strong><span>protein</span></div>
              <div><strong>{food.fat}g</strong><span>fat</span></div>
              <div><strong>{food.carbs}g</strong><span>carbs</span></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState("search");
  return (
    <>
      <nav className="tabs" aria-label="Sections">
        <button type="button" className={tab === "search" ? "tab active" : "tab"} onClick={() => setTab("search")}>
          Search
        </button>
        <button type="button" className={tab === "ai" ? "tab active" : "tab"} onClick={() => setTab("ai")}>
          AI Planner
        </button>
      </nav>
      {tab === "search" ? (
        <SearchPage />
      ) : (
        <div className="page">
          <header>
            <h1>AI Meal Planner</h1>
            <p>Describe what you want and the AI plans meals using real foods from the database.</p>
          </header>
          <AiPlanner />
        </div>
      )}
    </>
  );
}
