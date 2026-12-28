import AOS from "aos";
import "aos/dist/aos.css";

export function startAos(): void {
  AOS.init({
    once: true,
    easing: "ease-out-cubic",
    duration: 1000,
    offset: 50,
  });
}
