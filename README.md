# Feltalálók – backend

Express és MongoDB alapú kiszolgáló magyar kutatók, találmányaik és kapcsolataik
kezeléséhez. A felület a szomszédos `render-frontend-app` mappában található.

A katalógus bejelentkezés nélkül böngészhető. A regisztrált felhasználók
üzeneteket is olvashatnak, az adminisztrátorok pedig találmányokat és azok
kutatói kapcsolatait kezelhetik. A kutatók adatai csak olvashatók.

## Előfeltételek

- Node.js 22 vagy újabb és npm.
- Elérhető MongoDB-adatbázis, például MongoDB Atlas.
- Az adatbázis-felhasználónak legyen írási és olvasási jogosultsága a
  `feltalalok` adatbázishoz, valamint jogosultsága indexek létrehozásához.
  Atlas esetén engedélyezd a kiszolgáló IP-címét a hálózati hozzáféréseknél.

## Telepítés és beállítás

A backend mappájában:

```sh
npm install
cp .env.example .env
```

Töltsd ki a `.env` fájlt a saját értékeiddel:

```dotenv
MONGODB_URI=mongodb+srv://sajat-klaszter.mongodb.net/?retryWrites=true&w=majority
MONGODB_USERNAME=sajat-adatbazis-felhasznalo
MONGODB_PASSWORD=sajat-adatbazis-jelszo
SESSION_SECRET=ide-kerul-a-generalt-titok
PORT=3000
FRONTEND_ORIGIN=http://localhost:5173
SESSION_SAME_SITE=lax
TRUST_PROXY_HOPS=0
VITE_API_BASE_URL=/api
API_PROXY_TARGET=http://localhost:3000
```

Ha a kapcsolati URI már tartalmazza a felhasználónevet és a jelszót,
a `MONGODB_USERNAME` és `MONGODB_PASSWORD` elhagyható.

A `SESSION_SECRET` legalább 32 karakteres, véletlenszerű érték legyen.
Generálása:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

A `.env` fájlt ne töltsd fel Gitbe. Helyi futtatásnál ezt a fájlt használja
mindkét alkalmazás; külön frontend `.env` nem szükséges.

## Adatok betöltése

Új adatbázis esetén a mellékelt kutatók, találmányok és kapcsolatok betöltése:

```sh
npm run seed:feltalalok
```

Ez az import a meglévő azonosítójú katalógusrekordokat is frissíti.
Helyi kipróbáláshoz felhasználói fiókokat is létrehozhatsz:

```sh
npm run seed:users
```

A létrehozott fiókok: `admin` / `adminvagyok1234` és
`user` / `uservagyok1234`. A már létező fiókokat a parancs nem módosítja.
Éles használathoz saját fiókokat és jelszavakat használj.
A webes regisztráció normál felhasználót hoz létre.
Az alkalmazás fiókjai különböznek a MongoDB hozzáférési adataitól.

## Indítás

```sh
npm run dev
```

A backend címe alapértelmezetten `http://localhost:3000`.
A `/health` végpont az adatbázis elérhetőségét jelzi.
Ezután indítsd el a frontendet a [saját útmutatója](../render-frontend-app/README.md) alapján.

Éles környezetben az indítás parancsa `npm start`.
A Render-beállításokat a [deploy.md](deploy.md) tartalmazza.
