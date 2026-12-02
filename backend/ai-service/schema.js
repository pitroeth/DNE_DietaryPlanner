//The JSON schema for the AI's final answer, plus a small validator.
//The same shape is documented in ai-service/openapi.yaml and api-gateway/openapi.yaml.
//The model only picks foods, grams and days. Names and nutrition numbers are filled in by
//the service from real tool results (see agent.js), so the model cannot invent them.

const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"];

//What the model is asked to return (JSON mode on Groq)
const MODEL_OUTPUT_SCHEMA = {
    type: "object",
    required: ["summary", "meals"],
    properties: {
        summary: { type: "string", minLength: 1, maxLength: 600 },
        meals: {
            type: "array",
            maxItems: 28,
            items: {
                type: "object",
                required: ["date", "mealType", "items"],
                properties: {
                    date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
                    mealType: { type: "string", enum: MEAL_TYPES },
                    items: {
                        type: "array",
                        minItems: 1,
                        maxItems: 6,
                        items: {
                            type: "object",
                            required: ["foodId", "grams"],
                            properties: {
                                foodId: { type: "integer" },
                                grams: { type: "number", minimum: 1, maximum: 1500 },
                                note: { type: "string", maxLength: 200 },
                            },
                        },
                    },
                },
            },
        },
    },
};

//What the API returns after the service has filled in real data
const RESPONSE_SCHEMA = {
    type: "object",
    required: ["summary", "meals", "dailyTotals", "warnings", "toolsUsed", "aiGenerated", "mode"],
    properties: {
        summary: { type: "string", minLength: 1 },
        meals: {
            type: "array",
            items: {
                type: "object",
                required: ["date", "mealType", "items", "totalCalories"],
                properties: {
                    date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
                    mealType: { type: "string", enum: MEAL_TYPES },
                    totalCalories: { type: "number" },
                    items: {
                        type: "array",
                        items: {
                            type: "object",
                            required: ["foodId", "name", "grams", "calories", "protein", "fat", "carbs"],
                            properties: {
                                foodId: { type: "integer" },
                                name: { type: "string" },
                                grams: { type: "number" },
                                calories: { type: "number" },
                                protein: { type: "number" },
                                fat: { type: "number" },
                                carbs: { type: "number" },
                                note: { type: "string" },
                            },
                        },
                    },
                },
            },
        },
        dailyTotals: {
            type: "array",
            items: {
                type: "object",
                required: ["date", "calories"],
                properties: {
                    date: { type: "string" },
                    calories: { type: "number" },
                },
            },
        },
        calorieGoal: { type: "integer" },
        warnings: { type: "array", items: { type: "string" } },
        toolsUsed: { type: "array", items: { type: "string" } },
        aiGenerated: { type: "boolean", enum: [true] },
        mode: { type: "string", enum: ["live", "mock"] },
    },
};

//Checks a value against a schema. Supports the parts of JSON Schema used above.
//Returns a list of problems (empty means valid).
function validate(value, schema, path = "$") {
    const errors = [];
    const type = schema.type;
    if (type === "object") {
        if (value === null || typeof value !== "object" || Array.isArray(value)) {
            return [path + " must be an object"];
        }
        for (const key of schema.required || []) {
            if (value[key] === undefined) {
                errors.push(path + "." + key + " is required");
            }
        }
        for (const key of Object.keys(schema.properties || {})) {
            if (value[key] !== undefined) {
                errors.push(...validate(value[key], schema.properties[key], path + "." + key));
            }
        }
        return errors;
    }
    if (type === "array") {
        if (!Array.isArray(value)) {
            return [path + " must be an array"];
        }
        if (schema.minItems !== undefined && value.length < schema.minItems) {
            errors.push(path + " must have at least " + schema.minItems + " item(s)");
        }
        if (schema.maxItems !== undefined && value.length > schema.maxItems) {
            errors.push(path + " must have at most " + schema.maxItems + " item(s)");
        }
        if (schema.items) {
            value.forEach((item, i) => errors.push(...validate(item, schema.items, path + "[" + i + "]")));
        }
        return errors;
    }
    if (type === "string") {
        if (typeof value !== "string") {
            return [path + " must be a string"];
        }
        if (schema.minLength !== undefined && value.length < schema.minLength) {
            errors.push(path + " is too short");
        }
        if (schema.maxLength !== undefined && value.length > schema.maxLength) {
            errors.push(path + " is too long");
        }
        if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
            errors.push(path + " has the wrong format");
        }
    } else if (type === "integer" || type === "number") {
        if (typeof value !== "number" || !Number.isFinite(value) || (type === "integer" && !Number.isInteger(value))) {
            return [path + " must be " + (type === "integer" ? "a whole number" : "a number")];
        }
        if (schema.minimum !== undefined && value < schema.minimum) {
            errors.push(path + " must be at least " + schema.minimum);
        }
        if (schema.maximum !== undefined && value > schema.maximum) {
            errors.push(path + " must be at most " + schema.maximum);
        }
    } else if (type === "boolean") {
        if (typeof value !== "boolean") {
            return [path + " must be true or false"];
        }
    }
    if (schema.enum && !schema.enum.includes(value)) {
        errors.push(path + " must be one of: " + schema.enum.join(", "));
    }
    return errors;
}

module.exports = { MEAL_TYPES, MODEL_OUTPUT_SCHEMA, RESPONSE_SCHEMA, validate };
