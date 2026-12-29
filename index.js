import { Hono } from "hono";
import endpoint from "./register.js";

// Vercel recognizes this root-level Hono entry. No nested API folders needed.
const app = new Hono();
app.get("/", (c) => c.html(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>Webinar registration service</title>
</head>
<body>
  <main>
    <h1>Webinar registration service</h1>
    <p>The service page is online. To reserve your seat, visit the <a href="https://www.joymariellc.com/what-if-you-moved-to-vietnam">Vietnam webinar website</a>.</p>
  </main>
</body>
</html>`));
app.all("/api/register", (c) => endpoint.fetch(c.req.raw));
app.notFound((c) => c.json({ok:false,message:"Not found."},404));
app.onError((_error,c) => c.json({ok:false,message:"Registration is temporarily unavailable."},500));
export default app;
