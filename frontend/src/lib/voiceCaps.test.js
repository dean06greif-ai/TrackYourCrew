// Anzeige: Satz- und Wortgruppen-Anfang groß (Dean 2026-11-30)
import { capFirst, capitalizeSpeech, joinSpeech } from "./voiceLog";

describe("Großschreibung der Anzeige", () => {
  test.each([
    ["heute 10 Klimmzüge", "Heute 10 Klimmzüge"],
    ["10 klimmzüge", "10 klimmzüge"],          // fängt mit Zahl an: nichts ändern
    ["„und 20 Liegestütze", "„Und 20 Liegestütze"],
    ["über 5 km", "Über 5 km"],
    ["", ""],
  ])("capFirst %s", (a, b) => expect(capFirst(a)).toBe(b));

  test("nach Satzzeichen groß", () => {
    expect(capitalizeSpeech("heute 10 Klimmzüge. dann 5 km gelaufen! und fertig")).toBe("Heute 10 Klimmzüge. Dann 5 km gelaufen! Und fertig");
  });

  test("Folgestück mitten im Satz bleibt klein, neuer Satz wird groß", () => {
    expect(joinSpeech("", "heute 10 Klimmzüge")).toBe("Heute 10 Klimmzüge");
    expect(joinSpeech("Heute 10 Klimmzüge", "und 20 Liegestütze")).toBe("Heute 10 Klimmzüge und 20 Liegestütze");
    expect(joinSpeech("Heute 10 Klimmzüge.", "dann 5 km")).toBe("Heute 10 Klimmzüge. Dann 5 km");
  });
});
