import express from "express";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number.parseInt(process.env.PORT || "3000", 10);

app.disable("x-powered-by");
app.use((_request, response, next) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Referrer-Policy", "no-referrer");
  next();
});

app.get("/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.use(express.static(path.join(currentDirectory, "public")));

app.use((_request, response) => {
  response.status(404).type("text/plain").send("No encontrado");
});

export { app };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  app.listen(port, () => {
    console.log(`Mini Inventario disponible en http://localhost:${port}`);
  });
}
