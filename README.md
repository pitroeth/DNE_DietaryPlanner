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
Service         | Port      | Responsibility        | Data Owned        | Calls             | Owner
React Frontend  | 5173      |Search, Weekly Planner,| None              | API Gateway       | Daniel Lala
                            |Favorites, Preferences,|               
                            |and AI Planner pages   |               

API Gateway     | 4000      |Single public entry.   | None              |search-service     | Ethan Pitroff
                            |Routes /api/... to the |                   |user-data-service  |
                            |right service, reports |                   |ai-service
                            |health, serves SwaggerUI

Search Service  | 4001      |Finds foods and returns|SQlite cache       |USDA FoodData      | Ethan Pitroff
                            |nutrition per 100g.    |(foods, searches)  |Central API        |
                                                    |in search-cache.db |

UserData Service| 4002      |Favorites, weekly plan,|SQLite             |search-service     | Ethan Pitroff
                            |calorie summary, user  |(preferences,      |GET /foods/{foodId}|
                            |preferences, recently  |favorites,         |
                            |viewed foods           |plan_entries,      |
                                                    |recent_views) in   |    
                                                    |user-data.db       |      

AI Service      | 4003      |AI agent that proposes | None              |search-service(3 tools) | Nathan Neighbors
                            |A weekly meal plan     |                   |user-data-service(1 tool)
                                                                        |Groq API

![Microservices architecture diagram](docs/diagrams/DNE_microservices.png)
# Data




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