import "./styles.css";
import { ScrapBattlersApp } from "./ui/app";

const root = document.querySelector<HTMLDivElement>("#app");
if (!root) throw new Error("App root not found");

new ScrapBattlersApp(root).start();
