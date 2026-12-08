"use client";

import Image from "next/image";
import { ArrowDown, CalendarDays, ChevronLeft, ChevronRight, Clock3, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatEventDate, type EventInfo } from "@/lib/domain";

const photos = [
  [1, "Gramado do sítio com palmeiras e a casa ao fundo"],
  [5, "Piscina do sítio cercada por árvores"],
  [4, "Vista aberta do gramado e das montanhas"],
  [3, "Área coberta da churrasqueira e mesa de serviço"],
  [6, "Área da piscina com espreguiçadeiras"],
  [2, "Gramado visto da lateral da casa"],
  [7, "Vista do gramado a partir da varanda"],
] as const;

export function Hero({ event }: { event: EventInfo }) {
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [reduced, setReduced] = useState(true);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const advance = (delta: number) => setSlide((index) => (index + delta + photos.length) % photos.length);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(preference.matches);
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (paused || reduced || interacting) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) advance(1);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [paused, reduced, interacting, slide]);

  const [photo, alt] = photos[slide];
  return <section className="hero" aria-label="Fotos do local do encontro" aria-roledescription="carrossel"
    onMouseEnter={() => setInteracting(true)} onMouseLeave={() => setInteracting(false)}
    onFocusCapture={() => setInteracting(true)}
    onBlurCapture={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setInteracting(false); }}
    onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
    onTouchEnd={(e) => {
      const start = touch.current;
      const end = e.changedTouches[0];
      if (start && Math.abs(end.clientX - start.x) > 42 && Math.abs(end.clientX - start.x) > Math.abs(end.clientY - start.y)) {
        setPaused(true);
        advance(end.clientX < start.x ? 1 : -1);
      }
      touch.current = null;
    }}>
    <Image key={photo} src={"/fotos/sitio-" + photo + ".webp"} alt={alt} fill
      sizes="(max-width: 680px) 100vw, (max-width: 1080px) 94vw, 1024px" preload={slide === 0} className="hero-photo" />
    <div className="hero-shade" />
    <button type="button" aria-label="Foto anterior" className="hero-control hero-prev" onClick={() => advance(-1)}><ChevronLeft size={24} /></button>
    <button type="button" aria-label="Próxima foto" className="hero-control hero-next" onClick={() => advance(1)}><ChevronRight size={24} /></button>
    {!reduced && <button type="button" aria-label={paused ? "Retomar carrossel" : "Pausar carrossel"}
      className="hero-control hero-pause" onClick={() => setPaused(!paused)}>{paused ? <Play size={17} /> : <Pause size={17} />}</button>}
    <div className="hero-copy">
      <div className="hero-date"><CalendarDays size={17} /> <time dateTime={event.event_date}>{formatEventDate(event.event_date)}</time>
        {event.event_time && <><Clock3 size={17} /> <time>{event.event_time.slice(0, 5)}</time></>}</div>
      <h1>Nosso encontro<br className="hidden sm:block" /> está chegando!</h1>
      <p>Confirme sua presença e venha curtir esse dia com a gente.</p>
      <a href="#confirmacao" className="btn primary">Confirmar presença <ArrowDown size={17} /></a>
    </div>
    <div className="hero-dots" aria-label="Selecionar foto">
      {photos.map(([id], index) => <button key={id} type="button" aria-label={"Foto " + (index + 1) + " de " + photos.length}
        aria-current={slide === index ? "true" : undefined} onClick={() => setSlide(index)}><span /></button>)}
    </div>
  </section>;
}
