// The search-service's SQLite database. It only holds a cache of USDA
//foods, so it can be deleted at any time and will be rebuilt as people search.
//No other service touches this file; they ask the search-service through the API.
//written by Ethan Pitroff

const Database = require("better-sqlite3");
const path = require("path");
const db = new Database(process.env.CACHE_DB_PATH || path.join(__dirname, "search-cache.db"));

db.exec(`
    CREATE TABLE IF NOT EXISTS foods (
        foodId          INTEGER PRIMARY KEY,
        name            TEXT NOT NULL,
        dataType        TEXT,
        category        TEXT,
        caloriesPer100g REAL NOT NULL,
        proteinPer100g  REAL NOT NULL,
        fatPer100g      REAL NOT NULL,
        carbsPer100g    REAL NOT NULL,
        dietTags        TEXT NOT NULL,
        cachedAt        INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS searches (
        term     TEXT PRIMARY KEY,
        foodIds  TEXT NOT NULL,
        cachedAt INTEGER NOT NULL
    );
`);

const insertFood = db.prepare(`
    INSERT OR REPLACE INTO foods
        (foodId, name, dataType, category, caloriesPer100g, proteinPer100g, fatPer100g, carbsPer100g, dietTags, cachedAt)
    VALUES
        (@foodId, @name, @dataType, @category, @caloriesPer100g, @proteinPer100g, @fatPer100g, @carbsPer100g, @dietTags, @cachedAt)
`);
const selectFood = db.prepare("SELECT * FROM foods WHERE foodId = ?");
const insertSearch = db.prepare("INSERT OR REPLACE INTO searches (term, foodIds, cachedAt) VALUES (?, ?, ?)");
const selectSearch = db.prepare("SELECT * FROM searches WHERE term = ?");

// Turns a database row back into the food object the API returns.
function rowToFood(row) {
    return {
        foodId: row.foodId,
        name: row.name,
        dataType: row.dataType,
        category: row.category,
        caloriesPer100g: row.caloriesPer100g,
        proteinPer100g: row.proteinPer100g,
        fatPer100g: row.fatPer100g,
        carbsPer100g: row.carbsPer100g,
        dietTags: JSON.parse(row.dietTags),
    };
}

// Saves foods (updating any we already had)
function saveFoods(foods) {
    const saveAll = db.transaction((list) => {
        for (const food of list) {
            insertFood.run({ ...food, dietTags: JSON.stringify(food.dietTags), cachedAt: Date.now() });
        }
    });
    saveAll(foods);
}

// Returns one cached food, or null
function getFood(foodId) {
    const row = selectFood.get(foodId);
    if (!row) {
        return null;
    }
    return rowToFood(row);
}

// Saves a search: the foods themselves, plus the order the search returned them in
function saveSearch(term, foods) {
    saveFoods(foods);
    const foodIds = foods.map((food) => food.foodId);
    insertSearch.run(term, JSON.stringify(foodIds), Date.now());
}

//Returns the foods for a search we ran recently, or null if there is no
//fresh cached copy (never searched, too old, or a food row is missing)
function getSearch(term, maxAgeHours) {
    const row = selectSearch.get(term);
    if (!row) {
        return null;
    }
    if (Date.now() - row.cachedAt > maxAgeHours * 60 * 60 * 1000) {
        return null;
    }
    const foods = [];
    for (const foodId of JSON.parse(row.foodIds)) {
        const food = getFood(foodId);
        if (!food) {
            return null;
        }
        foods.push(food);
    }
    return foods;
}

module.exports = { saveFoods, getFood, saveSearch, getSearch };