# Obchod Sabiny Janečkové (náhrada Payhipu)

React + TypeScript + Vite (statický frontend na GitHub Pages) a Supabase (databáze, přihlášení, privátní úložiště, serverové funkce). Platební brána je zatím **Stripe Checkout**. Volba brány je odložená, viz „Výměna platební brány“.

## Co je hotové a jak je to ověřené

| Oblast | Stav |
|---|---|
| Typová kontrola, „lint“ (`tsc --noUnusedLocals`), produkční build | **Automaticky ověřeno** (`npm run lint`, `npm run build`) |
| 19 jednotkových testů: ceny a slevy, validace e-mailu/slugu/souborů, CSV import, podpis webhooku | **Automaticky ověřeno** (`npm test`) |
| Veřejný web, detail produktu, účet zákazníka, administrace, nákupní proces | **Napsáno, nespuštěno proti reálnému Supabase ani Stripe** |
| RLS politiky, privátní úložiště, podepsané odkazy | **Napsáno, neotestováno** (viz kontrolní seznam níže) |
| Webhook: ověření podpisu | Otestováno jednotkovým testem |
| Webhook: idempotence, kontrola částky, refundace | Napsáno, neotestováno proti Stripe |
| Vzhled, responzivita, ovládání klávesnicí, přímé URL po obnovení na Pages | **Neověřeno** (v prostředí, kde vznikl kód, nebyl prohlížeč) |
| Instagram @janeckova_sabca | Nebyl dostupný. Vzhled vychází z dodaných obalů (bílá na černé, modrý akcent) |

**Žádné platby nejsou ověřené jako funkční.** Prvním krokem po zprovoznění je test v testovacím režimu Stripe (karta `4242 4242 4242 4242`).

## Architektura

- **Frontend** (`src/`): veřejný web, zákaznický účet `/muj-ucet`, administrace `/admin` (načítá se až po přihlášení). Barvy, písmo a rozestupy jsou v `src/styles.css` (CSS proměnné). Písmo Montserrat je součástí buildu (žádné načítání z Googlu, kvůli GDPR).
- **Databáze** (`supabase/migrations`): produkty, soubory, obsah webu, objednávky, platební události, přístupy zákazníků (`entitlements`), administrátoři. Částky v haléřích.
- **Serverové funkce** (`supabase/functions`):
  - `create-checkout`: cenu bere z databáze (ne od klienta), ověří souhlasy, vytvoří objednávku a platební relaci. Klíč idempotence brání dvojkliku.
  - `stripe-webhook`: ověří podpis, každou událost zpracuje nejvýše jednou, porovná částku s objednávkou, přidělí přístup. Refundace přístup zneplatní.
  - `get-download`: ověří přihlášeného zákazníka a jeho přístup, vydá odkaz platný 60 s.
- **Zákaznický účet**: přihlášení jednorázovým odkazem na e-mail (bez hesla). Zákazník vidí jen své přístupy.
- **Přístupy** vznikají třemi způsoby: nákupem, ručně v administraci, importem CSV (zákazníci z Payhipu).

## Zprovoznění krok za krokem

1. **Supabase**: založ projekt. V SQL editoru spusť `supabase/migrations/0001_schema.sql` a potom `0002_seed.sql` (3 skutečné produkty z Payhipu a výchozí texty).
2. **Administrátor**: v Authentication → Users vytvoř uživatele (e-mail + heslo). Pak v SQL editoru:
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'TVUJ@EMAIL';
   ```
   Do administrace se dostane jen účet zapsaný v tabulce `admins`. Zákazníci se přihlašují stejným systémem, ale `admins` jim nikdo nepřidá. Veřejná registrace administrátorů neexistuje.
3. **Authentication → URL Configuration**: Site URL = adresa webu. Do Redirect URLs přidej `https://ADRESA/muj-ucet` a `https://ADRESA/admin` (u github.io včetně `/nazev-repozitare`).
4. **E-maily**: výchozí e-mailová služba Supabase má velmi nízký limit odesílání. Pro ostrý provoz nastav vlastní SMTP (Authentication → SMTP). Přihlašovací odkazy zákazníků na ní závisí.
5. **Stripe**: účet v testovacím režimu. Zkopíruj `sk_test_…`. Po nasazení funkcí přidej webhook na `https://<projekt>.supabase.co/functions/v1/stripe-webhook` s událostmi `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded` a zkopíruj `whsec_…`.
6. **Funkce**: nainstaluj Supabase CLI, `supabase link --project-ref <ref>`. Zkopíruj `.env.example` do `supabase/.env`, vyplň serverovou část a spusť `supabase secrets set --env-file supabase/.env` a `supabase functions deploy`.
7. **GitHub**: nahraj repozitář. V Settings → Pages vyber zdroj „GitHub Actions“. V Settings → Variables (Actions) nastav `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SITE_URL`, `VITE_BASE` (`/` pro vlastní doménu, jinak `/nazev-repozitare/`). Push do větve `main` web sestaví a nasadí.
8. **Obsah**: v `/admin` nahraj k produktům soubory (PDF, PPTX), vyplň texty `[DOPLNIT]`, kontakt a právní stránky.
9. **Import zákazníků z Payhipu**: `/admin/pristupy` → CSV `e-mail;kód-produktu` (kódy: `online-podnikani`, `sebevedomi-prezentace`, `sebevedomi-ebook`).

Lokálně: `cp .env.example .env`, vyplnit frontendovou část, `npm install`, `npm run dev`.

## Kontrolní seznam, než se přijmou první skutečné peníze

- [ ] Test nákupu v testovacím režimu Stripe od začátku do stažení souboru.
- [ ] Opakované doručení webhooku (ve Stripe „Resend“) nevytvoří druhou objednávku ani přístup.
- [ ] Nepřihlášený i cizí přihlášený uživatel **nevidí** `orders`, `entitlements` jiných lidí, `product_files` a koncepty produktů (dotaz přes anon klíč).
- [ ] Soubor v `product-files` nejde stáhnout přímou URL ani bez přístupu přes `get-download`.
- [ ] Účet mimo tabulku `admins` se nedostane do administrace a nic nezapíše.
- [ ] Přímé URL (`/produkt/…`, `/admin`) fungují po obnovení stránky na Pages.
- [ ] Vzhled na telefonu, ovládání klávesnicí, kontrast.
- [ ] Právní texty zkontrolované odborníkem a doplněné skutečnými údaji.

## Na co dát pozor

- **Právní stav prodávající.** Je zadáno, že Sabina Janečková nepodniká na IČO a není plátcem DPH. Opakovaný prodej digitálních produktů za úplatu může být podle českého práva považován za podnikání. Ověř to s účetní nebo právníkem. Může to ovlivnit i založení účtu u platební brány.
- **Texty označené „TEXT K PRÁVNÍ KONTROLE“** jsou jen struktura. Obchodní podmínky, zásady ochrany údajů ani poučení o odstoupení nejsou dopsané. Před platbou kupující odklikne souhlas s okamžitým dodáním digitálního obsahu a ztrátou práva na odstoupení. Časy souhlasů se ukládají u objednávky.
- **SEO.** Web je jednostránková aplikace: titulky, popisy a Open Graph se nastavují v prohlížeči. Vyhledávače to zpracují, ale náhledy při sdílení na sociálních sítích (které JavaScript nespouštějí) ukážou jen výchozí obrázek a titulek. Řešení je předrenderování stránek produktů (nezahrnuto).
- **Dva produkty „Sebevědomí“.** Na Payhipu mají stejný název. Obaly jsem přiřadil podle obsahu (e-book za 200 Kč, prezentace za 100 Kč se slevou z 200 Kč) a pojmenoval podle obalů. Název lze v administraci změnit.
- **Nahrané obrázky** (obaly) jsou ve `public/images` jako WebP. Obrázky nahrané v administraci jdou do veřejného bucketu `product-images`.
- **Archivované produkty** zmizí z obchodu, ale zákazník je dál vidí a stáhne ve svém účtu.
- Bez omezení počtu pokusů (rate limit) na vlastní úrovni: spoléhá se na limity Supabase a Stripe.
- Hlavní JS balíček má cca 180 kB (gzip), administrace se načítá zvlášť.

## Náklady

- **GitHub Pages**: zdarma pro veřejné repozitáře. Soukromý repozitář vyžaduje placený plán GitHubu.
- **Supabase Free**: stačí na začátek, ale projekt se po týdnu bez aktivity uspí a omezuje velikost úložiště a databáze. Pro ostrý provoz se počítá s tarifem Pro (placený, měsíčně).
- **Stripe**: bez měsíčního poplatku, platí se poplatek z každé transakce (aktuální sazby viz stripe.com). U cen 100–200 Kč je podíl poplatku citelný.
- **Vlastní doména**: roční poplatek. **SMTP / Resend** (volitelné potvrzovací e-maily): bezplatný tarif stačí pro malý provoz.
- Aktuální ceníky ověř u poskytovatelů, mohou se měnit.

## Výměna platební brány

Brána je izolovaná ve dvou funkcích: `create-checkout` (vytvoření relace) a `stripe-webhook` (potvrzení platby, refundace). Pro GoPay nebo Comgate se přepíšou tyto dvě funkce, zbytek (databáze, přístupy, stahování, administrace) zůstává. Podpis webhooku je v `_shared/stripe.ts`.

## Skripty

`npm run dev` · `npm run lint` · `npm test` · `npm run build` (včetně `404.html` pro přímé URL na Pages, `robots.txt` a `sitemap.xml`, pokud jsou nastavené proměnné).
