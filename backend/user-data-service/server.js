//User Data Service
//Owns favorites, the weekly planner, preferences and recently viewed foods
//The gateway forwards /api/favorites, /api/plan, /api/preferences and /api/foods/recent here
//The ai-service reads GET /preferences
//Food details come from the search-service through its API
//Written by Ethan Pitroff

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const express = require("express");
const swaggerUi = require("swagger-ui-express");
const YAML = require("yaml");
const db = require("./db");
const searchClient = require("./SearchClient");

const app = express();
const PORT = process.env.PORT || 4002;

const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY;
if (!INTERNAL_API_KEY) {
    console.warn("WARNING: INTERNAL_API_KEY is not set. The services will answer 401");
}

const MIN_CALORIE_GOAL = 500;
const MAX_CALORIE_GOAL = 10000;
const DIET_TYPES = ["none", "vegetarian", "vegan", "high-protein"];
const MAX_EXCLUSIONS = 10;
const MAX_EXCLUSION_LENGTH = 40;
const MIN_GRAMS = 1;
const MAX_GRAMS = 10000;

app.use(express.json({ limit: "10kb" }));

//GET /health
app.get("/health", (req, res) => {
    res.json({ status: "ok", service: "user-data-service" });
});

// Swagger UI at /docs
const openApiSpec = YAML.parse(fs.readFileSync(path.join(__dirname, "openapi.yaml"), "utf8"));
app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));

//Every route below this line needs the internal key
app.use((req, res, next) => {
    const key = req.get("x-api-key");
    if (!INTERNAL_API_KEY || key !== INTERNAL_API_KEY) {
        return res.status(401).json({ error: "Missing or invalid API key." });
    }
    next();
});

//helper methods for weekly planner
//True for a real calendar date written as YYYY-MM-DD (matching Nathan's AI service formatting for date)
function isRealDate(text) {
    if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) {
        return false;
    }
    const date = new Date(text + "T00:00:00Z");
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

//The 7 dates (YYYY-MM-DD) of the week that starts on weekStart
function weekDates(weekStart) {
    const dates = [];
    for (let i = 0; i < 7; i++) {
        const date = new Date(weekStart + "T00:00:00Z");
        date.setUTCDate(date.getUTCDate() + i);
        dates.push(date.toISOString().slice(0, 10));
    }
    return dates;
}

//Returns an error message if weekStart is not a Sunday date, or null if it is fine.
function weekStartProblem(weekStart) {
    if (weekStart === undefined || weekStart === "") {
        return "Missing required query parameter 'weekStart'.";
    }
    if (!isRealDate(weekStart)) {
        return "Query parameter 'weekStart' must be a date in YYYY-MM-DD format.";
    }
    if (new Date(weekStart + "T00:00:00Z").getUTCDay() !== 0) {
        return "Query parameter 'weekStart' must be a Sunday.";
    }
    return null;
}

//Reads :entryId or :foodId. Returns null if it is not a whole number of 1 or more.
function readId(text) {
    const id = Number(text);
    if (!Number.isInteger(id) || id < 1) {
        return null;
    }
    return id;
}

function gramsProblem(grams) {
    if (typeof grams !== "number" || !Number.isFinite(grams) || grams < MIN_GRAMS || grams > MAX_GRAMS) {
        return "'grams' must be a number between " + MIN_GRAMS + " and " + MAX_GRAMS + ".";
    }
    return null;
}

//Turns a planner row into the API's PlanEntry. Calories are worked out here from the
//saved calories per 100 g, so a change to grams is always reflected
function toPlanEntry(row) {
    return {
        entryId: row.entryId,
        foodId: row.foodId,
        name: row.name,
        date: row.date,
        grams: row.grams,
        calories: Math.round((row.caloriesPer100g * row.grams) / 100),
    };
}

//GET /foods/recent
app.get("/foods/recent", (req, res) => {
    const results = db.listRecent();
    res.json({ count: results.length, results: results });
});

//POST /foods/recent  { "foodId": 123456 }
// The UI calls this when the user opens a food. The food is looked up in the search-service so a made up ID can't be saved
app.post("/foods/recent", async (req, res) => {
    const foodId = readId((req.body || {}).foodId);
    if (foodId === null) {
        return res.status(400).json({ error: "'foodId' must be a whole number." });
    }
    const food = await searchClient.getFood(foodId);
    db.addRecent(food);
    res.json(food);
});

//GET /favorites
app.get("/favorites", (req, res) => {
    const results = db.listFavorites();
    res.json({ count: results.length, results: results });
});

//POST /favorites  { "foodId": 123456 }
// 201 when saved. 200 with the existing favorite if it was already saved
app.post("/favorites", async (req, res) => {
    const foodId = readId((req.body || {}).foodId);
    if (foodId === null) {
        return res.status(400).json({ error: "'foodId' must be a whole number." });
    }
    const existing = db.getFavoriteByFoodId(foodId);
    if (existing) {
        return res.json(existing);
    }
    const food = await searchClient.getFood(foodId);
    res.status(201).json(db.addFavorite(food));
});

//DELETE /favorites/:foodId
app.delete("/favorites/:foodId", (req, res) => {
    const foodId = readId(req.params.foodId);
    if (foodId === null) {
        return res.status(400).json({ error: "foodId must be a whole number." });
    }
    if (!db.removeFavorite(foodId)) {
        return res.status(404).json({ error: "Food '" + foodId + "' is not in your favorites." });
    }
    res.status(204).end();
});

// GET /plan?weekStart=YYYY-MM-DD
app.get("/plan", (req, res) => {
    const weekStart = req.query.weekStart;
    const problem = weekStartProblem(weekStart);
    if (problem) {
        return res.status(400).json({ error: problem });
    }
    const dates = weekDates(weekStart);
    const entries = db.listEntries(dates[0], dates[6]).map(toPlanEntry);
    res.json({ weekStart: weekStart, entries: entries });
});

//GET /plan/summary?weekStart=YYYY-MM-DD
app.get("/plan/summary", (req, res) => {
    const weekStart = req.query.weekStart;
    const problem = weekStartProblem(weekStart);
    if (problem) {
        return res.status(400).json({ error: problem });
    }
    const dates = weekDates(weekStart);
    const dailyTotals = {};
    for (const date of dates) {
        dailyTotals[date] = 0;
    }
    let totalCalorieIntake = 0;
    for (const row of db.listEntries(dates[0], dates[6])) {
        const calories = toPlanEntry(row).calories;
        dailyTotals[row.date] += calories;
        totalCalorieIntake += calories;
    }
    const calorieGoalPerDay = db.getPreferences().calorieGoal;
    const weeklyGoal = calorieGoalPerDay * 7;
    res.json({
        weekStart: weekStart,
        calorieGoalPerDay: calorieGoalPerDay,
        dailyTotals: dailyTotals,
        totalCalorieIntake: totalCalorieIntake,
        weeklyGoal: weeklyGoal,
        differenceFromGoal: totalCalorieIntake - weeklyGoal,
    });
});

//POST /plan/entries  { "foodId": 123456, "date": "YYYY-MM-DD", "grams": 150 }
//The AI plan is saved through this endpoint too, the UI should send each item the user keeps
app.post("/plan/entries", async (req, res) => {
    const body = req.body || {};
    const foodId = readId(body.foodId);
    if (foodId === null) {
        return res.status(400).json({ error: "'foodId' must be a whole number." });
    }
    if (!isRealDate(body.date)) {
        return res.status(400).json({ error: "'date' must be a date in YYYY-MM-DD format." });
    }
    const gramsError = gramsProblem(body.grams);
    if (gramsError) {
        return res.status(400).json({ error: gramsError });
    }
    const food = await searchClient.getFood(foodId);
    res.status(201).json(toPlanEntry(db.addEntry(food, body.date, body.grams)));
});

//PUT /plan/entries/:entryId  { "grams": 150 } and/or { "date": "YYYY-MM-DD" }
app.put("/plan/entries/:entryId", (req, res) => {
    const entryId = readId(req.params.entryId);
    if (entryId === null) {
        return res.status(400).json({ error: "entryId must be a whole number." });
    }
    const body = req.body || {};
    if (body.date === undefined && body.grams === undefined) {
        return res.status(400).json({ error: "Send at least one of 'date' or 'grams'." });
    }
    if (body.date !== undefined && !isRealDate(body.date)) {
        return res.status(400).json({ error: "'date' must be a date in YYYY-MM-DD format." });
    }
    if (body.grams !== undefined) {
        const gramsError = gramsProblem(body.grams);
        if (gramsError) {
            return res.status(400).json({ error: gramsError });
        }
    }
    const entry = db.getEntry(entryId);
    if (!entry) {
        return res.status(404).json({ error: "Planner entry '" + entryId + "' was not found." });
    }
    let date = entry.date;
    if (body.date !== undefined) {
        date = body.date;
    }
    let grams = entry.grams;
    if (body.grams !== undefined) {
        grams = body.grams;
    }
    res.json(toPlanEntry(db.updateEntry(entryId, date, grams)));
});

//DELETE /plan/entries/:entryId
app.delete("/plan/entries/:entryId", (req, res) => {
    const entryId = readId(req.params.entryId);
    if (entryId === null) {
        return res.status(400).json({ error: "entryId must be a whole number." });
    }
    if (!db.removeEntry(entryId)) {
        return res.status(404).json({ error: "Planner entry '" + entryId + "' was not found." });
    }
    res.status(204).end();
});

//GET /preferences
//The ai-service also calls this one
app.get("/preferences", (req, res) => {
    res.json(db.getPreferences());
});

//PUT /preferences  { "calorieGoal": 2000, "dietType": "vegetarian", "exclusions": ["peanuts"] }
//Replaces all three settings. "exclusions" is optional and defaults to an empty list
app.put("/preferences", (req, res) => {
    const body = req.body || {};
    if (!Number.isInteger(body.calorieGoal) || body.calorieGoal < MIN_CALORIE_GOAL || body.calorieGoal > MAX_CALORIE_GOAL) {
        return res.status(400).json({ error: "'calorieGoal' must be a whole number between " + MIN_CALORIE_GOAL + " and " + MAX_CALORIE_GOAL + "." });
    }
    const dietType = String(body.dietType || "").trim().toLowerCase();
    if (!DIET_TYPES.includes(dietType)) {
        return res.status(400).json({ error: "'dietType' must be one of: " + DIET_TYPES.join(", ") + "." });
    }
    let exclusions = [];
    if (body.exclusions !== undefined) {
        const valid =
            Array.isArray(body.exclusions) &&
            body.exclusions.length <= MAX_EXCLUSIONS &&
            body.exclusions.every((item) => typeof item === "string" && item.trim().length > 0 && item.trim().length <= MAX_EXCLUSION_LENGTH);
        if (!valid) {
            return res.status(400).json({ error: "'exclusions' must be a list of up to " + MAX_EXCLUSIONS + " short, non-empty strings." });
        }
        exclusions = body.exclusions.map((item) => item.trim());
    }
    res.json(db.savePreferences({ calorieGoal: body.calorieGoal, dietType: dietType, exclusions: exclusions }));
});

// Unknown routes return JSON in the standard error shape.
app.use((req, res) => {
    res.status(404).json({ error: "Route not found: " + req.method + " " + req.originalUrl });
});

// Errors with a status (404 / 429 / 503 from the search-service) are sent as they are.
// Anything else is a bug, so log it and send a plain 500.
app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ error: "Request body is not valid JSON." });
    }
    if (err.type === "entity.too.large") {
        return res.status(400).json({ error: "Request body is too large." });
    }
    if (err.status) {
        if (err.retryAfter) {
            res.set("Retry-After", String(err.retryAfter));
        }
        return res.status(err.status).json({ error: err.message });
    }
    console.error(err);
    res.status(500).json({ error: "Internal server error." });
});

app.listen(PORT, () => {
    console.log("User data service is running.");
    console.log("Health check: http://localhost:" + PORT + "/health");
    console.log("API docs: http://localhost:" + PORT + "/docs");
});