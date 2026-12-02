//Run with: npm test   (uses Node's built-in test runner, no extra packages, no Groq key needed)
const test = require("node:test");
const assert = require("node:assert");

process.env.INTERNAL_API_KEY = "test-key";
process.env.GROQ_API_KEY = "fake-groq-key";
const { planWithAi } = require("../agent");

const CHICKEN = { foodId: 171477, name: "Chicken breast, roasted", category: "Poultry Products", caloriesPer100g: 165, proteinPer100g: 31, fatPer100g: 3.6, carbsPer100g: 0, dietTags: ["high-protein"] };
const RICE = { foodId: 168880, name: "Rice, brown, cooked", category: "Cereal Grains", caloriesPer100g: 123, proteinPer100g: 2.7, fatPer100g: 1, carbsPer100g: 25.6, dietTags: ["vegetarian"] };
const REQUEST = { message: "Plan two dinners", weekStart: "2026-11-29", calorieGoal: 2000 };

const realFetch = global.fetch;
test.afterEach(() => { global.fetch = realFetch; });

function jsonResponse(status, body, headers = {}) {
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

//Pretends to be the search-service and Groq. groqScript is a list of messages Groq will return in order.
function stub({ groqScript = [], searchStatus = 200, groqStatus = 200 }) {
    const calls = { groq: 0, search: [] };
    global.fetch = async (url, options = {}) => {
        const u = String(url);
        if (u.includes("api.groq.com")) {
            calls.groq++;
            if (groqStatus !== 200) {
                return jsonResponse(groqStatus, { error: { message: "nope" } }, groqStatus === 429 ? { "retry-after": "7" } : {});
            }
            const message = groqScript.shift();
            return jsonResponse(200, { choices: [{ message }] });
        }
        calls.search.push({ url: u, key: options.headers && options.headers["x-api-key"] });
        if (searchStatus !== 200) {
            return jsonResponse(searchStatus, { error: "search down" });
        }
        return jsonResponse(200, { count: 2, results: [CHICKEN, RICE] });
    };
    return calls;
}

const toolCall = (name, args) => ({ role: "assistant", content: null, tool_calls: [{ id: "c1", type: "function", function: { name, arguments: JSON.stringify(args) } }] });
const finalJson = (obj) => ({ role: "assistant", content: JSON.stringify(obj) });

test("live: tool call, grounded answer, numbers computed from real data", async () => {
    const calls = stub({
        groqScript: [
            toolCall("get_recommendations", { diet: "high-protein" }),
            finalJson({
                summary: "Two dinners.",
                meals: [{ date: "2026-11-30", mealType: "dinner", items: [{ foodId: 171477, grams: 200, note: "lean protein" }, { foodId: 168880, grams: 150 }] }],
            }),
        ],
    });
    const out = await planWithAi(REQUEST);
    assert.deepStrictEqual(out.toolsUsed, ["get_recommendations"]);
    assert.strictEqual(out.aiGenerated, true);
    assert.strictEqual(out.mode, "live");
    assert.strictEqual(out.meals[0].items[0].name, "Chicken breast, roasted");
    assert.strictEqual(out.meals[0].items[0].calories, 330);
    assert.strictEqual(out.meals[0].totalCalories, 330 + 185);
    assert.ok(calls.search[0].url.includes("/recommendations?diet=high-protein"));
    assert.strictEqual(calls.search[0].key, "test-key");
});

test("live: invented foodId and out-of-week dates are removed with warnings", async () => {
    stub({
        groqScript: [
            toolCall("search_foods", { query: "chicken" }),
            finalJson({
                summary: "Plan.",
                meals: [
                    { date: "2026-11-30", mealType: "dinner", items: [{ foodId: 171477, grams: 100 }, { foodId: 999999, grams: 100 }] },
                    { date: "2027-01-05", mealType: "lunch", items: [{ foodId: 171477, grams: 100 }] },
                ],
            }),
        ],
    });
    const out = await planWithAi(REQUEST);
    assert.strictEqual(out.meals.length, 1);
    assert.strictEqual(out.meals[0].items.length, 1);
    assert.ok(out.warnings.some((w) => w.includes("999999")));
    assert.ok(out.warnings.some((w) => w.includes("outside the selected week")));
});

test("live: a plan made only of invented foods is rejected", async () => {
    stub({ groqScript: [toolCall("search_foods", { query: "x" }), finalJson({ summary: "s", meals: [{ date: "2026-11-30", mealType: "dinner", items: [{ foodId: 5, grams: 100 }] }] })] });
    await assert.rejects(planWithAi(REQUEST), (err) => err.status === 502);
});

test("live: step limit stops a model that never stops calling tools", async () => {
    process.env.AI_MAX_STEPS = "3";
    const script = Array.from({ length: 10 }, () => toolCall("search_foods", { query: "egg" }));
    script.push(finalJson({ summary: "s", meals: [] }));
    const calls = stub({ groqScript: script });
    try {
        await planWithAi(REQUEST).catch(() => {});
        //3 tool rounds, then at most one repair call
        assert.ok(calls.groq <= 4, "Groq was called " + calls.groq + " times");
    } finally {
        delete process.env.AI_MAX_STEPS;
    }
});

test("live: bad JSON is repaired once, then accepted", async () => {
    stub({
        groqScript: [
            toolCall("search_foods", { query: "chicken" }),
            { role: "assistant", content: "Here is your plan!" },
            finalJson({ summary: "Fixed.", meals: [{ date: "2026-12-01", mealType: "lunch", items: [{ foodId: 171477, grams: 100 }] }] }),
        ],
    });
    const out = await planWithAi(REQUEST);
    assert.strictEqual(out.summary, "Fixed.");
});

test("live: Groq rate limit becomes a 429 with Retry-After", async () => {
    stub({ groqStatus: 429 });
    await assert.rejects(planWithAi(REQUEST), (err) => err.status === 429 && err.retryAfter === "7");
});

test("live: Groq outage becomes a 503", async () => {
    stub({ groqStatus: 500 });
    await assert.rejects(planWithAi(REQUEST), (err) => err.status === 503);
});

test("live: when every data tool fails, the real error is reported, not a guess", async () => {
    stub({ searchStatus: 503, groqScript: [toolCall("search_foods", { query: "egg" }), finalJson({ summary: "s", meals: [] })] });
    await assert.rejects(planWithAi(REQUEST), (err) => err.status === 503);
});

test("mock mode: no Groq call, real tool data, schema-valid response", async () => {
    process.env.AI_MODE = "mock";
    try {
        const calls = stub({});
        const out = await planWithAi(REQUEST);
        assert.strictEqual(calls.groq, 0);
        assert.strictEqual(out.mode, "mock");
        assert.ok(out.toolsUsed.includes("get_recommendations"));
        assert.ok(out.meals.length > 0);
    } finally {
        delete process.env.AI_MODE;
    }
});

test("mock mode: falls back to sample foods when the search service is down", async () => {
    process.env.AI_MODE = "mock";
    try {
        stub({ searchStatus: 503 });
        const out = await planWithAi({ ...REQUEST, dietType: "vegan" });
        assert.ok(out.meals.length > 0);
        assert.ok(out.warnings.some((w) => w.includes("sample foods")));
    } finally {
        delete process.env.AI_MODE;
    }
});
