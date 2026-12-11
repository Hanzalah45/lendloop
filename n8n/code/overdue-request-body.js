// n8n Code node: "Build overdue query"
// One request for the whole run, dated today (UTC) so a re-run on the same day
// produces the same reminder keys and Convex ignores the duplicates.
const today = new Date().toISOString().slice(0, 10);
return [{ json: { reminderDate: today, body: { asOf: today } } }];
