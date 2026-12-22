# Keppniskerfi MTSÍ: uppsetning

Kerfið keyrir sem sýniútgáfa með tilbúnum gögnum þar til það er tengt við Supabase.

## Tengja við Supabase

1. Stofna verkefni á supabase.com. Velja svæðið **Central EU (Frankfurt)**, ekki almenna valið „Europe“, svo gögnin séu örugglega innan ESB.
2. SQL Editor > New query: líma allt úr `sql/schema.sql` og keyra einu sinni. Fyrsti stjórnandinn er sá sem nýskráir sig með netfanginu í síðustu línunni.
3. Authentication > URL Configuration:
   - Site URL: `https://mtsi.is/kerfi/`
   - Redirect URLs: `https://mtsi.is/kerfi/**`
4. Authentication > Sign In / Providers > Email: hafa **Confirm email** virkt og lágmarkslengd lykilorðs 10. Kerfið treystir á staðfest netföng.
5. Authentication > Emails > SMTP: tengja eigin póstþjónustu (t.d. Resend). Innbyggði pósturinn er aðeins ætlaður til prófunar.
6. Setja Project URL og **publishable** (eða anon) lykilinn í `config.js`. Aldrei secret eða service_role lykilinn.
7. Opna https://mtsi.is/kerfi/#/nyskraning og skrá fyrsta stjórnandann.

Sýniútgáfan er áfram aðgengileg á `https://mtsi.is/kerfi/?syning`.

## Rekstur

- Daglegt afrit af gagnagrunninum fylgir Supabase Pro. Ókeypis áskrift tekur ekki afrit sem hægt er að sækja og setur verkefni í dvala eftir viku án notkunar.
- Stjórn getur sótt afrit af öllum gögnum undir Stillingar > Afrit.
- Flokkar, þyngdir, lotur og pörunarviðmið eru upphafsgildi. Stjórn þarf að stilla þau eftir mótareglum MTSÍ.
