# Feltalálók

Magyar találmányok, technikai alkotások neveinek gyűjteménye és feltalálók adatai állnak rendelkezésre a `talalmany.txt`, `kutato.txt` és a `kapcsol.txt` állományban. A találmányok és a feltalálók között N:M (több a többhöz) kapcsolat van, ezt kapcsoló tábla használatával oldjuk fel.

## Tábla

### talalmany (tkod, talnev)

| Mező | Leírás |
|---|---|
| `tkod` | A találmány azonosítója (szám), ez a kulcs |
| `talnev` | A találmány neve (szöveg) |

### kutato (fkod, nev, szul, meghal)

| Mező | Leírás |
|---|---|
| `fkod` | A kutató vagy feltaláló azonosítója (szám), ez a kulcs |
| `nev` | A kutató neve, vezeték- és utónév sorrendben (szöveg) |
| `szul` | A kutató születési éve (szám) |
| `meghal` | Halálozási éve – ma is élők esetén üres (szám) |

### kapcsol (tkod, fkod)

| Mező | Leírás |
|---|---|
| `tkod` | A találmány azonosítója (szám) |
| `fkod` | A kutató azonosítója (szám) |

Csak akkor szerepel egy találmány azonosítója a **kapcsol** táblában, ha a feltaláló neve ismert.