// Writes the first screen into windows/check/index.html so it paints before
// any JavaScript loads (slow mobile connections). Run after changing the
// problem cards: node windows/check/tools/prerender.mjs
// The app re-renders the same markup once its scripts load; the test suite
// fails if the two ever differ.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { firstScreenHTML } from "../js/ui/first-screen.js";

const file = fileURLToPath(new URL("../index.html", import.meta.url));
const START = "<!-- prerender:start -->", END = "<!-- prerender:end -->";
const html = readFileSync(file, "utf8");
const a = html.indexOf(START), b = html.indexOf(END);
if (a < 0 || b < a) throw new Error("prerender markers not found in index.html");
writeFileSync(file, html.slice(0, a + START.length) + "\n" + firstScreenHTML() + "\n" + html.slice(b));
console.log("first screen prerendered into", file);
