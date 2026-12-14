// Local carousel based on the imported homepage widget 480.
(function () {
document.querySelectorAll("[data-cb-slider]").forEach((hero, index) => {
if (hero.dataset.heroInitialized) return;
hero.dataset.heroInitialized = "true";
const id = "home-hero-widget-" + index;
hero.querySelector(".home-hero__viewport").id = id;
hero
.querySelectorAll("[aria-controls]")
.forEach((control) => control.setAttribute("aria-controls", id));
const viewport = hero.querySelector(".home-hero__viewport");
const slides = Array.from(viewport.querySelectorAll(".home-hero__slide"));
if (!slides.length) return;
const previous = hero.querySelector(".home-hero__arrow--prev");
const next = hero.querySelector(".home-hero__arrow--next");
const progress = hero.querySelector(".home-hero__progress");
const playbackLabel = progress.querySelector(".home-hero__playback-label");
const status = hero.querySelector(".home-hero__status");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const slideInterval = 5000;
let currentIndex = 0;
let autoplay = slides.length > 1 && !reducedMotion.matches;
let hovered =
window.matchMedia("(hover: hover)").matches && hero.matches(":hover");
let focused = hero.contains(document.activeElement);
let timer;
let gesture;
let suppressClick = false;
function loadImage(index) {
const picture = slides[index].querySelector("picture");
const image = picture.querySelector("img[data-home-hero-src]");
if (!image) return;
for (const source of picture.querySelectorAll(
"source[data-home-hero-srcset]"
)) {
source.srcset = source.dataset.homeHeroSrcset;
source.removeAttribute("data-home-hero-srcset");
}
image.src = image.dataset.homeHeroSrc;
image.removeAttribute("data-home-hero-src");
}
function scheduleAutoplay() {
window.clearTimeout(timer);
if (autoplay && !hovered && !focused && !gesture && !document.hidden) {
timer = window.setTimeout(() => step(1, false), slideInterval);
}
}
function updatePlayback() {
const label = autoplay
? "Приостановить автопрокрутку"
: "Включить автопрокрутку";
progress.setAttribute("aria-label", label);
playbackLabel.textContent = label;
scheduleAutoplay();
}
function setSlideActive(slide, active) {
slide.classList.toggle("is-current", active);
slide.inert = !active;
slide.setAttribute("aria-hidden", String(!active));
}
function step(direction, announce = true) {
const outgoing = slides[currentIndex];
if (outgoing.contains(document.activeElement)) {
(direction < 0 ? previous : next).focus({ preventScroll: true });
}
currentIndex = (currentIndex + direction + slides.length) % slides.length;
const incoming = slides[currentIndex];
loadImage(currentIndex);
setSlideActive(outgoing, false);
setSlideActive(incoming, true);
loadImage((currentIndex + 1) % slides.length);
progress.style.setProperty("--home-hero-position", currentIndex);
if (announce) {
const title = incoming
.querySelector("h1, h2")
.textContent.trim()
.replace(/\s+/g, " ");
status.textContent = `${currentIndex + 1} из ${slides.length}. ${title}`;
}
scheduleAutoplay();
}
slides.forEach((slide, index) => {
slide.setAttribute("role", "group");
slide.setAttribute("aria-roledescription", "слайд");
slide.setAttribute("aria-label", `${index + 1} из ${slides.length}`);
setSlideActive(slide, index === currentIndex);
});
hero.addEventListener('cb:show-slide', event => {
  const index = Number(event.detail);
  if (!slides[index]) return;
  autoplay = false;
  updatePlayback();
  step(index - currentIndex, false);
});
loadImage(0);
previous.addEventListener("click", () => step(-1));
next.addEventListener("click", () => step(1));
progress.addEventListener("click", () => {
autoplay = !autoplay;
updatePlayback();
});
hero.addEventListener("keydown", (event) => {
if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
return;
if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
event.preventDefault();
step(event.key === "ArrowLeft" ? -1 : 1);
});
hero.addEventListener("pointerenter", (event) => {
if (event.pointerType !== "mouse") return;
hovered = true;
scheduleAutoplay();
});
hero.addEventListener("pointerleave", (event) => {
if (event.pointerType !== "mouse") return;
hovered = false;
scheduleAutoplay();
});
hero.addEventListener("focusin", () => {
focused = true;
scheduleAutoplay();
});
hero.addEventListener("focusout", (event) => {
focused = hero.contains(event.relatedTarget);
scheduleAutoplay();
});
document.addEventListener("visibilitychange", scheduleAutoplay);
reducedMotion.addEventListener("change", (event) => {
if (!event.matches) return;
autoplay = false;
updatePlayback();
});
viewport.addEventListener("pointerdown", (event) => {
if (!event.isPrimary || event.button !== 0) return;
gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
suppressClick = false;
scheduleAutoplay();
});
window.addEventListener("pointerup", (event) => {
if (gesture?.id !== event.pointerId) return;
const dx = event.clientX - gesture.x;
const dy = event.clientY - gesture.y;
gesture = null;
if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) {
suppressClick = true;
step(dx < 0 ? 1 : -1);
} else {
scheduleAutoplay();
}
});
window.addEventListener("pointercancel", (event) => {
if (gesture?.id !== event.pointerId) return;
gesture = null;
scheduleAutoplay();
});
viewport.addEventListener("dragstart", (event) => event.preventDefault());
viewport.addEventListener(
"click",
(event) => {
if (!suppressClick || !event.detail) return;
suppressClick = false;
event.preventDefault();
},
{ capture: true }
);
progress.style.setProperty("--home-hero-count", slides.length);
hero.classList.add("is-ready");
loadImage((currentIndex + 1) % slides.length);
updatePlayback();
});
})();