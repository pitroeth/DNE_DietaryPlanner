# DNE_DietaryPlanner
TCSS 460A group project
Ethan Pitroff, Daniel Lala, Nathan Neighbors

You will need to open two terminals in VS Code; one in the backend folder, one in the frontend folder

In backend, run:
npm install
npm start

In frontend, run:
npm install
npm run dev

Then open http://localhost:5173
In the search bar, try typing "chicken" or "broccoli". You should have example data appear based on the keyword typed.
Check the foods temporary data in the backend folder to see all the current options for testing.

## AI Planner (ai-service)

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
