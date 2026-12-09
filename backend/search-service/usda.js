//Talks to the USDA FoodData Central API and turns its foods into our food shape.
//Only Foundation and SR Legacy foods are used: their nutrients are per 100 g,
//which is what the rest of the app expects. (Branded foods are per serving.)
//written by Ethan Pitroff

const USDA_BASE_URL = "https://api.nal.usda.gov/fdc/v1";
const USDA_TIMEOUT_MS = 8000;
const PAGE_SIZE = 25;

//These are the USDA ids for these specific nutrient data types.
//Calories has 3 because some foods don't use the 1008 id.
const NUTRIENTS = {
    calories: { ids: [1008, 2047, 2048], numbers: ["208", "957", "958"] },
    protein: { ids: [1003], numbers: ["203"] },
    fat: { ids: [1004], numbers: ["204"] },
    carbs: { ids: [1005], numbers: ["205"] },
};

//Builds an error that the search-service's error handler turns into a response
//forgot this function, which made a 404 error turn up as a 500 error
function makeError(status, message, retryAfter) {
    const err = new Error(message);
    err.status = status;
    err.retryAfter = retryAfter;
    return err;
}

//Calls USDA and returns the parsed JSON. Anything that goes wrong is thrown as
//an error with the status code we want to send back:
//429 USDA says we have used up the rate limit
//404 USDA does not know that food
//503 everything else
//The key is never printed, and the URL is never logged
async function callUsda(path, params) {
    const url = new URL(USDA_BASE_URL + path);
    for (const name of Object.keys(params)) {
        url.searchParams.set(name, params[name]);
    }
    url.searchParams.set("api_key", process.env.USDA_API_KEY);
    let response;
    try {
        response = await fetch(url, { signal: AbortSignal.timeout(USDA_TIMEOUT_MS) });
    } catch (err) {
        console.error("USDA request failed: " + err.name);
        throw makeError(503, "The USDA food database could not be reached.");
    }

    if (response.status === 429) {
        throw makeError(429, "The USDA food database rate limit was reached. Try again later.", response.headers.get("retry-after"));
    }
    if (response.status === 404) {
        throw makeError(404, "Food was not found.");
    }
    if (!response.ok) {
        console.error("USDA responded with status " + response.status + ". If this is 401 or 403, check USDA_API_KEY.");
        throw makeError(503, "The USDA food database is unavailable.");
    }

    try {
        return await response.json();
    } catch (err) {
        console.error("USDA returned something that was not JSON.");
        throw makeError(503, "The USDA food database is unavailable.");
    }
}

//Finds something's nutrient amount. Search results and the single-food endpoint name their fields differently, so both shapes are handled:
//search: { nutrientId, nutrientNumber, value }
//detail: { nutrient: { id, number }, amount }
function readNutrient(nutrients, wanted) {
    for (let i = 0; i < wanted.ids.length; i++) {
        for (const item of nutrients) {
            let id = item.nutrientId;
            let number = item.nutrientNumber;
            if (item.nutrient) {
                id = item.nutrient.id;
                number = item.nutrient.number;
            }
            let amount = item.value;
            if (amount === undefined) {
                amount = item.amount;
            }
            if ((id === wanted.ids[i] || String(number) === wanted.numbers[i]) && typeof amount === "number") {
                return amount;
            }
        }
    }
    return null;
}

//helper method for mapFood return statement
function round1(number) {
    return Math.round(number * 10) / 10;
}

//Turns one USDA food into our food shape. Returns null if USDA has no calorie
//value for it, since a food without calories cannot be used in the planner
function mapFood(usdaFood) {
    const nutrients = usdaFood.foodNutrients || [];
    const calories = readNutrient(nutrients, NUTRIENTS.calories);
    if (calories === null) {
        return null;
    }
    let category = "";
    if (typeof usdaFood.foodCategory === "string") {
        category = usdaFood.foodCategory;
    }
    if (usdaFood.foodCategory && usdaFood.foodCategory.description) {
        category = usdaFood.foodCategory.description;
    }
    const protein = Math.max(0, readNutrient(nutrients, NUTRIENTS.protein) ?? 0);
    const fat = Math.max(0, readNutrient(nutrients, NUTRIENTS.fat) ?? 0);
    const carbs = Math.max(0, readNutrient(nutrients, NUTRIENTS.carbs) ?? 0);

    //USDA has no diet labels, so these tags are a rough guess from the category
    const lowerCategory = category.toLowerCase();
    const dietTags = [];
    const isPlant = ["vegetable", "fruit", "legume", "nut and seed", "spice"].some((word) => lowerCategory.includes(word));
    if (isPlant) {
        dietTags.push("vegan");
    }
    if (isPlant || lowerCategory.includes("dairy and egg") || lowerCategory.includes("cereal grain")) {
        dietTags.push("vegetarian");
    }
    if (calories > 0 && (protein * 4) / calories >= 0.2) {
        dietTags.push("high-protein");
    }
    return {
        foodId: usdaFood.fdcId,
        name: usdaFood.description,
        dataType: usdaFood.dataType,
        category: category,
        caloriesPer100g: Math.round(calories),
        proteinPer100g: round1(protein),
        fatPer100g: round1(fat),
        carbsPer100g: round1(carbs),
        dietTags: dietTags,
    };
}

//Searches USDA. Returns an array of our food objects (or an empty array)
async function searchFoods(term) {
    const data = await callUsda("/foods/search", {
        query: term,
        dataType: "Foundation,SR Legacy",
        requireAllWords: "true",
        pageSize: PAGE_SIZE,
    });
    const foods = [];
    for (const usdaFood of data.foods || []) {
        const food = mapFood(usdaFood);
        if (food) {
            foods.push(food);
        }
    }
    return foods;
}

//Gets one food by its FDC ID. Throws a 404 error if it does not exist or has
//no per 100 g data (for example a Branded food)
async function fetchFood(foodId) {
    let usdaFood;
    try {
        usdaFood = await callUsda("/food/" + foodId, {});
    } catch (err) {
        if (err.status === 404) {
            throw makeError(404, "Food '" + foodId + "' was not found.");
        }
        throw err;
    }
    let food = null;
    if (usdaFood.dataType === "Foundation" || usdaFood.dataType === "SR Legacy") {
        food = mapFood(usdaFood);
    }
    if (!food) {
        throw makeError(404, "Food '" + foodId + "' was not found.");
    }
    return food;
}

module.exports = { searchFoods, fetchFood };