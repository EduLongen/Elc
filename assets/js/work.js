import { offsetOf, sharedHours } from "./logic/overlap.js";

const { overlap } = JSON.parse(document.getElementById("strings").textContent);
const lang = document.documentElement.lang;
const home = "America/Sao_Paulo";

const hours = sharedHours(-new Date().getTimezoneOffset(), offsetOf(home));
const line = hours === 0 ? "none" : hours === 1 ? "one" : "some";
document.getElementById("overlap").textContent = overlap[line]
  .replace("{time}", new Date().toLocaleTimeString(lang, { timeZone: home, hour: "numeric", minute: "2-digit" }))
  .replace("{hours}", hours.toLocaleString(lang));
