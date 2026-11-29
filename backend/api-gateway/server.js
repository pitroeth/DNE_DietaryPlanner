//API Gateway
//code written by Ethan Pitroff

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const express = require("express");
const swaggerUi = require("swagger-ui-express");
const YAML = require("yaml");

const app = express();
const PORT = process.env.PORT || 4000;

//where each service exists
const SERVICES = {
    "search-service": process.env.SEARCH_SERVICE_URL || "http://localhost:4001",
    "user-data-service": process.env.USER_SERVICE_URL || "http://localhost:4002",
    "ai-service": process.env.AI_SERVICE_URL || "http://localhost:4003",
};

//Which service owns each URL (written without the "/api" part)
//The first match wins, so "/foods/recent" must stay above "/foods"
const ROUTES = [
    { prefix: "/foods/recent", service: "user-data-service" },
    { prefix: "/foods", service: "search-service" },
    { prefix: "/recommendations", service: "search-service" },
    { prefix: "/favorites", service: "user-data-service" },
    { prefix: "/plan", service: "user-data-service" },
    { prefix: "/preferences", service: "user-data-service" },
    { prefix: "/ai", service: "ai-service" },
];

//internal key the gateway sends to every service, stays on the server and doesn't get sent to the browser
const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY;
if (!INTERNAL_API_KEY) {
    console.warn("WARNING: INTERNAL_API_KEY is not set. The services will answer 401");
}
const SERVICE_TIMEOUT_MS = Number(process.env.SERVICE_TIMEOUT_MS) || 10000;
const AI_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS) || 60000;

//SwaggerUI at /docs for API documentation
const openApiSpec = YAML.parse(fs.readFileSync(path.join(__dirname, "openapi.yaml"), "utf8"));
app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));

app.use(express.json());

//request log
app.use((req, res, next) => {
    console.log(req.method + " " + req.originalUrl);
    next();
});

//returns a handler that forwards the request to one service
//helper method
function forwardTo(serviceName, timeoutMs = SERVICE_TIMEOUT_MS) {
    return async (req, res) => {
        const url = SERVICES[serviceName] + req.originalUrl.replace(/^\/api/, "");
        const headers = {};
        if (INTERNAL_API_KEY) {
            headers["x-api-key"] = INTERNAL_API_KEY;
        }
        const options = {
            method: req.method,
            headers: headers,
            signal: AbortSignal.timeout(timeoutMs),
        };
        if (req.body && Object.keys(req.body).length > 0) {
            headers["Content-Type"] = "application/json";
            options.body = JSON.stringify(req.body);
        }
        try {
            const response = await fetch(url, options);
            const body = await response.text();
            const contentType = response.headers.get("content-type");
            if (contentType) {
                res.set("Content-Type", contentType);
            }
            res.status(response.status).send(body);
        } catch (err) {
            console.error("Could not reach " + serviceName + " (" + url + "): " + err.message);
            res.status(502).json({
                error: "The API Gateway could not reach the " + serviceName + ".",
            });
        }
    };
}

// /api/health, reports if a service is up, 503 if down
app.get("/api/health", async (req, res) => {
    const services = {};
    let allUp = true;
    for (const name in SERVICES) {
        try {
            const response = await fetch(SERVICES[name] + "/health", { signal: AbortSignal.timeout(2000) });
            if (response.ok) {
                services[name] = "up";
            } else {
                services[name] = "down";
                allUp = false;
            }
        } catch (err) {
            services[name] = "down";
            allUp = false;
        }
    }
    if (allUp) {
        return res.json({ status: "ok", gateway: "up", services: services });
    }
    res.status(503).json({ status: "error", gateway: "up", services: services });
});

// Every other /api request is forwarded to the service that owns it, and the service's status code and body are sent back unchanged
app.use("/api", async (req, res, next) => {
    // Find the service for this URL
    let serviceName = null;
    for (const route of ROUTES) {
        if (req.path === route.prefix || req.path.startsWith(route.prefix + "/")) {
            serviceName = route.service;
            break;
        }
    }
    if (serviceName === null) {
        return next();
    }
    ///api/foods/search?search=rice becomes <service>/foods/search?search=rice
    const url = SERVICES[serviceName] + req.originalUrl.replace(/^\/api/, "");
    let timeoutMs = SERVICE_TIMEOUT_MS;
    if (serviceName === "ai-service") {
        timeoutMs = AI_TIMEOUT_MS;
    }
    const headers = {};
    if (INTERNAL_API_KEY) {
        headers["x-api-key"] = INTERNAL_API_KEY;
    }
    const options = {
        method: req.method,
        headers: headers,
        signal: AbortSignal.timeout(timeoutMs),
    };
    if (req.body && Object.keys(req.body).length > 0) {
        headers["Content-Type"] = "application/json";
        options.body = JSON.stringify(req.body);
    }
    try {
        const response = await fetch(url, options);
        const body = await response.text();
        const contentType = response.headers.get("content-type");
        if (contentType) {
            res.set("Content-Type", contentType);
        }
        const retryAfter = response.headers.get("retry-after");
        if (retryAfter) {
            res.set("Retry-After", retryAfter);
        }
        res.status(response.status).send(body);
    } catch (err) {
        // The service is down, refused the connection, or took too long.
        console.error("Could not reach " + serviceName + " (" + url + "): " + err.message);
        res.status(502).json({
            error: "The API Gateway could not reach the " + serviceName + ".",
        });
    }
});

//unknown routes
app.use((req, res) => {
    res.status(404).json({ error: "Route not found: " + req.method + " " + req.originalUrl });
});

//catch all error handling
app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ error: "Request body is not valid JSON." });
    }
    console.error(err);
    res.status(500).json({ error: "Internal server error." });
});

app.listen(PORT, () => {
    console.log("API gateway is running.");
    console.log("Open: http://localhost:" + PORT);
    console.log("API docs: http://localhost:" + PORT + "/docs");
});