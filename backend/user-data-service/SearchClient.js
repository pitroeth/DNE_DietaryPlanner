//Asks the search-service for a food (GET /foods/:foodId) with the internal key
//This is the only way this service learns about foods, it never reads the search-service database

const SEARCH_URL = process.env.SEARCH_SERVICE_URL || "http://localhost:4001";
const SEARCH_TIMEOUT_MS = Number(process.env.SEARCH_TIMEOUT_MS) || 8000;

// Builds an error that the error handler in server.js turns into a response
function makeError(status, message, retryAfter) {
    const err = new Error(message);
    err.status = status;
    err.retryAfter = retryAfter;
    return err;
}

//Returns the food, or throws an error with the status to send back:
//404 the search-service has no match
//429 USDA is rate limiting the search-service 
//503 the search-service could not be reached or failed
async function getFood(foodId) {
    let response;
    try {
        response = await fetch(SEARCH_URL + "/foods/" + foodId, {
            headers: { "x-api-key": process.env.INTERNAL_API_KEY || "" },
            signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
        });
    } catch (err) {
        console.error("search-service request failed: " + err.name);
        throw makeError(503, "The search-service could not be reached.");
    }
    let body = null;
    try {
        body = await response.json();
    } catch (err) {
    }
    if (response.ok && body && Number.isInteger(body.foodId)) {
        return body;
    }
    if (response.status === 404) {
        throw makeError(404, "Food '" + foodId + "' was not found.");
    }
    if (response.status === 429) {
        throw makeError(429, "The food database rate limit was reached. Try again later.", response.headers.get("retry-after"));
    }
    //401 here means the two services have different INTERNAL_API_KEY
    console.error("search-service responded with status " + response.status + ". If this is 401, check INTERNAL_API_KEY.");
    throw makeError(503, "The search-service is unavailable.");
}
module.exports = { getFood };