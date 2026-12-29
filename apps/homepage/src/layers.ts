/** Scrolling takes a poster apart into its layers and walks through them. */
import { smooth } from "./glyphs";

export function initLayers(section: HTMLElement) {
    const stack = section.querySelector<HTMLElement>(".stack")!;
    const steps = [...section.querySelectorAll<HTMLElement>(".step")];
    const plates = [...section.querySelectorAll<HTMLElement>(".plate")];
    const pins = plates.map((plate) => plate.querySelector<HTMLElement>("i")!);
    const labels = [...section.querySelectorAll<HTMLElement>(".callout")];
    const board = section.querySelector<HTMLElement>(".board")!;
    const rail = section.querySelector<HTMLElement>(".steps")!;
    const still = matchMedia("(prefers-reduced-motion: reduce)");

    let queued = false;
    const update = () => {
        queued = false;
        const middle = innerHeight * (innerWidth < 900 ? 0.72 : 0.5);
        const box = rail.getBoundingClientRect();
        const along = Math.min(1, Math.max(0, (middle - box.top) / box.height));
        rail.style.setProperty("--along", String(along));

        // Flat at first, then it tips back and the layers lift off
        const apart = still.matches
            ? 1
            : smooth(innerHeight * 0.55, -innerHeight * 0.1, box.top);
        stack.style.setProperty("--apart", apart.toFixed(3));

        let active = 0;
        steps.forEach((step, i) => {
            if (step.getBoundingClientRect().top < middle) active = i;
        });
        const around = board.getBoundingClientRect();
        steps.forEach((step, i) => {
            step.classList.toggle("on", i === active);
            plates[i].classList.toggle("on", i === active);
            labels[i].classList.toggle("on", i === active);
            const pin = pins[i].getBoundingClientRect();
            labels[i].style.translate =
                `${pin.left - around.left}px ${pin.top - around.top}px`;
        });
        board.classList.toggle("labelled", apart > 0.85);
    };
    const queue = () => {
        if (!queued) requestAnimationFrame(update);
        queued = true;
    };
    addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    update();
}
