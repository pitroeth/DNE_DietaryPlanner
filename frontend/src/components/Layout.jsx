// Shared layout of skip link, header with logo and navigation, main content, footer.
import { NavLink, Outlet } from "react-router-dom";

const LINKS = [
  ["/", "Search"],
  ["/plan", "My Plan"],
  ["/favorites", "Favorites"],
  ["/preferences", "Preferences"],
  ["/ai", "AI Planner"],
];

export default function Layout() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <header className="site-header">
        <div className="site-header-inner">
        <NavLink to="/" className="brand" aria-label="DNE Dietary Planner home">
          <img src="/logo.png" alt="DNE Dietary Planner" className="brand-logo" />
        </NavLink>
          <nav className="tabs" aria-label="Sections">
            {LINKS.map(([to, label]) => (
              <NavLink key={to} to={to} end className={({ isActive }) => (isActive ? "tab active" : "tab")}>
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main id="main" className="page" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="site-footer">
        <p>DNE Dietary Planner - TCSS 460 Group 3. Nutrition data from USDA FoodData Central.</p>
        <p>AI suggestions are for planning only and are not medical advice.</p>
      </footer>
    </>
  );
}
