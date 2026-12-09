//search service
//Backend written by Ethan Pitroff

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const express = require("express");
const swaggerUi = require("swagger-ui-express");
const YAML = require("yaml");

// Stop early with a clear message instead of failing on the first search
if (!process.env.USDA_API_KEY) {
    console.error("USDA_API_KEY is not set. Add it to .env (see .env.example).");
    process.exit(1);
}

const foodSource = require("./foodSource");
const app = express();
const PORT = process.env.PORT || 4001;

// The same secret the gateway sends in the x-api-key header
const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY;
if (!INTERNAL_API_KEY) {
    console.warn("WARNING: INTERNAL_API_KEY is not set. Every request except /health will get 401.");
}

const MAX_SEARCH_LENGTH = 100;
const DIET_OPTIONS = ["vegetarian", "vegan", "high-protein"];

//GET /health
app.get("/health", (req, res) => {
    res.json({ status: "ok", service: "search-service" });
});

//Swagger UI at /docs
const openApiSpec = YAML.parse(fs.readFileSync(path.join(__dirname, "openapi.yaml"), "utf8"));
app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));

// Every route below this line needs the internal key.
app.use((req, res, next) => {
    const key = req.get("x-api-key");
    if (!INTERNAL_API_KEY || key !== INTERNAL_API_KEY) {
        return res.status(401).json({ error: "Missing or invalid API key." });
    }
    next();
});

//GET /foods/search?search=
app.get("/foods/search", async (req, res) => {
    const search = (req.query.search ?? "").toString().trim().toLowerCase();
    if (!search) {
        return res.status(400).json({ error: "Missing required query parameter 'search'." });
    }
    if (search.length > MAX_SEARCH_LENGTH) {
        return res.status(400).json({ error: "Query parameter 'search' must be " + MAX_SEARCH_LENGTH + " characters or fewer." });
    }
    const results = await foodSource.searchFoods(search);
    res.json({ count: results.length, results: results });
});

//GET /foods/featured
//app.get("/foods/featured", async (req, res) => {
//    const results = await foodSource.getFeatured();
//    res.json({ count: results.length, results: results });
//});

//GET /foods/:foodId
app.get("/foods/:foodId", async (req, res) => {
    const foodId = Number(req.params.foodId);
    if (!Number.isInteger(foodId)) {
        return res.status(400).json({ error: "foodId must be a whole number." });
    }
    const food = await foodSource.getFood(foodId);
    if (!food) {
        return res.status(404).json({ error: "Food '" + foodId + "' was not found." });
    }
    res.json(food);
});

//GET /recommendations?maxCalories=<>diet=<>
//maxCalories (optional): only foods with at most this many calories per 100 g
//diet (optional): vegetarian, vegan, or high-protein
app.get("/recommendations", async (req, res) => {
    let maxCalories = null;
    if (req.query.maxCalories !== undefined && req.query.maxCalories !== "") {
        maxCalories = Number(req.query.maxCalories);
        if (!Number.isFinite(maxCalories) || maxCalories <= 0) {
            return res.status(400).json({ error: "Query parameter 'maxCalories' must be a positive number." });
        }
    }
    const diet = (req.query.diet ?? "").toString().trim().toLowerCase();
    if (diet && !DIET_OPTIONS.includes(diet)) {
        return res.status(400).json({ error: "Query parameter 'diet' must be one of: " + DIET_OPTIONS.join(", ") + "." });
    }
    const pool = await foodSource.getRecommendationPool();
    const matches = pool.filter((food) => {
        if (maxCalories !== null && food.caloriesPer100g > maxCalories) {
            return false;
        }
        if (diet && !food.dietTags.includes(diet)) {
            return false;
        }
        return true;
    });
    matches.sort((a, b) => b.proteinPer100g - a.proteinPer100g);
    const results = matches.slice(0, 10);
    res.json({ count: results.length, results: results });
});

// Unknown routes
app.use((req, res) => {
    res.status(404).json({ error: "Route not found: " + req.method + " " + req.originalUrl });
});

// Errors with a status (429/503 from USDA, 404 for an unknown food, 500 for anything else)
app.use((err, req, res, next) => {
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
    console.log("Search service is running.");
    console.log("Open: http://localhost:" + PORT + "/health");
    console.log("API docs: http://localhost:" + PORT + "/docs");
});