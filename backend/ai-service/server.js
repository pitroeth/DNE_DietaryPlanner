//AI Agent Service
//The only service that talks to Groq. The Groq key lives only in this service's .env.
//The gateway forwards POST /api/ai/plan here as POST /ai/plan.

require("dotenv").config();
const express = require("express");
const { planWithAi, config } = require("./agent");

const app = express();
const PORT = process.env.PORT || 4003;

const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY;
if (!INTERNAL_API_KEY) {
    console.warn("WARNING: INTERNAL_API_KEY is not set. Every request except /health will get 401.");
}
if (config().mode !== "mock" && !process.env.GROQ_API_KEY) {
    console.warn("WARNING: GROQ_API_KEY is not set. Set it in .env, or use AI_MODE=mock.");
}

const MAX_MESSAGE_LENGTH = Number(process.env.AI_MAX_MESSAGE_LENGTH) || 500;
const DIET_TYPES_MAX_LENGTH = 30;

app.use(express.json({ limit: "10kb" }));

//GET /health (public)
app.get("/health", (req, res) => {
    res.json({ status: "ok", service: "ai-service", mode: config().mode });
});

//Every route below needs the internal key the gateway sends
app.use((req, res, next) => {
    const key = req.get("x-api-key");
    if (!INTERNAL_API_KEY || key !== INTERNAL_API_KEY) {
        return res.status(401).json({ error: "Missing or invalid API key." });
    }
    next();
});

function isRealDate(text) {
    if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) {
        return false;
    }
    const date = new Date(text + "T00:00:00Z");
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

//Returns an error message, or null if the request is fine
function checkRequest(body) {
    if (!body || typeof body !== "object") {
        return "Request body must be a JSON object.";
    }
    if (typeof body.message !== "string" || body.message.trim().length === 0) {
        return "'message' is required.";
    }
    if (body.message.length > MAX_MESSAGE_LENGTH) {
        return "'message' must be " + MAX_MESSAGE_LENGTH + " characters or fewer.";
    }
    if (!isRealDate(body.weekStart)) {
        return "'weekStart' must be a date in YYYY-MM-DD format.";
    }
    if (body.calorieGoal !== undefined && (!Number.isInteger(body.calorieGoal) || body.calorieGoal < 500 || body.calorieGoal > 10000)) {
        return "'calorieGoal' must be a whole number between 500 and 10000.";
    }
    if (body.dietType !== undefined && (typeof body.dietType !== "string" || body.dietType.length > DIET_TYPES_MAX_LENGTH)) {
        return "'dietType' must be a short string.";
    }
    if (body.exclusions !== undefined) {
        const ok =
            Array.isArray(body.exclusions) &&
            body.exclusions.length <= 10 &&
            body.exclusions.every((x) => typeof x === "string" && x.length <= 40);
        if (!ok) {
            return "'exclusions' must be a list of up to 10 short strings.";
        }
    }
    return null;
}

//POST /ai/plan
app.post("/ai/plan", async (req, res, next) => {
    const problem = checkRequest(req.body);
    if (problem) {
        return res.status(400).json({ error: problem });
    }
    try {
        const result = await planWithAi({
            message: req.body.message.trim(),
            weekStart: req.body.weekStart,
            calorieGoal: req.body.calorieGoal,
            dietType: req.body.dietType,
            exclusions: req.body.exclusions,
        });
        res.json(result);
    } catch (err) {
        next(err);
    }
});

app.use((req, res) => {
    res.status(404).json({ error: "Route not found: " + req.method + " " + req.originalUrl });
});

//Errors with a status (429/503 from Groq or a tool, 502 for a bad AI answer) become friendly messages
app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ error: "Request body is not valid JSON." });
    }
    if (err.type === "entity.too.large") {
        return res.status(400).json({ error: "Request body is too large." });
    }
    if (err.status && err.status >= 400 && err.status < 600) {
        if (err.retryAfter) {
            res.set("Retry-After", String(err.retryAfter));
        }
        return res.status(err.status).json({ error: err.message });
    }
    console.error(err);
    res.status(500).json({ error: "Internal server error." });
});

app.listen(PORT, () => {
    console.log("AI service is running in " + config().mode + " mode.");
    console.log("Open: http://localhost:" + PORT + "/health");
});
