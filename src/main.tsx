import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { HelpPage } from "./Help";
import { Startup } from "./Startup";
import "./index.css";
import "./cfop.css";
import "./studio.css";

const help = new URLSearchParams(location.search).get("mode") === "help";
if (help) document.title = "使用帮助 · 魔方栈 Cuber";
const Site = lazy(() => import("./index"));
createRoot(document.getElementById("app")!).render(
  <Suspense fallback={<Startup />}>{help ? <HelpPage /> : <Site />}</Suspense>,
);
