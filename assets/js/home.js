import { startScene } from "./scene.js";
import { makeSound } from "./sound.js";

const stage = document.querySelector(".stage");
const role = document.getElementById("role");
const hint = document.getElementById("hint");
const choice = document.getElementById("choice");
const shoot = document.getElementById("shoot"); // for the keyboard; only seen while in focus
const text = JSON.parse(document.getElementById("strings").textContent);
const mute = document.getElementById("sound");
const sound = makeSound();
const HINT_AFTER = 5000; // milliseconds without a shot before saying how
let shots = 0;

function setSound(on) {
  sound.on = on;
  mute.setAttribute("aria-pressed", on);
}

// Private windows may refuse to store anything; then the choice lasts for the visit.
function remembered() {
  try {
    return localStorage.getItem("sound");
  } catch {
    return null;
  }
}
function remember(value) {
  try {
    localStorage.setItem("sound", value);
  } catch {}
}

try {
  const scene = startScene(stage, {
    words: ["EDUARDO", "LONGEN"],
    onShot() {
      role.textContent = text.roles[++shots % text.roles.length];
      hint.hidden = true;
      sound.start();
      mute.hidden = false; // nothing to mute before the first shot
    },
    onLand: sound.play,
  });
  choice.hidden = shoot.hidden = false;
  setTimeout(() => (hint.hidden = shots > 0), HINT_AFTER);

  choice.addEventListener("change", (event) => scene.choose(event.target.value));

  setSound(remembered() !== "off");
  mute.addEventListener("click", async () => {
    setSound(!sound.on);
    remember(sound.on ? "on" : "off");
    await sound.start();
    sound.play([{ speed: 12, pitch: 1, x: 0 }]);
  });

  shoot.addEventListener("click", scene.shoot);
  shoot.addEventListener("focus", scene.aim);
  shoot.addEventListener("blur", scene.cancel);
  shoot.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: [-1.5, 0], ArrowRight: [1.5, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
    if (!step) return;
    event.preventDefault();
    scene.nudge(...step);
  });
} catch (error) {
  // No WebGL: show the name as plain text.
  document.documentElement.classList.remove("blocks");
  console.warn("The block scene could not start:", error);
}
