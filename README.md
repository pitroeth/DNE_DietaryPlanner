# Overview
**DNE Dietary Planner**
REPO link: https://github.com/pitroeth/DNE_DietaryPlanner
![DNE Logo](docs/diagrams/DNE_logo.png)
TCSS 460A group project, Group 3

**Problem Statement:** This application will address the problem of people who struggle with trying to lose weight 
and trying to locate recipes for low calorie and healthy foods.

**Intended Users:** The intended users are people who are trying to lose weight or are trying to maintain a fit body 
through eating a healthy diet.

| Feature | Status |
|---|---|
| Food Search | Implemented |
| Favorites | Implemented |
| Weekly Planner | Implemented |
| Preferences | Implemented |
| AI Meal Planner | Implemented |
| Featured Foods | Partially Implemented |
| Recommendations | Partially Implemented |
| Recently Viewed | Implemented |
| Food Detail Page | Deferred |
| User Login | Deferred |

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
![AI agent sequence diagram](docs/diagrams/ai_agent_sequence.png)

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
| Method | Path | Service | Purpose |
|---|---|---|---|
| GET | `/api/health` | gateway | Shows whether each service is up |
| GET | `/api/foods/search?search=` | search-service | Search foods by keyword |
| GET | `/api/foods/{foodId}` | search-service | Get full details for one food |
| GET | `/api/foods/recent` | user-data-service | List recently viewed foods |
| POST | `/api/foods/recent` | user-data-service | Record that a food was viewed |
| GET | `/api/favorites` | user-data-service | List favorites |
| POST | `/api/favorites` | user-data-service | Save a food to favorites |
| DELETE | `/api/favorites/{foodId}` | user-data-service | Remove a favorite |
| GET | `/api/plan?weekStart=` | user-data-service | Get planner entries for one week |
| POST | `/api/plan/entries` | user-data-service | Add a food to a day |
| PUT | `/api/plan/entries/{entryId}` | user-data-service | Change an entry's grams or day |
| DELETE | `/api/plan/entries/{entryId}` | user-data-service | Remove an entry |
| GET | `/api/plan/summary?weekStart=` | user-data-service | Daily and weekly calories compared with the goal |
| GET | `/api/preferences` | user-data-service | Get calorie goal, diet type and exclusions |
| PUT | `/api/preferences` | user-data-service | Save the preferences |
| POST | `/api/ai/plan` | ai-service | Ask the AI to propose a weekly meal plan |

SwaggerUI (API documentation):
API Gateway: http://localhost:4000/docs
search-service: http://localhost:4001/docs 
user-data-service: http://localhost:4002/docs
ai-service: http://localhost:4003/docs

The gateway is the only public entry point. When the user saves a favorite, the gateway forwards POST /favorites to the user-data-service,
which calls the search-service GET /foods/{foodId} (with the internal key) to confirm the food exists and to copy its stats. The search-service
answers from the SQLite cache if that food is already been searched for or from USDA if not. For an AI plan, the ai-service calls the search-
service and the user-data-service before building its answer.

lint result:
npm run lint:api
...
Woohoo! Your API descriptions are valid. 🎉
You have 37 warnings.

# AI Agent

The AI Planner tab asks the AI to plan meals for a week. All AI code lives in `backend/ai-service` (port 4003). Only this service has the Groq key; the frontend and gateway never see it.

## User task
The user types a request in plain English, such as *"Plan three high-protein dinners under 600 calories this week"*, and picks a week. The agent looks up real foods from our database, chooses foods and portion sizes for each meal, and returns a plan with calories, macros, daily totals and warnings. The user reviews the proposal on the AI Planner page.

## Sequence diagram
User → React → Gateway → AI Agent Service → Groq → tool call(s) → our other services → Groq → AI Agent Service → Gateway → React.

The diagram source is in [`docs/diagrams/ai_agent_sequence.mmd`](docs/diagrams/ai_agent_sequence.mmd) (Mermaid).

## Tools
Each tool calls another service's API with the `x-api-key` header. No tool reads another service's database.

Tool                | Purpose                                                        | Arguments                                                      | Service called
--------------------|----------------------------------------------------------------|----------------------------------------------------------------|--------------------------------------------
`search_foods`      | Find specific foods the user mentions (up to 8 results)        | `query` (string, required)                                     | search-service `GET /foods/search?search=`
`get_recommendations` | Get whole foods that fit a diet, best protein first           | `maxCalories` (int, optional), `diet` (`vegetarian` \| `vegan` \| `high-protein`, optional) | search-service `GET /recommendations`
`get_food`          | Get one food by ID with nutrition per 100 g                    | `foodId` (int, required)                                       | search-service `GET /foods/{foodId}`
`get_preferences`   | Read the user's saved calorie goal, diet type and exclusions   | none                                                           | user-data-service `GET /preferences`

## Output schema
The model is only allowed to return foods, grams and days (`MODEL_OUTPUT_SCHEMA` in `schema.js`):

```json
{ "summary": "string", "meals": [ { "date": "YYYY-MM-DD", "mealType": "breakfast|lunch|dinner|snack",
  "items": [ { "foodId": 171477, "grams": 150, "note": "optional short reason" } ] } ] }
```

The service then fills in names and nutrition from real tool results and returns `RESPONSE_SCHEMA` (also in `backend/ai-service/openapi.yaml`):

Field         | Type     | Meaning
--------------|----------|---------------------------------------------------------------
`summary`     | string   | One or two friendly sentences from the model
`meals`       | array    | `{ date, mealType, totalCalories, items: [{ foodId, name, grams, calories, protein, fat, carbs, note? }] }`
`dailyTotals` | array    | `{ date, calories }` per planned day
`warnings`    | string[] | Removed foods, days over the calorie goal, etc.
`toolsUsed`   | string[] | Names of the tools that ran successfully, in order of first use
`calorieGoal` | integer  | Goal used (from the request or `get_preferences`), if known
`aiGenerated` | boolean  | Always `true`, so the UI can label the content as AI-made
`mode`        | string   | `live` (Groq) or `mock`

## Sample `toolsUsed` trace
Request: `POST /api/ai/plan` with `{ "message": "Plan 3 high-protein dinners with salmon", "weekStart": "2026-12-06" }`

```json
{
  "summary": "Here are three high-protein dinners built around salmon and chicken, each well under your daily goal.",
  "meals": [
    { "date": "2026-12-06", "mealType": "dinner", "totalCalories": 532,
      "items": [
        { "foodId": 175168, "name": "Fish, salmon, Atlantic, farmed, cooked, dry heat", "grams": 180, "calories": 371, "protein": 39.8, "fat": 22.3, "carbs": 0, "note": "Salmon as requested" },
        { "foodId": 170379, "name": "Broccoli, cooked, boiled, drained, without salt", "grams": 150, "calories": 53, "protein": 3.6, "fat": 0.6, "carbs": 10.8 },
        { "foodId": 168880, "name": "Rice, brown, long-grain, cooked", "grams": 88, "calories": 108, "protein": 2.4, "fat": 0.9, "carbs": 22.5 }
      ] }
  ],
  "dailyTotals": [ { "date": "2026-12-06", "calories": 532 } ],
  "warnings": [],
  "toolsUsed": ["get_preferences", "get_recommendations", "search_foods"],
  "calorieGoal": 1800,
  "aiGenerated": true,
  "mode": "live"
}
```
(Only the first dinner is shown.) Here the model first read the saved goals, then asked for high-protein building blocks, then searched for "salmon" because the user named it.

## Guardrails
- **Grounding:** every `foodId` the model returns is checked against foods that came back from a tool in this request; invented foods are removed and listed in `warnings`. Calories and macros are calculated by the service, never written by the model.
- **Schema validation:** the model's JSON is validated; if it fails, the service asks once more in JSON mode with tools turned off, then returns 502 if it is still invalid. The final response is validated too.
- **Limits:** tool loop capped at `AI_MAX_STEPS` (default 5) rounds and 4 tool calls per round; message length ≤ 500 characters; up to 10 exclusions; overall timeout `AI_TIMEOUT_MS` (default 25 s) and per-tool timeout `TOOL_TIMEOUT_MS` (default 8 s).
- **Prompt injection:** the system prompt tells the model to treat the user message and tool results as data, and to return an empty plan for off-topic requests.
- **Access:** the ai-service rejects any request without the internal `x-api-key`; the Groq key stays on the server and is never logged.
- **Errors:** Groq 429, timeouts and outages become friendly 429/503 messages; a malformed tool call is retried once.
- **Calorie check:** a warning is added when a day goes more than 10% over the calorie goal.
- `AI_MODE=mock` returns a schema-valid plan built from real search-service data without calling Groq (falls back to sample foods if the search-service is down).

## Known limitations
- The model sometimes ignores parts of a request (e.g. plans fewer meals) or picks odd portion sizes; the service fixes numbers but not taste or meal sense.
- Plans only use foods in our USDA-based database, so mixed dishes and recipes are not available.
- Exclusions are passed to the model as text; they are not enforced by code, so an excluded food can still slip through.
- Results depend on Groq's free-tier rate limits and can take several seconds.
- There is no user login yet, so `get_preferences` reads the single shared preferences record.

## Ethical considerations
- **Bias:** USDA data and the model's training lean toward Western foods and portion norms, so plans may not suit every culture or budget. Diet labels (`vegan`, `high-protein`) are simple tags and may be imperfect.
- **Privacy:** only the typed message, the week's dates and the saved goals are sent to Groq, a third-party provider. Users should not type health conditions or personal details into the prompt.
- **Overreliance:** the plan is general guidance, not medical or dietetic advice. Every result is labelled AI-generated, shows warnings, and is a suggestion for the user to review, not something applied automatically. People with medical conditions, eating disorders, or very low calorie goals should talk to a professional.

## Setup
1. In `backend/ai-service`, copy `.env.example` to `.env`.
2. Set `INTERNAL_API_KEY` to the same value the gateway and search-service use.
3. Set `GROQ_API_KEY` (from console.groq.com), or set `AI_MODE=mock` to run without a key.
4. Run `npm install` then `npm start`.

Start the search-service (4001), ai-service (4003) and api-gateway (4000) along with the frontend. The user-data-service is optional for the AI: without it, the AI just can't read saved preferences (send `calorieGoal` / `dietType` in the request instead).

Run the tests with `npm test` in `backend/ai-service` (no Groq key needed).


# Setup and Run
You should just need to open a terminal in the project root folder.
1. run "npm run install-all" One thing to note, when testing a fresh install of the repo I had to make sure that Visual Studio Installer had actually installed Desktop Development with C++. (modify on "Build Tools", check mark the box for it) This was for better-SQLite3.
2. go into each service and copy `.env.example` into `.env`, and fill them in. Use the same internal API key everywhere.
4. Set `GROQ_API_KEY` (from console.groq.com), or set `AI_MODE=mock` to run without a key.
5. Run "npm start".

| What | URL | Port |
|---|---|---|
| React app | http://localhost:5173 | 5173 |
| API Gateway (API under `/api`) | http://localhost:4000 | 4000 |
| Gateway health check | http://localhost:4000/api/health | 4000 |
| Gateway Swagger UI | http://localhost:4000/docs | 4000 |
| search-service (internal) | http://localhost:4001 | 4001 |
| search-service Swagger UI | http://localhost:4001/docs | 4001 |
| user-data-service (internal) | http://localhost:4002 | 4002 |
| user-data-service Swagger UI | http://localhost:4002/docs | 4002 |
| ai-service (internal) | http://localhost:4003 | 4003 |
| ai-service Swagger UI | http://localhost:4003/docs | 4003 |

How to test main features:
1. Open http://localhost:5173 and search for "chicken breast" in the search page.
2. On a result, click Favorite, then check the Favorites page to see it. Click "remove" to delete it.
3. On a result, set a date and grams, then click "Add to Plan". Check the My Plan page to see it.
4. Open Preferences, change the calorie goal and diet, and save. Try a goal of 100 to see the validation error.
5. Open AI Planner, type "plan three dinners this week", and generate a plan. Check the AI-Generated label, the dialy totals, and the "how this was produced" dropdown.
Save the plan to My Plan and confirm the entries appear.

# Testing
For the AI service tests, run "npm test" in the terminal.
Result:
ℹ tests 10
ℹ suites 0
ℹ pass 10
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 115.9584


### Manual API tests
These tests were run with all services started (`npm start`) and `AI_MODE=mock`. Requests go through the API Gateway at `http://localhost:4000`.

| # | Test | Request | Expected | Actual | Result |
|---|---|---|---|---|---|
| 1 | Health check | `GET /api/health` | 200, `status` is `ok`, every service is `up` | 200, `status` is `ok`, every service is `up` | Pass |
| 2 | Search foods | `GET /api/foods/search?search=chicken%20breast` | 200, `count` above 0, each result has `foodId`, `name`, `caloriesPer100g` | 200, `count`=25, results have correct fields | Pass |
| 3 | Search with no keyword | `GET /api/foods/search` | 400, `{"error":"Missing required query parameter 'search'."}` | 400, `{"error":"Missing required query parameter 'search'."}` | Pass |
| 4 | Unknown food | `GET /api/foods/1` | 404, `{"error":"Food '1' was not found."}` | 404, `{"error":"Food '1' was not found."}` | Pass |
| 5 | Add a favorite twice | `POST /api/favorites` with `{"foodId":171477}`, sent two times | First 201 with a `favoriteId`, second 200 with the same favorite | First 201 with a `favoriteId`, second 200 with the same favorite | Pass |
| 6 | Add a planner entry | `POST /api/plan/entries` with `{"foodId":171477,"date":"2026-12-07","grams":150}` | 201, `calories` is 248 | 201, `calories` is 248 | Pass |
| 7 | Invalid grams | `POST /api/plan/entries` with `{"foodId":171477,"date":"2026-12-07","grams":0}` | 400, `{"error":"'grams' must be a number between 1 and 10000."}` | 400, `{"error":"'grams' must be a number between 1 and 10000."}` | Pass |
| 8 | Weekly summary | `GET /api/plan/summary?weekStart=2026-12-06` | 200, `dailyTotals` has 7 dates, `weeklyGoal` is 7 times `calorieGoalPerDay` | 200, `dailyTotals` has 7 dates, `weeklyGoal` is 7 times `calorieGoalPerDay` | Pass |
| 9 | Invalid calorie goal | `PUT /api/preferences` with `{"calorieGoal":100,"dietType":"vegan"}` | 400, `{"error":"'calorieGoal' must be a whole number between 500 and 10000."}` | 400, `{"error":"'calorieGoal' must be a whole number between 500 and 10000."}` | Pass |
| 10 | AI plan (mock mode) | `POST /api/ai/plan` with `{"message":"Plan three dinners","weekStart":"2026-12-06"}` | 200, `aiGenerated` is true, `mode` is `mock`, `toolsUsed` is not empty | 200, `aiGenerated` is true, `mode` is `mock`, `toolsUsed` is not empty | True |
| 11 | AI service down | Stop the ai-service, then `POST /api/ai/plan` | 502, `{"error":"The API Gateway could not reach the ai-service."}`. Search and favorites still work. | 502, `{"error":"The API Gateway could not reach the ai-service."}`. Search and favorites still work. | Pass |
| 12 | Missing internal key | `GET http://localhost:4001/foods/search?search=egg` with no `x-api-key` | 401, `{"error":"Missing or invalid API key."}` | 401, `{"error":"Missing or invalid API key."}` | Pass |

For running test 11, I did ctrl+c in the main terminal, then manually ran "npm start" in every service terminal except for the AI service, rather than running "npm start" in the
main project terminal to avoid the ai-service being started by the package.json.

# Team
Contributions/Service Ownership:
- Ethan Pitroff: API Gateway, Search Service, User Data Service, README
- Nathan Neighbors: AI Service, README
- Daniel Lala: React frontend pages: routing, forms, styling

AI Assistance:
- Ethan Pitroff: Used Claude to help with external API integration (USDA FoodData Central, specifically the syntax that it uses and what information I would be receiving back). Had it help me with formatting my README tables, since I didn't know the proper syntax for those. Had it help me with setting up the overall package.json and redocly.yaml by writing the script that is used in package.json to launch all services, since I didn't understand exactly what I needed to write for those and I didn't remember them being covered in a specific lesson/module. Additionally used Claude to help with debugging, specifically with search results not coming out correctly, as well as incorrect error codes while testing. All tests were done by me.
- Nathan Neighbors: Used claude to help out with getting the groq AI system working properlly. I had a lot of trouble once i got the code implemented to actaully work with the key and corrected model for it to function without the mock mode so that we could use the actual live feature.
- Daniel Lala: I used Claude to help me out with the visuals of the website with React. I would explain to it what I'd want parts of the website to look like and modify the given code to more of what I want and input it into the project.