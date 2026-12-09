# Overview
DNE Dietary Planner
TCSS 460A group project
Group 3
Problem Statement: This application will address the problem of people who struggle with trying to lose weight 
and trying to locate recipes for low calorie and healthy foods.
Intended Users: The intended users are people who are trying to lose weight or are trying to maintain a fit body 
through eating a healthy diet.

Feature         | Status
Food Search     | Implemented
Favorites       | Implemented
Weekly Planner  | Implemented
Preferences     | Implemented
AI Meal Planner | Implemented
Featured Foods  | Partially Implemented
Recommendations | Partially Implemented
Recently Viewed | Implemented
Food Detail Page| Deferred
User Login      | Deferred

Phase 2 Feedback:
The grader told us to adjust our AI tool integration; in phase 2 we originally planned it to be just a chat box/recommendation, now it
actually influences a main feature of the application, the Weekly Planner. It makes a recommendation for meals during the week, and the
user confirms what it has suggested before it adds them to the week's plan.

Our demo video is in docs/DNE_demo.mp4

# Architecture
| Service | Port | Responsibility | Data owned | Calls | Owner |
|---|---|---|---|---|---|
| React Frontend | 5173 | Search, Weekly Planner, Favorites, Preferences, and AI Planner pages | None | API Gateway | Daniel Lala |
| API Gateway | 4000 | Single public entry. Routes /api/... to the right service, reports health, serves Swagger UI | None | search-service, user-data-service, ai-service | Ethan Pitroff |
| Search Service | 4001 | Finds foods and returns nutrition per 100 g | SQLite cache (foods, searches) in search-cache.db | USDA FoodData Central API | Ethan Pitroff |
| User Data Service | 4002 | Favorites, weekly plan, calorie summary, user preferences, recently viewed foods | SQLite (preferences, favorites, plan_entries, recent_views) in user-data.db | search-service `GET /foods/{foodId}` | Ethan Pitroff |
| AI Service | 4003 | AI agent that proposes a weekly meal plan | None | search-service (3 tools), user-data-service (1 tool), Groq API | Nathan Neighbors |

![Microservices architecture diagram](docs/diagrams/DNE_microservices.png)

# Data
search-service (search-cache.db)
| Table | Fields |
|---|---|
| foods | foodId, name, dataType, category, caloriesPer100g, proteinPer100g, fatPer100g, carbsPer100g, dietTags, cachedAt |
| searches | term, foodIds, cachedAt |

Sample foods records:
| foodId | name | category | caloriesPer100g | proteinPer100g | fatPer100g | carbsPer100g |
|---|---|---|---|---|---|---|
| 171477 | Chicken, broilers or fryers, breast, meat only, cooked, roasted | Poultry Products | 165 | 31 | 3.6 | 0 |
| 171478 | Chicken, broilers or fryers, breast, meat only, cooked, stewed | Poultry Products | 151 | 29 | 3 | 0 |
| 171077 | Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw | Poultry Products | 120 | 22.5 | 2.6 | 0 |

Because of the rate limits of external APIs, we wanted to cache results so repeated searches don't HAVE to make a call to the external API database
and bring us closer to a 429 error. SQLite is light weight and doesn't need a server to install, and losing it has no issues because it'll just be
remade. It's simple and easy to implement.

user-data-service (user-data.db)
| Table | Fields |
|---|---|
| preferences | id, calorieGoal, dietType, exclusions |
| favorites | favoriteId, foodId, name, caloriesPer100g, savedAt |
| plan_entries | entryId, foodId, name, caloriesPer100g, date, grams |
| recent_views | foodId, name, dataType, category, nutrition fields, dietTags, viewedAt |

sample preferences:
| calorieGoal | dietType | exclusions |
|---|---|---|
| 2000 | vegetarian | ["peanuts"] |

Sample favorites:
| favoriteId | foodId | name | caloriesPer100g |
|---|---|---|---|
| 1 | 171477 | Chicken, broilers or fryers, breast, meat only, cooked, roasted | 165 |
| 2 | 171077 | Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw | 120 |

Sample plan_entries:
| entryId | foodId | date | grams | calories |
|---|---|---|---|---|
| 1 | 171477 | 2026-12-07 | 150 | 248 |
| 2 | 171077 | 2026-12-08 | 200 | 240 |
| 3 | 171478 | 2026-12-09 | 180 | 272 |

SQLite was chosen for the user-data-service for similar reasons as the search cache; it's simple, lightweight, and quick to use
across every team member's version. If we had ever fully implemented a login feature like originally planned it probably wouldn't
have been the right choice, but for a simple demo user setup it works perfectly.

# API





# AI Agent

The AI Planner tab asks the AI to plan meals for a week. All AI code lives in `backend/ai-service` (port 4003). Only this service has the Groq key.

Setup:
1. In `backend/ai-service`, copy `.env.example` to `.env`.
2. Set `INTERNAL_API_KEY` to the same value the gateway and search-service use.
3. Set `GROQ_API_KEY` (from console.groq.com), or set `AI_MODE=mock` to run without a key.
4. Run `npm install` then `npm start`.

Start the search-service (4001), ai-service (4003) and api-gateway (4000) along with the frontend. The user-data-service is optional for the AI: without it, the AI just can't read saved preferences (send `calorieGoal` / `dietType` in the request instead).

How it works:
- Tools (each calls another service's API with `x-api-key`): `search_foods`, `get_recommendations`, `get_food` (search-service) and `get_preferences` (user-data-service).
- The model picks foods and grams. The service checks every `foodId` against real tool results, drops anything invented, and calculates calories itself.
- Guardrails: tool-loop step limit (`AI_MAX_STEPS`, default 5), message length limit (500), overall timeout (`AI_TIMEOUT_MS`), friendly 429/503 errors.
- `AI_MODE=mock` returns a schema-valid plan built from real search-service data without calling Groq (falls back to sample foods if the search-service is down).
- Run the tests with `npm test` in `backend/ai-service` (no Groq key needed).


# Setup and Run
You should just need to open a terminal in the project root folder.
1. run "npm run install-all"
2. go into each service and copy .env.example into a .env file, and fill them in. Use the same internal API key everywhere.
3. Run "npm start".

# Testing

# Team