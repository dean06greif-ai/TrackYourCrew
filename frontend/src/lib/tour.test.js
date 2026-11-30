import { TOUR_STEPS, placeCard } from "./tour";

describe("Tutorial-Schritte", () => {
  test("erster Schritt begrüßt ohne Ziel", () => {
    expect(TOUR_STEPS[0]).toMatchObject({ id: "welcome", target: null });
  });

  test("jeder Schritt hat eine Seite, keiner zwingt zu einer Aktion", () => {
    TOUR_STEPS.forEach((s) => {
      expect(["dashboard", "settings"]).toContain(s.page);
      expect(s.advance).toBeUndefined();
    });
  });

  test("Reihenfolge: erst Dashboard, dann Übungen anlegen, dann eintragen und Crew", () => {
    const ids = TOUR_STEPS.map((s) => s.id);
    expect(ids.indexOf("card")).toBeLessThan(ids.indexOf("exercises"));
    expect(ids.indexOf("exercises")).toBeLessThan(ids.indexOf("log"));
    expect(ids[ids.length - 1]).toBe("crew");
  });

  test("Ziele, die erst geöffnet werden müssen, sagen das", () => {
    const byId = Object.fromEntries(TOUR_STEPS.map((s) => [s.id, s]));
    expect(byId.form.needs).toBe("log");
    expect(byId.log.needs).toBe("log-closed");
    expect(byId.crew.needs).toBe("crew");
    expect(byId.flip.demo).toBe("doubletap");
  });
});

describe("Platz der Erklärkarte", () => {
  const vp = { w: 1200, h: 800 };
  const card = { w: 340, h: 200 };
  test("unter dem Ziel, wenn Platz", () => {
    const p = placeCard({ left: 100, top: 100, width: 300, height: 200 }, card, vp);
    expect(p.top).toBeGreaterThanOrEqual(300);
  });
  test("über dem Ziel, wenn unten kein Platz", () => {
    const p = placeCard({ left: 100, top: 500, width: 300, height: 200 }, card, vp);
    expect(p.top + card.h).toBeLessThanOrEqual(500);
  });
  test("daneben bei hohem Ziel am breiten Bildschirm", () => {
    const p = placeCard({ left: 50, top: 50, width: 600, height: 700 }, card, vp);
    expect(p.left).toBeGreaterThanOrEqual(650);
  });
});
