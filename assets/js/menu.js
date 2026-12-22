const menu = document.querySelector(".menu");
const open = document.querySelector(".menu-open");

open.hidden = false;
open.addEventListener("click", () => menu.showModal());
menu.querySelector(".menu-close").addEventListener("click", () => menu.close());
