import { createServer } from "node:http";
import handler from "./api/discover.js";
import serve from "serve-handler";
export const server = createServer((req, res) =>
  req.url.split("?")[0] === "/api/discover"
    ? handler(req, res)
    : serve(req, res, { public: "public" }),
).listen(3000, "127.0.0.1", () => console.log("http://127.0.0.1:3000"));
