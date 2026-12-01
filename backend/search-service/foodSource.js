//Gets foods from the USDA API (usda.js) and caches every result in SQLite (db.js)
//server.js only talks to this file
//written by Ethan Pitroff

const cache = require("./db");
const usda = require("./usda");
const SEARCH_CACHE_HOURS = Number(process.env.SEARCH_CACHE_HOURS) || 24;

// Each term is searched for the Featured tab and /recommendations, so we never
//depend on a hard-coded FDC ID. The first six terms are the featured foods;
//all of them feed /recommendations
const STARTER_TERMS = [
    "chicken breast", "salmon", "greek yogurt", "brown rice", "lentils", "apple",
    "egg", "tofu", "oatmeal", "broccoli", "sweet potato", "almonds",
];

//Foods matching the search text. Reuses a recent cached search, otherwise asks USDA
async function searchFoods(search) {
    let results = cache.getSearch(search, SEARCH_CACHE_HOURS);
    if (!results) {
        results = await usda.searchFoods(search);
        cache.saveSearch(search, results);
    }
    return results;
}

//One food by FDC ID. Throws a 404 error if USDA does not have it
async function getFood(foodId) {
    let food = cache.getFood(foodId);
    if (!food) {
        food = await usda.fetchFood(foodId);
        cache.saveFoods([food]);
    }
    return food;
}

//The foods for the Featured tab: the top result for each of the first six terms
async function getFeatured() {
    const lists = await Promise.all(STARTER_TERMS.slice(0, 6).map((term) => searchFoods(term)));
    const featured = [];
    for (const list of lists) {
        if (list.length > 0) {
            featured.push(list[0]);
        }
    }
    return featured;
}

//The foods /recommendations picks from: the top three results for every term
async function getRecommendationPool() {
    const lists = await Promise.all(STARTER_TERMS.map((term) => searchFoods(term)));
    const pool = new Map();
    for (const list of lists) {
        for (const food of list.slice(0, 3)) {
            pool.set(food.foodId, food);
        }
    }
    return Array.from(pool.values());
}

module.exports = { searchFoods, getFood, getFeatured, getRecommendationPool };