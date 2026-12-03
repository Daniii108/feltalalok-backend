# Futtatás Renderen

A backendet Web Service-ként, a frontendet Static Site-ként állítsd be.
Ha közös repóban vannak, a Root Directory az adott alkalmazás mappája legyen.
Külön repók esetén hagyd üresen. Mindkét alkalmazáshoz Node.js 22 vagy újabb szükséges.

| Beállítás | Backend | Frontend |
| --- | --- | --- |
| Build parancs | `npm ci` | `npm ci && npm run build` |
| Indítás | `npm start` | – |
| Közzétett mappa | – | `dist` |
| Állapotellenőrzés | `/health` | – |

## Backend környezeti változók

A MongoDB kapcsolati adatok és a saját, véletlenszerű `SESSION_SECRET` mellett:

```dotenv
NODE_ENV=production
FRONTEND_ORIGIN=https://sajat-frontend.onrender.com
SESSION_SAME_SITE=none
TRUST_PROXY_HOPS=1
```

A frontend címét záró perjel nélkül add meg. A `TRUST_PROXY_HOPS=1` egy
megbízható fordított proxyt feltételez. A `PORT` értékét a Render adja meg.
Atlasban engedélyezd a backend kimenő IP-címeit.
A `SESSION_SECRET` maradjon ugyanaz újratelepítéskor; cseréje kijelentkezteti a felhasználókat.

## Frontend környezeti változó

```dotenv
VITE_API_BASE_URL=https://sajat-backend.onrender.com
```

A backend címét `/api` és záró perjel nélkül add meg.
Változtatás után új build szükséges. A helyi `.env` fájlt ne töltsd fel;
a változókat a szolgáltatások Environment beállításainál add meg.

## Ellenőrzés

Nyisd meg a backend `/health` címét, majd a frontenden a katalógust.
Próbáld ki a regisztrációt, bejelentkezést és kijelentkezést; adminisztrátorként
ellenőrizd a találmányok szerkesztését is.

Külön webhelyeknél a böngésző blokkolhatja a munkamenet sütijét.
Ilyenkor használj közös saját domain alatti címeket, például
`feltalalok.example.com` és `api.example.com`, vagy azonos eredetű `/api` proxyt.
Közös domain alatti HTTPS-címeknél a `SESSION_SAME_SITE=lax` használható.
