# Berlin Drive

Ein spielbarer 3D-Stadtkurs durch ein stilisiertes Berlin bei Nacht. Stadt, Fahrzeuge, Texturen, Beleuchtung und Wetter werden im Code erzeugt. Three.js liegt lokal unter `vendor/`; das Spiel benötigt keine externen Assets.

## Starten

`index.html` im Browser öffnen. Ein aktueller Browser mit WebGL 2 ist erforderlich.

Alternativ lokal bereitstellen:

```sh
python3 -m http.server 8000
```

Danach [http://localhost:8000](http://localhost:8000) öffnen.

## Steuerung

| Taste | Aktion |
| --- | --- |
| W / ↑ | Beschleunigen |
| S / ↓ | Bremsen |
| A / D oder ← / → | Lenken |
| Leertaste | Stark abbremsen |
| P / Esc | Pause |
| R | Neu starten |

Ohne Eingabe fährt das Auto mit einer niedrigen Reisegeschwindigkeit weiter. Auf Touchgeräten erscheinen Steuertasten. Die Runde wird beim Überqueren des Kursendes gezählt; Kollisionen mit Verkehr oder dem Straßenrand kosten Tempo.

## Entwicklung

Die bearbeitbaren Quellen stehen in `src/game.js` und `src/page.html`. Nach Änderungen die eigenständige `index.html` neu erzeugen:

```sh
node build.mjs
```

Der Build benötigt nur Node.js. Er bettet Three.js und den Spielcode in die HTML-Datei ein, sodass auch das direkte Öffnen ohne Server funktioniert. Die Lizenz von Three.js steht in `vendor/THREE-LICENSE`.

## Grafik

- Prozedurale Häuser mit Fenstern, Balkonen, Ladenfronten und Kontaktverdunklung; Brandenburger Tor und Fernsehturm als stilisierte Wahrzeichen
- Kopfsteinpflaster mit Normal- und Rauheitskarten, glatten Pfützen und verzerrter planarer Stadtspiegelung
- HDR-Nachthimmel mit Mond als Umgebungslicht, dynamische Scheinwerfer und Straßenlampen, Lichtkegel und Bloom
- Regen, Pfützenringe, Gischt, dezenter geschwindigkeitsabhängiger Blur und Filmgrading
- Rundes Fahrzeugmodell mit separaten Rädern, Scheiben, Leuchten und weichem Kontaktschatten
