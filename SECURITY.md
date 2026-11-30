# Sicherheit

## Eine Lücke melden

Bitte **nicht als öffentliches Issue.** Nutzen Sie bei GitHub die private
Meldung: *Security → Report a vulnerability*. Die Funktion ist für dieses
Repository eingeschaltet; was Sie dort schreiben, sieht nur ich.

Dies ist mein Profil-README, kein Produkt. Eine Antwort kann ein paar Tage
dauern. Ein Dankeschön gibt es trotzdem.

## Welche Stände gepflegt werden

Nur `main`. Releases gibt es hier bewusst nicht — es gibt nichts zu
versionieren.

## Angriffsfläche

Dieses Repository liefert Text aus. Es gibt keine Anwendung, keinen Dienst,
keine Anmeldung und keine Daten von Besuchern.

Angreifbar ist daher genau eine Sache: **die beiden Workflows.** Sie laufen mit
einem Token für dieses Repository, und einer von ihnen erzeugt Bilder. Wenn
Ihnen dort etwas auffällt — eine Action mit zu weiten Rechten, eine Einbindung,
die sich nachträglich ändern lässt, ein Weg, über einen Pull Request Code in
einen Lauf zu bekommen — ist das eine echte Meldung.

Was hier **nicht** hergehört: Inhaltliches. Wenn im Text etwas falsch ist,
genügt ein normales Issue.

## Was dafür getan ist

| Maßnahme | Wo |
|---|---|
| Workflows mit `contents: read`, wo sie nichts schreiben müssen | `.github/workflows/` |
| Dependabot hält die Actions aktuell | `.github/dependabot.yml` |
| Dependabot-Sicherheitswarnungen und private Meldung | Repository-Einstellungen |
