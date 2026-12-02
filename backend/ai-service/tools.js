//The tools the AI agent can call. Every tool calls another microservice through its API
//with the x-api-key header. No tool reads another service's database.
//  search_foods         -> search-service  GET /foods/search
//  get_recommendations  -> search-service  GET /recommendations
//  get_food             -> search-service  GET /foods/:foodId
//  get_preferences      -> user-data-service GET /preferences

const SEARCH_URL = () => process.env.SEARCH_SERVICE_URL || "http://localhost:4001";
const USER_URL = () => process.env.USER_SERVICE_URL || "http://localhost:4002";
const TOOL_TIMEOUT_MS = () => Number(process.env.TOOL_TIMEOUT_MS) || 8000;

//Error that carries the HTTP status we want to send to the client
class ServiceError extends Error {
    constructor(status, message, retryAfter) {
        super(message);
        this.status = status;
        this.retryAfter = retryAfter;
    }
}

//Calls another service and returns parsed JSON. Throws ServiceError on any failure.
async function callService(baseUrl, path, serviceName) {
    let response;
    try {
        response = await fetch(baseUrl + path, {
            headers: { "x-api-key": process.env.INTERNAL_API_KEY || "" },
            signal: AbortSignal.timeout(TOOL_TIMEOUT_MS()),
        });
    } catch (err) {
        throw new ServiceError(503, "The " + serviceName + " could not be reached.");
    }
    let body = null;
    try {
        body = await response.json();
    } catch (err) {
        //not JSON, handled below
    }
    if (!response.ok) {
        const message = (body && body.error) || serviceName + " returned status " + response.status + ".";
        throw new ServiceError(response.status, message, response.headers.get("retry-after"));
    }
    return body;
}

//Keeps tool output small so the model's context stays short
function slimFood(food) {
    return {
        foodId: food.foodId,
        name: food.name,
        category: food.category,
        caloriesPer100g: food.caloriesPer100g,
        proteinPer100g: food.proteinPer100g,
        fatPer100g: food.fatPer100g,
        carbsPer100g: food.carbsPer100g,
        dietTags: food.dietTags,
    };
}

//Tool definitions in the format Groq (OpenAI compatible) expects, plus the function that runs each one.
//run() returns { data, foods } where data goes back to the model and foods are remembered by the agent
//so the final answer can be checked against real records.
const TOOLS = {
    search_foods: {
        definition: {
            type: "function",
            function: {
                name: "search_foods",
                description: "Search the food database by name. Returns up to 8 foods with nutrition per 100 g.",
                parameters: {
                    type: "object",
                    properties: {
                        query: { type: "string", description: "Food name, for example 'salmon' or 'brown rice'" },
                    },
                    required: ["query"],
                },
            },
        },
        async run(args) {
            const query = String(args.query || "").trim().slice(0, 100);
            if (!query) {
                throw new ServiceError(400, "query is required");
            }
            const data = await callService(SEARCH_URL(), "/foods/search?search=" + encodeURIComponent(query), "search-service");
            const foods = (data.results || []).slice(0, 8).map(slimFood);
            return { data: { count: foods.length, results: foods }, foods };
        },
    },
    get_recommendations: {
        definition: {
            type: "function",
            function: {
                name: "get_recommendations",
                description:
                    "Get common whole foods that fit a diet and calorie density, best protein first. Use this to find good building blocks for a meal plan.",
                parameters: {
                    type: "object",
                    properties: {
                        maxCalories: { type: "integer", description: "Max calories per 100 g (optional)" },
                        diet: { type: "string", enum: ["vegetarian", "vegan", "high-protein"], description: "Diet filter (optional)" },
                    },
                },
            },
        },
        async run(args) {
            const params = new URLSearchParams();
            if (Number.isFinite(Number(args.maxCalories)) && Number(args.maxCalories) > 0) {
                params.set("maxCalories", String(Math.round(Number(args.maxCalories))));
            }
            if (["vegetarian", "vegan", "high-protein"].includes(args.diet)) {
                params.set("diet", args.diet);
            }
            const query = params.toString();
            const data = await callService(SEARCH_URL(), "/recommendations" + (query ? "?" + query : ""), "search-service");
            const foods = (data.results || []).map(slimFood);
            return { data: { count: foods.length, results: foods }, foods };
        },
    },
    get_food: {
        definition: {
            type: "function",
            function: {
                name: "get_food",
                description: "Get one food by its foodId (from an earlier tool result) with nutrition per 100 g.",
                parameters: {
                    type: "object",
                    properties: { foodId: { type: "integer" } },
                    required: ["foodId"],
                },
            },
        },
        async run(args) {
            const foodId = Number(args.foodId);
            if (!Number.isInteger(foodId)) {
                throw new ServiceError(400, "foodId must be a whole number");
            }
            const food = slimFood(await callService(SEARCH_URL(), "/foods/" + foodId, "search-service"));
            return { data: food, foods: [food] };
        },
    },
    get_preferences: {
        definition: {
            type: "function",
            function: {
                name: "get_preferences",
                description: "Get the user's saved calorie goal per day, diet type and excluded foods.",
                parameters: { type: "object", properties: {} },
            },
        },
        async run() {
            const prefs = await callService(USER_URL(), "/preferences", "user-data-service");
            return { data: prefs, foods: [], preferences: prefs };
        },
    },
};

const TOOL_DEFINITIONS = Object.values(TOOLS).map((tool) => tool.definition);

module.exports = { TOOLS, TOOL_DEFINITIONS, ServiceError, callService, SEARCH_URL };
