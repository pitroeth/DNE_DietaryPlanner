//The user-data-service SQLite database
//There is no login, so everything belongs to one demo user
//OPTIONAL TODO: figure out login stuff if I have the time
//Written by Ethan Pitroff

const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(process.env.USER_DB_PATH || path.join(__dirname, "user-data.db"));

//favorites, plan_entries and recent_views keep a copy of the food's name and
//calories, so these lists still work when the search-service or USDA is down
db.exec(`
    CREATE TABLE IF NOT EXISTS preferences (
        id          INTEGER PRIMARY KEY CHECK (id = 1),
        calorieGoal INTEGER NOT NULL,
        dietType    TEXT NOT NULL,
        exclusions  TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS favorites (
        favoriteId      INTEGER PRIMARY KEY AUTOINCREMENT,
        foodId          INTEGER NOT NULL UNIQUE,
        name            TEXT NOT NULL,
        caloriesPer100g REAL NOT NULL,
        savedAt         TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS plan_entries (
        entryId         INTEGER PRIMARY KEY AUTOINCREMENT,
        foodId          INTEGER NOT NULL,
        name            TEXT NOT NULL,
        caloriesPer100g REAL NOT NULL,
        date            TEXT NOT NULL,
        grams           REAL NOT NULL
    );
    CREATE INDEX IF NOT EXISTS plan_entries_date ON plan_entries (date);
    CREATE TABLE IF NOT EXISTS recent_views (
        foodId          INTEGER PRIMARY KEY,
        name            TEXT NOT NULL,
        dataType        TEXT,
        category        TEXT,
        caloriesPer100g REAL NOT NULL,
        proteinPer100g  REAL NOT NULL,
        fatPer100g      REAL NOT NULL,
        carbsPer100g    REAL NOT NULL,
        dietTags        TEXT NOT NULL,
        viewedAt        INTEGER NOT NULL
    );
`);

//The demo user starts with default settings
db.prepare("INSERT OR IGNORE INTO preferences (id, calorieGoal, dietType, exclusions) VALUES (1, 2000, 'none', '[]')").run();
const RECENT_LIMIT = 10;

//preferences
function getPreferences() {
    const row = db.prepare("SELECT * FROM preferences WHERE id = 1").get();
    return { calorieGoal: row.calorieGoal, dietType: row.dietType, exclusions: JSON.parse(row.exclusions) };
}

function savePreferences(preferences) {
    db.prepare("UPDATE preferences SET calorieGoal = ?, dietType = ?, exclusions = ? WHERE id = 1").run(
        preferences.calorieGoal,
        preferences.dietType,
        JSON.stringify(preferences.exclusions)
    );
    return getPreferences();
}

//favorites
function listFavorites() {
    return db.prepare("SELECT * FROM favorites ORDER BY favoriteId DESC").all();
}

function getFavoriteByFoodId(foodId) {
    return db.prepare("SELECT * FROM favorites WHERE foodId = ?").get(foodId);
}

function addFavorite(food) {
    const result = db
        .prepare("INSERT INTO favorites (foodId, name, caloriesPer100g, savedAt) VALUES (?, ?, ?, ?)")
        .run(food.foodId, food.name, food.caloriesPer100g, new Date().toISOString());
    return db.prepare("SELECT * FROM favorites WHERE favoriteId = ?").get(result.lastInsertRowid);
}

// Returns true if a favorite was removed
function removeFavorite(foodId) {
    return db.prepare("DELETE FROM favorites WHERE foodId = ?").run(foodId).changes > 0;
}

//weekly planner
function listEntries(firstDate, lastDate) {
    return db
        .prepare("SELECT * FROM plan_entries WHERE date >= ? AND date <= ? ORDER BY date, entryId")
        .all(firstDate, lastDate);
}

function getEntry(entryId) {
    return db.prepare("SELECT * FROM plan_entries WHERE entryId = ?").get(entryId);
}

function addEntry(food, date, grams) {
    const result = db
        .prepare("INSERT INTO plan_entries (foodId, name, caloriesPer100g, date, grams) VALUES (?, ?, ?, ?, ?)")
        .run(food.foodId, food.name, food.caloriesPer100g, date, grams);
    return getEntry(result.lastInsertRowid);
}

function updateEntry(entryId, date, grams) {
    db.prepare("UPDATE plan_entries SET date = ?, grams = ? WHERE entryId = ?").run(date, grams, entryId);
    return getEntry(entryId);
}

// Returns true if an entry was removed
function removeEntry(entryId) {
    return db.prepare("DELETE FROM plan_entries WHERE entryId = ?").run(entryId).changes > 0;
}

//recents
function listRecent() {
    const rows = db.prepare("SELECT * FROM recent_views ORDER BY viewedAt DESC, rowid DESC LIMIT ?").all(RECENT_LIMIT);
    return rows.map((row) => ({
        foodId: row.foodId,
        name: row.name,
        dataType: row.dataType,
        category: row.category,
        caloriesPer100g: row.caloriesPer100g,
        proteinPer100g: row.proteinPer100g,
        fatPer100g: row.fatPer100g,
        carbsPer100g: row.carbsPer100g,
        dietTags: JSON.parse(row.dietTags),
    }));
}

//Viewing a food again moves it to the top. Only the newest RECENT_LIMIT are kept
function addRecent(food) {
    const save = db.transaction(() => {
        db.prepare(
            `INSERT OR REPLACE INTO recent_views
                (foodId, name, dataType, category, caloriesPer100g, proteinPer100g, fatPer100g, carbsPer100g, dietTags, viewedAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
            food.foodId,
            food.name,
            food.dataType,
            food.category,
            food.caloriesPer100g,
            food.proteinPer100g,
            food.fatPer100g,
            food.carbsPer100g,
            JSON.stringify(food.dietTags || []),
            Date.now()
        );
        db.prepare(
            "DELETE FROM recent_views WHERE foodId NOT IN (SELECT foodId FROM recent_views ORDER BY viewedAt DESC, rowid DESC LIMIT ?)"
        ).run(RECENT_LIMIT);
    });
    save();
}

module.exports = {
    getPreferences,
    savePreferences,
    listFavorites,
    getFavoriteByFoodId,
    addFavorite,
    removeFavorite,
    listEntries,
    getEntry,
    addEntry,
    updateEntry,
    removeEntry,
    listRecent,
    addRecent,
};