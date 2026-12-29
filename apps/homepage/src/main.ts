import { initCharts } from "./charts";
import { initFlower } from "./flower";
import { GLYPH_FONT } from "./glyphs";
import { initLayers } from "./layers";
import { initPortrait } from "./portrait";

const find = <T extends HTMLElement>(selector: string) =>
    document.querySelector<T>(selector)!;

// The drawings are made of this font, so wait for it. If it never arrives,
// they fall back to the system's monospace.
document.fonts
    .load(`11px ${GLYPH_FONT}`)
    .catch(() => {})
    .then(() => {
        initFlower(find<HTMLCanvasElement>("#flower"), find("#typed"));
        initPortrait(find<HTMLCanvasElement>("#portrait"));
    });

initLayers(find("#layers"));
initCharts();
initTabs();
initReel();
pickSystem();

/** The product window: one screenshot at a time, with arrow keys between tabs. */
function initTabs() {
    const tabs = [...document.querySelectorAll<HTMLElement>('[role="tab"]')];
    const show = (next: HTMLElement) => {
        for (const tab of tabs) {
            const on = tab === next;
            tab.ariaSelected = String(on);
            tab.tabIndex = on ? 0 : -1;
            document.getElementById(
                tab.getAttribute("aria-controls")!,
            )!.hidden = !on;
        }
    };
    tabs.forEach((tab, i) => {
        tab.addEventListener("click", () => show(tab));
        tab.addEventListener("keydown", (event) => {
            const step =
                { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[
                    event.key
                ] ?? 0;
            if (!step) return;
            event.preventDefault();
            const next = tabs[(i + step + tabs.length) % tabs.length];
            show(next);
            next.focus();
        });
    });
}

/** The template reel: whichever card is in the middle gets its colour back. */
function initReel() {
    const reel = find("#reel");
    const cards = [...reel.children] as HTMLElement[];
    const middle = () => {
        const center = reel.scrollLeft + reel.clientWidth / 2;
        const distance = (card: HTMLElement) =>
            Math.abs(card.offsetLeft + card.offsetWidth / 2 - center);
        return cards.reduce((a, b) => (distance(b) < distance(a) ? b : a));
    };
    const mark = () => {
        const on = middle();
        for (const card of cards) card.classList.toggle("on", card === on);
    };
    const center = (card: HTMLElement, behavior: ScrollBehavior) =>
        reel.scrollTo({
            left: card.offsetLeft + (card.offsetWidth - reel.clientWidth) / 2,
            behavior,
        });
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const move = (step: number) => {
        const next = cards[cards.indexOf(middle()) + step];
        if (next) center(next, still.matches ? "instant" : "smooth");
    };
    reel.addEventListener("scroll", mark, { passive: true });
    find("#reel-back").addEventListener("click", () => move(-1));
    find("#reel-on").addEventListener("click", () => move(1));
    center(cards[Math.floor(cards.length / 2)], "instant");
    mark();
}

/** Point visitors at their own build. Phones report Linux or Mac too, so skip them. */
function pickSystem() {
    const agent = navigator.userAgent;
    const phone =
        /Android|iPhone|iPad|Mobile/.test(agent) ||
        (/Mac/.test(agent) && navigator.maxTouchPoints > 1);
    const system = phone ? null : agent.match(/Windows|Mac|Linux/)?.[0];
    if (!system) return;
    const names = { Windows: "Windows", Mac: "Apple silicon", Linux: "Linux" };
    find("#hero-download").textContent =
        `Download for ${names[system as keyof typeof names]}`;
    find(`#build-${system.toLowerCase()}`).classList.add("yours");
}
