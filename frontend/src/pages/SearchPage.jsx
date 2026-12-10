// Search foods (GET /api/foods/search) and show suggested foods (GET /api/recommendations) before the first search.
import { useEffect, useRef, useState } from "react";
import { api, describeError } from "../services/api.js";
import FoodCard from "../components/FoodCard.jsx";
import { Empty, ErrorBox, FieldError, Loading, PageHeader } from "../components/Feedback.jsx";

const MAX_QUERY = 100;

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [results, setResults] = useState([]);
  const [searchedTerm, setSearchedTerm] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(0);

  // Suggested foods. If this fails, only this section shows a message and search still works.
  const [recs, setRecs] = useState(null);
  const [recsError, setRecsError] = useState("");

  function loadRecs() {
    setRecsError("");
    api("/recommendations")
      .then((data) => setRecs(data.results))
      .catch((err) => setRecsError(describeError(err, "Food suggestions")));
  }
  useEffect(loadRecs, []);

  // Recently viewed foods (GET /api/foods/recent). Opening a food's details adds it to the top.
  const [recent, setRecent] = useState(null);
  const [recentError, setRecentError] = useState("");

  function loadRecent() {
    setRecentError("");
    api("/foods/recent")
      .then((data) => setRecent(data.results))
      .catch((err) => setRecentError(describeError(err, "Recently viewed")));
  }
  useEffect(loadRecent, []);

  // Mirror what the server does: newest first, no duplicates, at most 10
  function handleViewed(food) {
    setRecent((list) => [food, ...(list ?? []).filter((item) => item.foodId !== food.foodId)].slice(0, 10));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const term = query.trim();
    if (!term) return setFieldError("Enter a food name to search.");
    if (term.length > MAX_QUERY) return setFieldError(`Search must be ${MAX_QUERY} characters or fewer.`);
    setFieldError("");

    const request = ++latest.current;
    setLoading(true);
    setError("");
    try {
      const data = await api(`/foods/search?search=${encodeURIComponent(term)}`);
      if (request !== latest.current) return;
      setResults(data.results);
      setSearchedTerm(term);
      setHasSearched(true);
    } catch (err) {
      if (request !== latest.current) return;
      setResults([]);
      setHasSearched(false);
      setError(describeError(err, "Food search"));
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }

  return (
    <>
      <PageHeader title="Search foods" intro="Look up a food, see its nutrition facts, then save it or add it to your weekly plan." />

      <form className="search-bar" onSubmit={handleSubmit} noValidate role="search">
        <input
          type="search"
          placeholder="Search for a food, e.g. chicken"
          value={query}
          maxLength={MAX_QUERY + 20}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Food search"
          aria-invalid={!!fieldError}
          aria-describedby={fieldError ? "search-error" : undefined}
        />
        <button type="submit" disabled={loading}>
          {loading ? "Searching..." : "Search"}
        </button>
      </form>
      <FieldError id="search-error" message={fieldError} />

      {loading && <Loading label="Searching the food database..." />}
      <ErrorBox message={error} />

      {hasSearched && !error && !loading && (
        <p className="meta" role="status">
          {results.length} result{results.length !== 1 && "s"} for "{searchedTerm}"
        </p>
      )}
      {hasSearched && !error && !loading && results.length === 0 && <Empty>No foods found. Try a different search term.</Empty>}

      <div className="results">
        {results.map((food) => (
          <FoodCard food={food} key={food.foodId} onViewed={handleViewed} />
        ))}
      </div>

      {!hasSearched && !loading && (
        <section aria-labelledby="recs-heading" className="recs">
          <h2 id="recs-heading">Suggested foods</h2>
          <p className="meta-small">High-protein foods to get you started.</p>
          <ErrorBox message={recsError} onRetry={loadRecs} />
          {!recs && !recsError && <Loading label="Loading suggestions..." />}
          {recs && recs.length === 0 && <Empty>No suggestions available right now.</Empty>}
          <div className="results">
            {recs?.map((food) => (
              <FoodCard food={food} key={food.foodId} onViewed={handleViewed} />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="recent-heading" className="recs">
        <h2 id="recent-heading">Recently viewed</h2>
        <p className="meta-small">Foods whose details you opened. Newest first.</p>
        <ErrorBox message={recentError} onRetry={loadRecent} />
        {!recent && !recentError && <Loading label="Loading recently viewed foods..." />}
        {recent?.length === 0 && <Empty>Nothing yet. Press Details on a food to see it here.</Empty>}
        <div className="results">
          {recent?.map((food) => (
            <FoodCard food={food} key={food.foodId} compact onViewed={handleViewed} />
          ))}
        </div>
      </section>
    </>
  );
}
