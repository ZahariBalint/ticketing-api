# Szoftverarchitekturális Projektterv: Next.js Full-Stack Koncert- és Fesztiváljegy-értékesítő Rendszer (v4 - Auth & OAuth 2.0)

Ez a dokumentum a **Koncert- és Fesztiváljegy-értékesítő Rendszer (Ticketing API & Web Application)** frissített (v3), teljes körű szoftverarchitekturális projektterve. A specifikáció a **GitHub Copilot** és a fejlesztőcsapat számára készült, hogy egyértelmű, lépésről lépésre implementálható útmutatót nyújtson a **Next.js 15 (App Router)** alapú full-stack alkalmazás megvalósításához, kiegészítve a **háromszintű felhasználói szerepkör- és jogosultságkezeléssel (RBAC)**.

A projekt kettős célt szolgál:
1. **Szigorú REST API Backend**: Hiánytalanul teljesíti a tantárgyi követelményeket (Hitelesítés email/jelszó és Google / Facebook OAuth 2.0-val, (Roy Fielding-féle REST elvek, Richardson érettségi modell 3. szintje / HATEOAS, RFC 9457 hibakezelés, RFC 7396 JSON Merge Patch, HTTP gyorsítótárazás ETag-gel, hibrid PostgreSQL + MongoDB + Redis adatmenedzsment, ACID tranzakciókezelés és Bruno tesztkollekció).
2. **Modern Full-Stack Webes Felület (Plusz Funkció)**: Egy Next.js React frontendet biztosít három elkülönített szerepkörrel (Vásárló, Előadó, Adminisztrátor), a HATEOAS hipermédia linkek vizuális elemzésével, az élő zárolási számlálóval és az adminisztrációs tárolási diagnosztikával.

---

## 1. Szerepkörök és Hozzáférés-kezelés (RBAC)

A rendszer három pontosan elkülönített felhasználói szerepkört támogat:

| Szerepkör (`role`) | Megnevezés | Jogosultságok és Műveletek |
| :--- | :--- | :--- |
| **`ROLE_ADMIN`** | System Administrator | - Új események és jegytípusok létrehozása (`POST /api/v1/events`)<br>- Események frissítése (**RFC 7396 JSON Merge Patch**) és törlése<br>- Előadói jelentkezések elbírálása (`APPROVED` / `REJECTED`)<br>- Rendszerdiagnosztika és adatbázis statisztikák elérése (`/api/v1/admin/storage-stats`) |
| **`ROLE_PERFORMER`** | Előadó / Fellépő | - Meghirdetett események böngészése és jelentkezés eseményekre (`POST /api/v1/events/{id}/applications`)<br>- Technikai rider, színpadi igények és műsorrend beküldése (MongoDB-be)<br>- Saját jelentkezések és státuszuk nyomon követése (`GET /api/v1/performers/me/applications`) |
| **`ROLE_USER`** | Vásárló / Résztvevő | - Publikált események és részletek böngészése<br>- Jegyfoglalás indítása (`POST /api/v1/reservations`) Redis zárolással és PostgreSQL ACID tranzakcióval<br>- Fizetés lebonyolítása és letölthető e-jegy kiváltása<br>- Értékelések és visszajelzések írása a befejezett eseményekről (MongoDB) |

---

## 2. Rendszerarchitektúra és Next.js Full-Stack Modell

A rendszer a **Next.js 15 App Router** architektúrájára épül, amely egyetlen projektstruktúrában egyesíti a szerveroldali REST API útvonalakat (`app/api/v1/.../route.ts`) és a böngészőben megjelenő React webes felületet (`app/(customer)/...`, `app/(performer)/...` és `app/admin/...`).

```mermaid
graph TD
    subgraph Kliens Réteg
        CustomerUI[Vásárlói Portál - ROLE_USER]
        PerformerUI[Előadói Portál - ROLE_PERFORMER]
        AdminUI[Adminisztrátori Műszerfal - ROLE_ADMIN]
        BrunoClient[Bruno API Kliens / External REST]
    end

    subgraph Next.js 15 App Router Full-Stack Rendszer
        MW[Next.js Middleware: CORS, CSP, JWT + RBAC, ETag, Diagnostics]
        
        subgraph Web Frontend Réteg (React Server & Client Components)
            CustomerPages[Események, Jegyválasztó, TTL Időzítő]
            PerformerPages[Esemény Jelentkezés, Rider Form, Státusz Követő]
            AdminPages[Esemény Kezelő, Előadó Elbíráló, Storage Monitor]
        end

        subgraph REST API Backend Réteg - app/api/v1
            RootHandler[GET /api/v1 - Role-Aware Root HATEOAS]
            EventsHandler[GET, POST, PATCH /api/v1/events - RFC 7396]
            AppHandler[POST /api/v1/events/id/applications - Előadói jelentkezés]
            ResHandler[POST, DELETE /api/v1/reservations - ACID & Redis Lock]
            PayHandler[POST /api/v1/reservations/id/payment]
            AdminHandler[GET /api/v1/admin/storage-stats & PATCH /admin/applications]
        end

        Services[Üzleti Logika & HATEOAS / RFC 9457 Builders]
    end

    subgraph Hibrid Adatmenedzsment Réteg
        Redis[(Redis 7 In-Memory Store)]
        Postgres[(PostgreSQL 16 ACID Store)]
        Mongo[(MongoDB 7 Document Store)]
    end

    CustomerUI -->|JWT ROLE_USER| MW
    PerformerUI -->|JWT ROLE_PERFORMER| MW
    AdminUI -->|JWT ROLE_ADMIN| MW
    BrunoClient -->|REST API + Bearer Token| MW

    MW --> RootHandler
    MW --> EventsHandler
    MW --> AppHandler
    MW --> ResHandler
    MW --> PayHandler
    MW --> AdminHandler

    RootHandler --> Services
    EventsHandler --> Services
    AppHandler --> Services
    ResHandler --> Services
    PayHandler --> Services
    AdminHandler --> Services

    Services -->|1. Atomi számlálók, TTL Lock, ETag| Redis
    Services -->|2. Törzsadatok, Jelentkezések & ACID Tranzakciók| Postgres
    Services -->|3. Dinamikus Eseménytartalom, Rider & Értékelések| Mongo
```

---

## 3. REST Webszabványok és Követelmények Megfelelősége

A Next.js API útvonalak (`app/api/v1/.../route.ts`) szigorúan követik a megadott szabványokat:

### 3.1. REST Architekturális Megszorítások és HATEOAS (Richardson 3. szint)
- **Állapotmentesség (Statelessness)**: A szerver nem tárol szerveroldali session állapotot. A hitelesítés állapotmentes JWT tokennel történik az `Authorization: Bearer <token>` fejlécben, amely tartalmazza a felhasználó azonosítóját és szerepkörét (`role`).
- **Hipermédia Vezérlők (HAL - `application/hal+json`)**: A válaszok tartalmazzák a `_links` objektumot. A kliens az aktuális szerepköre alapján dinamikusan kapja meg az elérhető műveletek linkjeit.
- **IANA Regisztrált Kapcsolati Típusok**: A rendszer legalább 7 szabványos kapcsolati típust használ:
  - `self`: Az aktuális erőforrás URI-ja.
  - `collection`: Az erőforrás-gyűjtemény URI-ja (pl. `/api/v1/events`).
  - `item`: Egy egyedi elem URI-ja.
  - `payment`: A foglaláshoz tartozó fizetés elindítása.
  - `cancel`: A foglalás törlése/lemondása.
  - `ticket`: A fizetett e-jegy letöltési címe.
  - `edit`: Módosítási művelet (pl. JSON Merge Patch).

### 3.2. HTTP Metódusok és RFC Szabványok
- **OPTIONS, GET, HEAD**: Minden végpont támogatja az `OPTIONS` metódust. A válaszadó erőforrások támogatják a `GET` és `HEAD` metódusokat.
- **POST, PUT, DELETE**: Új erőforrások létrehozása `POST`-tal (`201 Created` és `Location` fejléc), frissítés `PUT`-tal, törlés `DELETE`-tel.
- **PATCH (RFC 7396)**: Részleges módosítás **JSON Merge Patch** formátummal (`application/merge-patch+json`) az események vagy előadói jelentkezések frissítésére.
- **Hibakezelés (RFC 9457)**: Minden hibaválasz az **RFC 9457 (Problem Details for HTTP APIs)** szabványt követi `application/problem+json` médiatípussal.
- **HTTP Gyorsítótárazás**: `Cache-Control`, `ETag` és `If-None-Match` fejlécek támogatása (`304 Not Modified` válasz).

---

## 4. Adatbázis Sémák és Adatmodellek

### 4.1. PostgreSQL Relációs Séma (DDL)
A PostgreSQL kezeli a törzsadatokat, a 3 szerepkört, az előadói jelentkezéseket és a szigorú ACID tranzakciókat.

```sql
-- 1. Felhasználók tábla (3 Szerepkörrel)
CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    user_email VARCHAR(255) UNIQUE NOT NULL,
    auth_secret VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('ROLE_USER', 'ROLE_PERFORMER', 'ROLE_ADMIN')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Események törzs-tábla
CREATE TABLE events (
    id BIGSERIAL PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    location VARCHAR(255) NOT NULL,
    start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    end_time TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('DRAFT', 'PUBLISHED', 'CANCELLED', 'COMPLETED')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_event_times CHECK (end_time > start_time)
);

-- 3. Előadói Jelentkezések tábla (ROLE_PERFORMER & ROLE_ADMIN tranzakciókhoz)
CREATE TABLE event_applications (
    id BIGSERIAL PRIMARY KEY,
    event_id BIGINT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    performer_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stage_name VARCHAR(100) NOT NULL,
    genre VARCHAR(50) NOT NULL,
    requested_fee NUMERIC(10, 2) NOT NULL CHECK (requested_fee >= 0),
    status VARCHAR(20) NOT NULL CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    applied_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_event_performer UNIQUE(event_id, performer_id)
);

-- 4. Jegytípusok és kontingensek tábla
CREATE TABLE ticket_types (
    id BIGSERIAL PRIMARY KEY,
    event_id BIGINT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    name VARCHAR(50) NOT NULL,
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    total_quantity INT NOT NULL CHECK (total_quantity > 0),
    available_quantity INT NOT NULL CHECK (available_quantity >= 0),
    CONSTRAINT chk_quantity_integrity CHECK (available_quantity <= total_quantity)
);

-- 5. Foglalások tábla (ACID tranzakciókhoz)
CREATE TABLE reservations (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ticket_type_id BIGINT NOT NULL REFERENCES ticket_types(id) ON DELETE RESTRICT,
    quantity INT NOT NULL CHECK (quantity > 0),
    total_price NUMERIC(10, 2) NOT NULL CHECK (total_price >= 0),
    status VARCHAR(20) NOT NULL CHECK (status IN ('PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED')),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. Fizetések tábla
CREATE TABLE payments (
    id BIGSERIAL PRIMARY KEY,
    reservation_id BIGINT UNIQUE NOT NULL REFERENCES reservations(id) ON DELETE RESTRICT,
    transaction_reference VARCHAR(100) UNIQUE NOT NULL,
    payment_method VARCHAR(50) NOT NULL,
    amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
    status VARCHAR(20) NOT NULL CHECK (status IN ('SUCCESS', 'FAILED')),
    processed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Teljesítményindexek
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_events_status_time ON events(status, start_time);
CREATE INDEX idx_applications_event_status ON event_applications(event_id, status);
CREATE INDEX idx_applications_performer ON event_applications(performer_id);
CREATE INDEX idx_ticket_types_event ON ticket_types(event_id);
CREATE INDEX idx_reservations_user_status ON reservations(user_id, status);
CREATE INDEX idx_reservations_expiry ON reservations(status, expires_at);
```

### 4.2. MongoDB Dokumentum Séma (JSON Schema Validation)
A MongoDB tárolja az események dinamikus leírását, az előadói technikai ridereket és a vásárlói értékeléseket.

#### Collection: `event_details` (Rider & Színpadi Beosztás)
```json
{
  "$jsonSchema": {
    "bsonType": "object",
    "required": ["eventId", "performers", "technicalRider"],
    "properties": {
      "eventId": { "bsonType": "long" },
      "description": { "bsonType": "string" },
      "performers": {
        "bsonType": "array",
        "items": {
          "bsonType": "object",
          "required": ["performerId", "stageName", "stage"],
          "properties": {
            "performerId": { "bsonType": "long" },
            "stageName": { "bsonType": "string" },
            "genre": { "bsonType": "string" },
            "stage": { "bsonType": "string" },
            "performanceTime": { "bsonType": "string" }
          }
        }
      },
      "technicalRider": {
        "bsonType": "object",
        "properties": {
          "soundSystem": { "bsonType": "string" },
          "lighting": { "bsonType": "string" },
          "stageDimensions": { "bsonType": "string" },
          "specialRequests": { "bsonType": "string" }
        }
      }
    }
  }
}
```

#### Collection: `reviews` (Vásárlói Értékelések)
```json
{
  "$jsonSchema": {
    "bsonType": "object",
    "required": ["eventId", "userId", "rating", "comment"],
    "properties": {
      "eventId": { "bsonType": "long" },
      "userId": { "bsonType": "long" },
      "userName": { "bsonType": "string" },
      "rating": { "bsonType": "int", "minimum": 1, "maximum": 5 },
      "comment": { "bsonType": "string" },
      "createdAt": { "bsonType": "date" }
    }
  }
}
```

### 4.3. Redis Kulcs- és Állapotstruktúra
- **Jegy számláló (`String` / `Atomic Integer`)**:
  - Kulcs: `ticket:count:{ticket_type_id}`
  - Használat: `DECRBY ticket:count:12 2` (gyors készlet-ellenőrzés).
- **Átmeneti foglalási zárolás (`String` / `TTL Distributed Lock`)**:
  - Kulcs: `lock:reservation:{user_id}:{ticket_type_id}`
  - Érték: Foglalási UUID token
  - Parancs: `SET lock:reservation:42:12 "token-uuid" EX 600 NX` (10 perces lejárati idő).
- **HTTP ETag & Válasz Cache (`String`)**:
  - Kulcs: `cache:response:{uri_hash}`
  - ETag Kulcs: `cache:etag:{uri_hash}` -> SHA256 hash érték.

---

## 5. Next.js App Router Projektstruktúra

A projekt modulszerű, 3 szerepkört támogató könyvtárszerkezetet követ:

```
ticketing-nextjs/
├── .bruno/                         # Bruno API teszt kollekció (.bru fájlok)
│   ├── bruno.json
│   ├── 01_Root_HATEOAS.bru
│   ├── 02_Get_Events.bru
│   ├── 03_Performer_Apply.bru      # ROLE_PERFORMER teszt
│   ├── 04_Admin_Approve.bru        # ROLE_ADMIN teszt
│   ├── 05_Create_Reservation.bru   # ROLE_USER teszt
│   ├── 06_Pay_Reservation.bru
│   ├── 07_Patch_Event_RFC7396.bru
│   └── 08_Error_RFC9457.bru
├── app/                            # Next.js App Router (Frontend + API Routes)
│   ├── (customer)/                 # Vásárlói felület (ROLE_USER)
│   │   ├── page.tsx                # Főoldal: Események böngészése
│   │   ├── events/[id]/page.tsx    # Esemény részletek, HATEOAS linkek, Jegyválasztó
│   │   └── reservations/[id]/page.tsx # Foglalás áttekintő & Fizetés (TTL számlálóval)
│   ├── (performer)/                # Előadói felület (ROLE_PERFORMER)
│   │   ├── performer/page.tsx      # Nyitott események & Jelentkezési űrlap
│   │   └── performer/applications/page.tsx # Jelentkezések státusza & Rider feltöltés
│   ├── admin/                      # Adminisztrátori műszerfal (ROLE_ADMIN)
│   │   ├── page.tsx                # Tárolási statisztikák & Monitor
│   │   ├── events/new/page.tsx     # Új esemény létrehozása form
│   │   └── applications/page.tsx   # Előadói jelentkezések elbírálása (Approve/Reject)
│   ├── api/
│   │   ├── auth/[...nextauth]/route.ts # NextAuth.js OAuth 2.0 Handler (Google, Facebook, Credentials)
│   │   └── v1/                     # REST API Végpontok (Route Handlers)
│   │       ├── auth/
│   │       │   ├── register/route.ts # POST /api/v1/auth/register
│   │       │   ├── login/route.ts    # POST /api/v1/auth/login
│   │       │   └── me/route.ts       # GET /api/v1/auth/me (Aktuális profil & JWT)
│   │   ├── route.ts                # GET /api/v1 (Root HATEOAS Resource - Role-Aware)
│   │   ├── events/
│   │   │   ├── route.ts            # GET, POST /api/v1/events
│   │   │   └── [id]/
│   │   │       ├── route.ts        # GET, PUT, PATCH (RFC 7396), DELETE /api/v1/events/[id]
│   │   │       ├── applications/route.ts # POST /api/v1/events/[id]/applications (Előadói)
│   │   │       └── reviews/route.ts # GET, POST /api/v1/events/[id]/reviews
│   │   ├── performers/
│   │   │   └── me/applications/route.ts # GET /api/v1/performers/me/applications
│   │   ├── reservations/
│   │   │   ├── route.ts            # POST /api/v1/reservations
│   │   │   └── [id]/
│   │   │       ├── route.ts        # GET, DELETE /api/v1/reservations/[id]
│   │   │       └── payment/route.ts # POST /api/v1/reservations/[id]/payment
│   │   └── admin/
│   │       ├── storage-stats/route.ts # GET /api/v1/admin/storage-stats
│   │       └── applications/[id]/route.ts # PATCH /api/v1/admin/applications/[id]
│   ├── layout.tsx                  # Globális keret és szerepkörfüggő navigáció
│   └── globals.css                 # Tailwind CSS stílusok
├── components/                     # React UI Komponensek
│   ├── EventCard.tsx               # Esemény kártya
│   ├── TicketSelector.tsx          # Jegyválasztó komponens (USER)
│   ├── PerformerApplyForm.tsx      # Előadói jelentkezési & Rider form (PERFORMER)
│   ├── AdminApplicationReview.tsx  # Előadó elbíráló kártya (ADMIN)
│   ├── ReservationTimer.tsx        # Élő TTL lejárati számláló (Redis TTL alapján)
│   ├── HateoasInspector.tsx        # Vizuális HATEOAS JSON & Link elemző komponens
│   └── AdminStatsChart.tsx         # Adatbázis és Cache statisztikai nézet
├── docs/                           # Projekt dokumentáció
│   ├── openapi.yaml                # OpenAPI 3.0 specifikáció
│   └── system-architecture.md
├── lib/                            # Háttérrendszer modulok & DB kapcsolatok
│   ├── db/
│   │   ├── postgres.ts             # pg Connection Pool
│   │   ├── mongodb.ts              # MongoClient kapcsolatkezelő
│   │   └── redis.ts                # ioredis In-Memory kliens
│   ├── auth.ts                     # NextAuth.js (Auth.js v5) konfiguráció (GoogleProvider, FacebookProvider, CredentialsProvider)
│   ├── services/
│   │   ├── event.service.ts        # Eseménykezelés (Postgres + Mongo)
│   │   ├── application.service.ts  # Előadói jelentkezések & Elbírálás
│   │   ├── reservation.service.ts  # Tranzakciókezelés & Redis Lock
│   │   └── diagnostics.service.ts  # X-Data-Source & Storage Stats
│   └── utils/
│       ├── halBuilder.ts           # HAL JSON (_links) generáló segédosztály
│       └── rfc9457Builder.ts       # RFC 9457 Problem Details formázó
├── middleware.ts                   # Next.js Middleware (CORS, CSP, JWT + RBAC, ETag, Diagnostics)
├── docker-compose.yml              # Postgres, MongoDB, Redis konténerek
├── package.json
└── README.md                       # Fielding REST és HATEOAS leírás
```

---

## 6. REST API Végpontok és HAL Reprezentációk (Szerepkörök Szerint)

### 6.1. Belépési Pont: `GET /api/v1` (Root Resource)
**Válasz (`200 OK`, `application/hal+json`)** - *ROLE_PERFORMER esetén*:
```json
{
  "_links": {
    "self": { "href": "/api/v1" },
    "collection": { "href": "/api/v1/events", "title": "Események listája" },
    "my-applications": { "href": "/api/v1/performers/me/applications", "title": "Saját előadói jelentkezéseim" }
  },
  "service": "Next.js Ticketing REST API",
  "version": "3.0.0",
  "currentUser": {
    "email": "band@artist.com",
    "role": "ROLE_PERFORMER"
  }
}
```

### 6.2. Esemény Részletei: `GET /api/v1/events/{id}`
**Válasz (`200 OK`, `application/hal+json`)**:
```json
{
  "id": 101,
  "title": "Sziget Fesztivál 2027",
  "location": "Budapest, Óbudai-sziget",
  "startTime": "2027-08-10T14:00:00Z",
  "status": "PUBLISHED",
  "ticketTypes": [
    { "id": 12, "name": "Napijegy", "price": 29900, "availableQuantity": 150 }
  ],
  "_links": {
    "self": { "href": "/api/v1/events/101" },
    "collection": { "href": "/api/v1/events" },
    "reserve": { "href": "/api/v1/reservations", "method": "POST", "title": "Jegyfoglalás (ROLE_USER)" },
    "apply": { "href": "/api/v1/events/101/applications", "method": "POST", "title": "Előadói jelentkezés (ROLE_PERFORMER)" },
    "edit": { "href": "/api/v1/events/101", "method": "PATCH", "title": "Módosítás JSON Merge Patch-csel (ROLE_ADMIN)" }
  }
}
```

### 6.3. Előadói Jelentkezés: `POST /api/v1/events/101/applications`
**Kérés (`ROLE_PERFORMER`, `application/json`)**:
```json
{
  "stageName": "Electric Beats Band",
  "genre": "Synthwave / Rock",
  "requestedFee": 150000.00,
  "technicalRider": {
    "soundSystem": "Digital Mixer 32 ch",
    "lighting": "Strobe & Fog Machine"
  }
}
```
**Válasz (`201 Created`, `application/hal+json`, `Location: /api/v1/performers/me/applications/88`)**:
```json
{
  "id": 88,
  "eventId": 101,
  "status": "PENDING",
  "appliedAt": "2026-11-28T12:50:00Z",
  "_links": {
    "self": { "href": "/api/v1/performers/me/applications/88" },
    "event": { "href": "/api/v1/events/101" }
  }
}
```

### 6.4. Admin Elbírálás: `PATCH /api/v1/admin/applications/88`
**Kérés (`ROLE_ADMIN`, `application/merge-patch+json`)**:
```json
{
  "status": "APPROVED"
}
```
**Válasz (`200 OK`, `application/hal+json`)**:
```json
{
  "id": 88,
  "status": "APPROVED",
  "_links": {
    "self": { "href": "/api/v1/admin/applications/88" },
    "event": { "href": "/api/v1/events/101" }
  }
}
```

---

## 7. Tranzakciókezelés és Túlfoglalás Elleni Védelem

A vásárlói jegyfoglalás (`ROLE_USER`) során a túlfoglalás (overbooking) elkerülése a Redis elosztott zárolásával és a PostgreSQL ACID tranzakciójával történik a Next.js Route Handlerben:

```mermaid
sequenceDiagram
    autonumber
    actor User as Vásárló (ROLE_USER)
    participant Handler as Next.js Route Handler (/api/v1/reservations)
    participant Redis as Redis Cache & Lock
    participant PG as PostgreSQL (DB)

    User->>Handler: POST /api/v1/reservations {ticketTypeId: 12, quantity: 2}
    Handler->>Redis: SET lock:reservation:42:12 "token-uuid" EX 600 NX
    alt Zárolás sikertelen (Párhuzamos foglalás folyamatban)
        Redis-->>Handler: NULL
        Handler-->>User: 409 Conflict (RFC 9457 Problem Details)
    else Zárolás sikeres
        Redis-->>Handler: OK
        Handler->>Redis: DECRBY ticket:count:12 2
        alt Redis számláló < 0 (Nincs elég szabad jegy)
            Handler->>Redis: INCRBY ticket:count:12 2 (Visszaállítás)
            Handler->>Redis: DEL lock:reservation:42:12 (Zár feloldása)
            Handler-->>User: 422 Unprocessable Entity (Készlet kimerült)
        else Készlet rendelkezésre áll (>= 0)
            Handler->>PG: BEGIN TRANSACTION (ISOLATION LEVEL REPEATABLE READ)
            Handler->>PG: UPDATE ticket_types SET available_quantity = available_quantity - 2 WHERE id = 12 AND available_quantity >= 2
            Handler->>PG: INSERT INTO reservations (PENDING) VALUES (...)
            Handler->>PG: COMMIT TRANSACTION
            PG-->>Handler: OK
            Handler-->>User: 201 Created + Location + HATEOAS Links (payment, cancel)
        end
    end
```

---

## 8. Next.js Webes Felületek (3 Szerepkör Szerint)

### 8.1. Vásárlói Portál (`ROLE_USER`)
- **Események Böngészése & Jegyfoglalás**: Kártyaalapú nézet a publikált fesztiválokról.
- **Vizuális HATEOAS Inspector**: Az API válasz nyers HAL JSON és linkjeinek élő megtekintése.
- **Élő TTL Időzítő (`ReservationTimer.tsx`)**: A lefoglalt jegyeknél megjelenő 10 perces számláló (Redis TTL zárolás).

### 8.2. Előadói Portál (`ROLE_PERFORMER`)
- **Események & Jelentkezési Űrlap (`PerformerApplyForm.tsx`)**: Nyitott események keresése és fellépési igények (tiszteletdíj, színpadi név, technikai rider) beküldése.
- **Jelentkezések Nyomon Követése**: Saját jelentkezések státuszának élő követése (`PENDING` -> `APPROVED` / `REJECTED`).

### 8.3. Adminisztrátori Műszerfal (`ROLE_ADMIN`)
- **Előadói Jelentkezések Elbírálása (`AdminApplicationReview.tsx`)**: Beérkező fellépői igények megtekintése, rider átvizsgálása, majd a státusz frissítése (`APPROVED` / `REJECTED`).
- **Tárolási Statisztika (`AdminStatsChart.tsx`)**: Vizuális kijelző a `/api/v1/admin/storage-stats` végpont adataiból (Redis hit-ratio, Postgres tranzakciók, Mongo dokumentumok).

---

## 9. Diagnosztika, HTTP Caching és Biztonság

### 9.1. Diagnosztikai Válaszfejlécek
Minden API válasz automatikusan tartalmazza a Next.js `middleware.ts`-ben beállított fejléceket:
- **`X-Data-Source`**: Jelzi, hogy a válasz honnan származik (`redis-cache` vagy `postgres+mongo`).
- **`X-Response-Time-Ms`**: A kérés feldolgozási ideje milliszekundumban (pl. `7ms`).

### 9.2. HTTP Caching (ETag & 304 Not Modified)
A Next.js API útvonalak támogatják a feltételes `GET` kéréseket (`If-None-Match`). Egyező ETag esetén `304 Not Modified` válasz érkezik.

### 9.3. RFC 9457 Hibaválasz Példa (Jogosultsági hiba)
Ha egy vásárló (`ROLE_USER`) próbál eseményt törölni:
```json
{
  "type": "/errors/forbidden-access",
  "title": "Hiányzó jogosultság",
  "status": 403,
  "detail": "Az esemény módosításához vagy törléséhez ROLE_ADMIN jogosultság szükséges.",
  "instance": "/api/v1/events/101"
}
```

---

## 10. GitHub Copilot Implementációs Útmutató (Step-by-Step Prompting Plan)

A Copilot segítségével a teljes v3-as projekt az alábbi lépésekben építhető fel:

1. **1. Lépés - Next.js & Docker Infrastruktúra**:
   > "Hozz létre egy Next.js 15 App Router TypeScript projektet Tailwind CSS-sel, valamint a `docker-compose.yml` fájlt PostgreSQL 16, MongoDB 7 és Redis 7 konténerekkel."
2. **2. Lépés - Adatbázis Sémák (3 Szerepkör & Jelentkezések)**:
   > "Készítsd el a PostgreSQL DDL szkriptet a v3 projektterv 4.1 pontja alapján 3 szerepkörrel (ROLE_USER, ROLE_PERFORMER, ROLE_ADMIN) és az `event_applications` táblával, valamint a MongoDB JSON Schema validációkat."
3. **3. Lépés - JWT + RBAC Middleware**:
   > "Írd meg a `middleware.ts` fájlt, amely ellenőrzi a JWT tokent, érvényesíti a szerepkör-alapú hozzáférést (RBAC), kezeli a CORS, CSP, ETag és diagnosztikai fejléceket."
4. **4. Lépés - Szerepkörfüggő HATEOAS & RFC 9457 Builders**:
   > "Implementáld a `lib/utils/halBuilder.ts` segédosztályt, amely a felhasználó szerepköre alapján fűzi a `_links` struktúrát az API válaszokhoz."
5. **5. Lépés - Route Handlers (API)**:
   > "Hozd létre az `app/api/v1/` végpontokat az előadói jelentkezések (`events/[id]/applications`), az admin elbírálás (`admin/applications/[id]`) és a tranzakciós jegyfoglalás kezelésére."
6. **6. Lépés - Frontend Komponensek & Nézetek**:
   > "Készítsd el a 3 szerepkörhöz tartozó UI felületeket: Vásárlói Jegyfoglalót (`app/(customer)`), Előadói Portált (`app/(performer)`) és az Admin Műszerfalat (`app/admin`)."
7. **7. Lépés - Bruno Kollekció**:
   > "Hozd létre a `.bruno/` könyvtárban a 8 tesztfájlt mindhárom szerepkör műveleteinek, az RFC 9457 hibáknak és az ETag 304 tesztelésének ellenőrzésére."
