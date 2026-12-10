# Teller auf einem kleinen Server (Raspberry Pi oder Mietserver)

Damit Teller auch unterwegs läuft, auf dem Handy installiert werden kann und die KI-Aufgaben nachts
weiterlaufen, braucht es einen Rechner, der immer an ist. Diese Anleitung beschreibt zwei Wege:

- **A – Raspberry Pi zu Hause mit Tailscale** (empfohlen): Teller ist nur für eure eigenen Geräte
  erreichbar, nicht für das ganze Internet. Kein Router-Umbau nötig.
- **B – Mietserver mit eigener Domain und Caddy**: Teller ist öffentlich im Internet erreichbar –
  dann **unbedingt** mit Passwort.

> Hinweis: Die Schritte sind sorgfältig zusammengestellt, aber nicht auf echter Pi-Hardware durchgespielt.
> Falls ein Schritt hakt, den Fehlertext an Claude geben.

## Was du brauchst

- Raspberry Pi 4 oder 5 mit mindestens 2 GB RAM und Raspberry Pi OS (64 Bit) – oder einen kleinen
  Linux-Mietserver (1–2 GB RAM reichen).
- Node.js 22 (die Version, mit der Teller entwickelt wird).
- Für die KI: deinen Claude-Schlüssel.

## 1. Teller installieren (beide Wege)

```bash
sudo apt update && sudo apt install -y git curl
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
git clone https://github.com/maximebubac/Teller.git ~/teller
cd ~/teller
npm ci
cp .env.example .env.local
nano .env.local
```

In `.env.local` mindestens eintragen:

```
ANTHROPIC_API_KEY=dein-schlüssel
TELLER_PASSWORT=ein-langes-passwort
CRON_SECRET=eine-lange-zufallszeichenkette
```

Eine Zufallszeichenkette erzeugt `openssl rand -hex 24`. Dann bauen:

```bash
npm run build
```

## 2. Teller als Dienst starten

So startet Teller nach jedem Neustart von selbst. Datei anlegen mit `sudo nano /etc/systemd/system/teller.service`
(bei `User` und den Pfaden deinen Benutzernamen statt `pi` eintragen):

```ini
[Unit]
Description=Teller
After=network-online.target

[Service]
User=pi
WorkingDirectory=/home/pi/teller
Environment=PORT=3000
ExecStart=/usr/bin/npm start
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now teller
systemctl status teller
```

## 3a. Weg A: nur für eure Geräte (Tailscale)

1. Auf [tailscale.com](https://tailscale.com) ein Konto anlegen.
2. Auf dem Pi: `curl -fsSL https://tailscale.com/install.sh | sh` und `sudo tailscale up`.
3. Die Tailscale-App auf euren Handys installieren und mit demselben Konto anmelden.
4. Im Tailscale-Adminbereich unter „DNS“ **MagicDNS** und **HTTPS Certificates** einschalten.
5. Auf dem Pi: `sudo tailscale serve --bg 3000`.

Teller ist dann unter `https://<name-des-pi>.<dein-tailnet>.ts.net` erreichbar – mit https, also auch
installierbar und offline nutzbar. Fremde kommen nicht dran. Ein Passwort ist trotzdem sinnvoll.

## 3b. Weg B: öffentlich mit eigener Domain (Caddy)

1. Bei deinem Domain-Anbieter einen A-Eintrag, z. B. `teller.deine-domain.de`, auf die IP des Servers setzen.
2. Caddy installieren (Anleitung: [caddyserver.com/docs/install](https://caddyserver.com/docs/install)).
3. `/etc/caddy/Caddyfile`:

   ```
   teller.deine-domain.de {
       reverse_proxy localhost:3000
   }
   ```

4. `sudo systemctl reload caddy` – Caddy holt das https-Zertifikat selbst.
5. Prüfen, dass `TELLER_PASSWORT` gesetzt ist: Ohne Passwort könnte jeder Teller benutzen und über
   deinen Claude-Schlüssel Kosten verursachen.

## 4. Tägliche Aufgaben und Sicherung

Teller stößt Angebote, KI-Aufgaben und die wöchentliche Sicherung beim Öffnen selbst an. Damit das auch
passiert, wenn niemand Teller öffnet, einmal am Tag den Cron-Aufruf starten (`crontab -e`):

```
17 5 * * * curl -s -H "Authorization: Bearer DEIN_CRON_SECRET" http://localhost:3000/api/cron > /dev/null
```

Sicherungen liegen in `~/teller/data/sicherungen`. Besser zusätzlich auf einen USB-Stick:
`TELLER_SICHERUNG_ORDNER=/media/pi/USB/teller` in `.env.local`, dann `sudo systemctl restart teller`.

## 5. Neue Version einspielen

```bash
cd ~/teller
git pull
npm ci
npm run build
sudo systemctl restart teller
```

Der Ordner `data` (Datenbank und Sicherungen) und `.env.local` bleiben dabei erhalten.

## Haushalt teilen

Läuft Teller auf dem Server, könnt ihr unter Einstellungen → „Haushalt teilen“ Plan, Einkaufsliste und
Vorrat zwischen euren Handys abgleichen. Alle Geräte, die sich am selben Teller anmelden, gehören zum
selben Haushalt.
