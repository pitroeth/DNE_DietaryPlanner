//TCSS 460 Group 3 Phase 2
//Backend written by Ethan Pitroff
const express = require("express");
const path = require("path");
// fake food data for this prototype
const { foods } = require("./foods");

const app = express();
const PORT = 4000;

app.use(express.json());

//GET /api/foods/search?search=
//search is a keyword matched against the food name
app.get("/api/foods/search", (req, res) => {
    const search = (req.query.search ?? "").toString().trim().toLowerCase();
    if (!search) {
        return res.status(400).json({ error: "Search request cannot be empty"});
    }
    const results = foods.filter((food) => food.name.toLowerCase().includes(search));
    res.json({ search, count: results.length, results});
});

//404 unknown route
app.use((req, res) => {
    res.status(404).json({ error: "Route not found, " + req.method + " " + req.originalUrl });
});


//start
app.listen(PORT, () => {
  console.log("App is running.");
  console.log("Open: http://localhost:" + PORT);
});
